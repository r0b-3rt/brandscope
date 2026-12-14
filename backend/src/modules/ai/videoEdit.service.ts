import { randomUUID } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import { z } from "zod";
import { logger } from "../../config/logger.js";
import { conflict, serviceUnavailable } from "../../core/errors/httpErrors.js";
import { askClaude, claudeConfig, claudeFailureMessage } from "../../integrations/ai/claude.js";
import { frameBlocks, withTempDir } from "../../integrations/ai/vision.client.js";
import { type RenderEditPlan, hasAudioStream, overlayFont, probeVideo, renderEdit } from "../../integrations/ffmpeg/video.js";
import { storagePath } from "../../integrations/storage/storage.js";
import { CampaignModel } from "../campaigns/campaigns.model.js";
import { sponsorSubmission } from "../submissions/submissionReview.service.js";
import { SubmissionModel } from "../submissions/submissions.model.js";
import { VIDEO_EDIT_SYSTEM } from "./prompts.js";

/** Ce întoarce Claude. Limitele sunt în prompt; codul le aplică oricum (`clampPlan`). */
export const videoEditPlanSchema = z.object({
  keepSegments: z.array(z.object({ start: z.number(), end: z.number() })),
  speed: z.number(),
  textOverlays: z.array(z.object({
    text: z.string(),
    start: z.number(),
    end: z.number(),
    position: z.enum(["top", "center", "bottom"]),
    size: z.enum(["small", "medium", "large"]),
    color: z.enum(["white", "black", "yellow", "red", "green", "blue"]),
    box: z.boolean(),
  })),
  color: z.object({ brightness: z.number(), contrast: z.number(), saturation: z.number() }),
  aspect: z.enum(["original", "9:16", "1:1", "16:9", "4:5"]),
  audio: z.object({ mute: z.boolean(), volume: z.number() }),
  fadeIn: z.boolean(),
  fadeOut: z.boolean(),
  summary: z.string(),
  notPossible: z.array(z.string()),
});
export type VideoEditPlan = z.infer<typeof videoEditPlanSchema>;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

/** Planul ajunge la FFmpeg doar după ce fiecare valoare e adusă în limite și segmentele sunt ordonate. */
export function clampPlan(plan: VideoEditPlan, durationSec: number): RenderEditPlan {
  const segments = plan.keepSegments
    .map(({ start, end }) => ({ start: clamp(start, 0, durationSec), end: clamp(end, 0, durationSec) }))
    .filter(({ start, end }) => end - start >= 0.3)
    .sort((a, b) => a.start - b.start)
    .reduce<{ start: number; end: number }[]>((merged, segment) => {
      const last = merged.at(-1);
      if (last && segment.start <= last.end) last.end = Math.max(last.end, segment.end);
      else merged.push({ ...segment });
      return merged;
    }, []);
  const whole = segments.length === 1 && segments[0]!.start <= 0.05 && segments[0]!.end >= durationSec - 0.05;
  return {
    keepSegments: whole ? [] : segments,
    speed: clamp(plan.speed, 0.5, 2),
    textOverlays: plan.textOverlays.slice(0, 8)
      .map((overlay) => ({
        ...overlay,
        // fără caractere de control (în afară de rând nou), cel mult 3 rânduri a câte 60 de caractere
        text: overlay.text.replace(/[^\P{C}\n]/gu, "").split("\n").slice(0, 3).map((line) => line.slice(0, 60)).join("\n").trim(),
        start: clamp(overlay.start, 0, durationSec),
        end: clamp(overlay.end, 0, durationSec),
      }))
      .filter(({ text, start, end }) => text && end > start),
    color: {
      brightness: clamp(plan.color.brightness, -0.3, 0.3),
      contrast: clamp(plan.color.contrast, 0.5, 1.5),
      saturation: clamp(plan.color.saturation, 0, 2),
    },
    aspect: plan.aspect,
    audio: { mute: plan.audio.mute, volume: clamp(plan.audio.volume, 0, 2) },
    fadeIn: plan.fadeIn,
    fadeOut: plan.fadeOut,
  };
}

