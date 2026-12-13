import { randomUUID } from "node:crypto";
import { mkdir, rm, stat } from "node:fs/promises";
import { logger } from "../../config/logger.js";
import { extractVideoFrame, prepareVideo, probeVideo } from "../../integrations/ffmpeg/video.js";
import { storagePath } from "../../integrations/storage/storage.js";
import { analyzePreparedVideo } from "../../modules/ai/ai.service.js";
import type { VideoAnalysis } from "../../modules/ai/ai.types.js";
import { CampaignModel } from "../../modules/campaigns/campaigns.model.js";
import { SubmissionModel } from "../../modules/submissions/submissions.model.js";

/**
 * Fișierul clipului e pe discul serverului care a primit upload-ul. Dacă mai multe servere folosesc aceeași
 * bază (ex. serverul local de dezvoltare și cel din producție, pe același MongoDB Atlas), doar cel care are
 * fișierul îl analizează; celelalte nu îl ating (altfel l-ar marca greșit „nu a putut fi procesat”).
 */
export async function hasVideoFile(path: string): Promise<boolean> {
  return (await stat(storagePath(path)).catch(() => null))?.isFile() ?? false;
}

export async function processVideoAnalysis(submissionId: string): Promise<void> {
  const pending = await SubmissionModel.findOne({ _id: submissionId, status: { $in: ["UPLOADED", "ANALYZING"] } })
    .select("video.path").lean();
  if (!pending) return;
  if (!await hasVideoFile(pending.video.path)) {
    logger.info({ submissionId }, "Clipul nu e pe discul acestui server; îl lasă serverului care l-a primit.");
    return;
  }

  const attempt = randomUUID();
  const submission = await SubmissionModel.findOneAndUpdate(
    { _id: submissionId, status: { $in: ["UPLOADED", "ANALYZING"] } },
    { $set: { status: "ANALYZING", analysisAttemptId: attempt } },
  ).select("+analysisAttemptId").lean();
  if (!submission) return;

  const filter = { _id: submissionId, status: "ANALYZING", analysisAttemptId: attempt };
  const directory = `videos/${submissionId}/${attempt}`;
  const previewPath = `${directory}/preview.mp4`;
  const previousPreview = submission.video.previewPath;
  const previousAttemptId = submission.analysisAttemptId;
  let prepared = false;
  let keepArtifacts = false;
  try {
    let result: Awaited<ReturnType<typeof analyzePreparedVideo>>;
    let framePaths = new Map<string, string>();
    const campaign = await CampaignModel.findById(submission.campaignId).select("requirements").lean();
    try {
      if (!campaign) throw new Error("Brief indisponibil.");
      await mkdir(storagePath(directory), { recursive: true, mode: 0o700 });
      await prepareVideo(storagePath(submission.video.path), storagePath(previewPath));
      const media = await probeVideo(storagePath(previewPath));
      prepared = true;
      const durationSec = Math.min(media.durationSec, submission.video.durationSec);
      result = await analyzePreparedVideo(storagePath(previewPath), submission.video.hash, durationSec, campaign.requirements);
      if (result.result) framePaths = await extractEvidence(result.result, durationSec, directory, previewPath);
    } catch (error) {
      // În log ajunge și motivul (ex. eroarea FFmpeg), ca un eșec să poată fi înțeles.
      logger.warn({ submissionId, prepared, errorType: (error as Error).name, error: String((error as Error).message ?? "").slice(0, 500) },
        "Procesarea clipului a eșuat.");
      result = {
        source: "TEMPLATE", model: null, result: null,
        error: prepared
          ? "Analiza clipului nu a reușit. Încearcă din nou peste un minut."
          : "Clipul nu a putut fi pregătit pentru analiză. Încearcă un MP4 sau MOV obișnuit (de exemplu exportat din aplicația telefonului).",
      };
    }

    const requirements = result.result?.requirements.map((item) => ({
      ...item, framePath: framePaths.get(item.requirementId) ?? null,
    })) ?? [];
    const passed = requirements.filter((item) => item.passed).length;

    // Un worker reluat poate înlocui tentativa veche; doar tentativa curentă publică rezultatul.
    keepArtifacts = prepared;
    const updated = await SubmissionModel.updateOne(filter, {
      $set: {
        status: result.result ? "ANALYZED" : "ANALYSIS_FAILED",
        score: requirements.length ? Math.round((passed / requirements.length) * 100) / 10 : null,
        "video.previewPath": prepared ? previewPath : previousPreview ?? null,
        analysis: {
          requirements,
          highlights: result.result?.highlights ?? [],
          summary: result.result?.summary ?? "Checklistul va fi disponibil după o analiză reușită.",
          source: result.source,
          model: result.model,
          analyzedAt: new Date(),
          error: result.result ? null : result.error,
        },
      },
      $unset: { analysisAttemptId: "" },
    }, { runValidators: true });
    keepArtifacts = prepared && updated.modifiedCount === 1;
    if (keepArtifacts && previousPreview) {
      const previousAttempt = /^videos\/[a-f0-9]{24}\/[a-f0-9-]{36}\/preview\.mp4$/.test(previousPreview);
      if (previousAttempt && previousPreview.startsWith(`videos/${submissionId}/`)) await removeArtifacts(previousPreview.slice(0, -"/preview.mp4".length));
    }
    if (updated.modifiedCount === 1 && previousAttemptId && /^[a-f0-9-]{36}$/.test(previousAttemptId)) {
      await removeArtifacts(`videos/${submissionId}/${previousAttemptId}`);
    }
  } finally {
    if (!keepArtifacts) await removeArtifacts(directory);
  }
}

async function removeArtifacts(directory: string) {
  await rm(storagePath(directory), { recursive: true, force: true }).catch(() => {
    logger.warn("Fișierele temporare de analiză nu au putut fi curățate.");
  });
}

async function extractEvidence(
  analysis: VideoAnalysis, durationSec: number, directory: string, previewPath: string,
) {
  const paths = new Map<string, string>();
  const frames = new Map<number, string>();
  for (const [index, result] of analysis.requirements.entries()) {
    if (result.second === null) continue;
    const reused = frames.get(result.second);
    if (reused) {
      paths.set(result.requirementId, reused);
      continue;
    }
    const seek = Math.min(result.second, Math.max(0, durationSec - 0.1));
    const framePath = `${directory}/frame-${index}.jpg`;
    const saved = await extractVideoFrame(storagePath(previewPath), seek, storagePath(framePath)).catch(() => false);
    if (saved) {
      frames.set(result.second, framePath);
      paths.set(result.requirementId, framePath);
    }
  }
  return paths;
}