const editDirectory = (submissionId: string, attemptId: string) => `videos/${submissionId}/edits/${attemptId}`;

/** Brandul cere o modificare în cuvinte; editarea rulează în fundal, iar clipul arată starea `PROCESSING`. */
export async function requestAiEdit(id: string, brandId: string, prompt: string) {
  const { submission, campaign } = await sponsorSubmission(id, brandId);
  if (campaign.status !== "ACTIVE" || submission.status !== "SENT") {
    throw conflict("Poți edita cu AI doar un clip aflat la tine pentru aprobare, într-o campanie activă.");
  }
  if (!claudeConfig()) throw serviceUnavailable("Editarea cu AI nu este configurată (lipsește ANTHROPIC_API_KEY pe server).");
  if (submission.aiEdit?.status === "PROCESSING") throw conflict("AI-ul editează deja clipul. Așteaptă să termine.");

  const attemptId = randomUUID();
  const now = new Date();
  // Prima cerere creează obiectul; următoarele îl actualizează (păstrează ultima versiune editată și istoricul).
  const updated = submission.aiEdit
    ? await SubmissionModel.findOneAndUpdate(
      { _id: submission._id, status: "SENT", "aiEdit.status": { $in: ["READY", "FAILED"] } },
      { $set: {
        "aiEdit.status": "PROCESSING", "aiEdit.attemptId": attemptId, "aiEdit.prompt": prompt,
        "aiEdit.error": null, "aiEdit.requestedAt": now, "aiEdit.finishedAt": null,
      } },
      { new: true },
    )
    : await SubmissionModel.findOneAndUpdate(
      { _id: submission._id, status: "SENT", aiEdit: null },
      { $set: { aiEdit: { status: "PROCESSING", attemptId, prompt, requestedAt: now, history: [] } } },
      { new: true, runValidators: true },
    );
  if (!updated) throw conflict("Starea clipului s-a schimbat. Reîncarcă pagina.");
  void processAiEdit(String(updated._id), attemptId);
  return updated;
}

/** Revine la clipul original al influencerului (șterge versiunile editate). */
export async function discardAiEdit(id: string, brandId: string) {
  const { submission } = await sponsorSubmission(id, brandId);
  if (submission.status !== "SENT") throw conflict("Clipul nu mai este la tine pentru aprobare.");
  if (submission.aiEdit?.status === "PROCESSING") throw conflict("AI-ul editează clipul. Așteaptă să termine.");
  const updated = await SubmissionModel.findOneAndUpdate(
    { _id: submission._id, status: "SENT", "aiEdit.status": { $ne: "PROCESSING" } },
    { $set: { aiEdit: null } },
    { new: true },
  );
  if (!updated) throw conflict("Starea clipului s-a schimbat. Reîncarcă pagina.");
  await rm(storagePath(`videos/${id}/edits`), { recursive: true, force: true }).catch(() => undefined);
  return updated;
}

export async function processAiEdit(submissionId: string, attemptId: string): Promise<void> {
  const directory = editDirectory(submissionId, attemptId);
  const outputPath = `${directory}/edited.mp4`;
  const filter = { _id: submissionId, "aiEdit.status": "PROCESSING", "aiEdit.attemptId": attemptId };
  let keep = false;
  let rendering = false;
  try {
    const submission = await SubmissionModel.findOne(filter).lean();
    const config = claudeConfig();
    const aiEdit = submission?.aiEdit;
    if (!submission || !aiEdit || !config) throw new Error("Editarea nu mai este disponibilă.");
    const campaign = await CampaignModel.findById(submission.campaignId)
      .select("title product discountCode requirements").lean();
    // Fiecare cerere pornește de la ultima versiune editată, ca modificările să se adune.
    const previousPath = aiEdit.path ?? null;
    const basePath = previousPath ?? submission.video.previewPath ?? submission.video.path;
    const base = storagePath(basePath);
    const [{ durationSec }, audio, font] = await Promise.all([probeVideo(base), hasAudioStream(base), overlayFont()]);

    const plan = await withTempDir(async (temp) => {
      const frames = await frameBlocks(base, durationSec, temp, 40);
      return askClaude(config, videoEditPlanSchema, {
        system: VIDEO_EDIT_SYSTEM,
        timeoutMs: 180_000,
        content: [
          ...frames,
          { type: "text", text: JSON.stringify({
            durationSec: Math.round(durationSec * 10) / 10,
            clipHasSound: audio,
            campaign: campaign && {
              title: campaign.title,
              product: (campaign as { product?: unknown }).product ?? null,
              discountCode: campaign.discountCode ?? null,
              requirements: campaign.requirements.map(({ text }) => text),
            },
            checklist: submission.analysis?.requirements.map(({ requirementId, passed, evidence }) => ({ requirementId, passed, evidence })) ?? [],
            editsAlreadyApplied: aiEdit.history.map(({ prompt }) => prompt),
          }) },
          { type: "text", text: `Cererea brandului (aplic-o pe clipul de mai sus):\n${aiEdit.prompt}` },
        ],
      });
    });

    const renderPlan = clampPlan(plan, durationSec);
    await mkdir(storagePath(directory), { recursive: true, mode: 0o700 });
    rendering = true;
    await renderEdit(base, storagePath(outputPath), renderPlan, {
      durationSec, hasAudio: audio, fontFile: font, workDir: storagePath(directory),
    });
    const output = await probeVideo(storagePath(outputPath));
    rendering = false;
    const notPossible = [...plan.notPossible];
    if (!font && renderPlan.textOverlays.length) notPossible.push("Textele nu au putut fi adăugate: serverul nu are un font instalat.");

    const saved = await SubmissionModel.updateOne(filter, {
      $set: {
        "aiEdit.status": "READY",
        "aiEdit.path": outputPath,
        "aiEdit.durationSec": output.durationSec,
        "aiEdit.summary": plan.summary.slice(0, 2000),
        "aiEdit.notPossible": notPossible.map((item) => item.slice(0, 300)).slice(0, 10),
        "aiEdit.plan": renderPlan,
        "aiEdit.model": config.model,
        "aiEdit.finishedAt": new Date(),
      },
      $push: { "aiEdit.history": { prompt: aiEdit.prompt, summary: plan.summary.slice(0, 2000), at: new Date() } },
    });
    keep = saved.modifiedCount === 1;
    // versiunea editată anterioară nu mai e folosită
    if (keep && previousPath?.startsWith(`videos/${submissionId}/edits/`)) {
      await rm(storagePath(previousPath.slice(0, -"/edited.mp4".length)), { recursive: true, force: true }).catch(() => undefined);
    }
  } catch (error) {
    logger.warn({ submissionId, errorType: (error as Error).name, error: String((error as Error).message ?? "").slice(0, 500) },
      "Editarea video cu AI a eșuat.");
    const message = rendering
      ? "Clipul editat nu a putut fi generat. Reformulează cererea sau încearcă din nou."
      : claudeFailureMessage(error);
    await SubmissionModel.updateOne(filter, {
      $set: { "aiEdit.status": "FAILED", "aiEdit.error": message, "aiEdit.finishedAt": new Date() },
    }).catch(() => undefined);
  } finally {
    if (!keep) await rm(storagePath(directory), { recursive: true, force: true }).catch(() => undefined);
  }
}

/** La pornire: o editare rămasă „în lucru” (serverul s-a oprit între timp) devine eșuată, ca brandul să o poată cere din nou. */
export async function recoverAiEdits() {
  await SubmissionModel.updateMany(
    { "aiEdit.status": "PROCESSING" },
    { $set: { "aiEdit.status": "FAILED", "aiEdit.error": "Serverul s-a repornit în timpul editării. Trimite cererea din nou.", "aiEdit.finishedAt": new Date() } },
  );
}
