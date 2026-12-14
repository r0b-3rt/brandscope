import { mkdir, rename, rm } from "node:fs/promises";
import { Types } from "mongoose";
import type { Platform } from "../../core/db/enums.js";
import { badRequest, conflict, notFound, serviceUnavailable } from "../../core/errors/httpErrors.js";
import { InvalidVideoError, probeVideo } from "../../integrations/ffmpeg/video.js";
import { storagePath, videoHash } from "../../integrations/storage/storage.js";
import { CampaignModel, deliverableStatus } from "../campaigns/campaigns.model.js";
import { type SubmissionDocument, SubmissionModel } from "./submissions.model.js";
import type { UploadVideo } from "./submissions.schema.js";

export async function requireUploadCampaign(campaignId: string, creatorId: string) {
  const campaign = await CampaignModel.findOne({ _id: campaignId, "deliverables.creatorId": creatorId })
    .select("status deliverables").lean();
  if (!campaign) throw notFound("Campania nu există.");
  if (campaign.status !== "ACTIVE") throw conflict("Poți încărca un video doar într-o campanie activă.");
  const deliverable = campaign.deliverables.find((item) => String(item.creatorId) === String(creatorId));
  if (deliverable && deliverableStatus(deliverable) !== "ACCEPTED") {
    throw conflict(deliverableStatus(deliverable) === "INVITED"
      ? "Acceptă mai întâi invitația la campanie."
      : "Ai refuzat această campanie.");
  }
  return campaign;
}

async function probeUpload(file: string) {
  try {
    return await probeVideo(file);
  } catch (error) {
    if (error instanceof InvalidVideoError) throw badRequest(error.message);
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw serviceUnavailable("Verificarea video nu este disponibilă.");
    throw error;
  }
}

function ensureSlot(
  campaign: Awaited<ReturnType<typeof requireUploadCampaign>>, creatorId: string, input: UploadVideo,
) {
  const deliverable = campaign.deliverables.find((item) => item.creatorId.equals(creatorId));
  const slot = deliverable?.slots.find((item) => item.platform === input.platform);
  if (!slot || input.slotNumber > slot.count) throw badRequest("Locul de video nu este alocat în această campanie.");
}

export async function uploadVideo(
  campaign: Awaited<ReturnType<typeof requireUploadCampaign>>, creatorId: string,
  input: UploadVideo, file: Express.Multer.File,
) {
  ensureSlot(campaign, creatorId, input);
  const media = await probeUpload(file.path);
  const hash = await videoHash(file.path);
  const scope = { campaignId: campaign._id, creatorId, platform: input.platform };
  const id = new Types.ObjectId();
  const directory = `videos/${id}`;
  const relativePath = `${directory}/original.${media.extension}`;
  let directoryCreated = false;
  let moved = false;
  let keepFile = false;

  try {
    // Indexul unic serializează versiunile când două uploaduri pe aceeași platformă se suprapun.
    for (let attempt = 0; attempt < 8; attempt++) {
      const current = await latestInSlot(scope, input.slotNumber);
      if (current?.video.hash === hash) {
        if (current.status === "ANALYSIS_FAILED") {
          const reset = await SubmissionModel.findOneAndUpdate(
            { _id: current._id, status: "ANALYSIS_FAILED" },
            { $set: { status: "UPLOADED" }, $unset: { analysis: "", score: "" } },
            { new: true },
          );
          if (reset) return reset;
          continue;
        }
        return current;
      }
      if (await SubmissionModel.exists({
        ...scope, ...submissionSlotFilter(input.slotNumber), status: { $in: ["APPROVED", "POSTED"] },
      })) {
        throw conflict("Acest loc are deja un video aprobat sau postat.");
      }
      const latest = await SubmissionModel.findOne(scope).sort({ version: -1 }).select("version slotNumber").lean();
      // O versiune tocmai inserată în același loc trebuie verificată înainte de a scrie una nouă.
      if ((latest?.slotNumber ?? 1) === input.slotNumber && latest && latest.version !== current?.version) continue;
      if (!moved) {
        await mkdir(storagePath(directory), { recursive: true, mode: 0o700 });
        directoryCreated = true;
        await rename(file.path, storagePath(relativePath));
        moved = true;
      }
      try {
        const submission = await SubmissionModel.create({
          ...scope, _id: id, slotNumber: input.slotNumber, version: (latest?.version ?? 0) + 1,
          video: { path: relativePath, hash, durationSec: media.durationSec },
        });
        keepFile = true;
        return submission;
      } catch (error) {
        const code = (error as { code?: number }).code;
        if (code === 11000) continue;
        // La o eroare de transport scrierea poate fi deja confirmată de MongoDB.
        keepFile = true;
        const saved = await SubmissionModel.findById(id).catch(() => undefined);
        if (saved) return saved;
        if (saved === null) keepFile = false;
        throw error;
      }
    }
    throw conflict("Altă versiune se încarcă în același timp. Încearcă din nou.");
  } finally {
    if (directoryCreated && !keepFile) await rm(storagePath(directory), { recursive: true, force: true });
  }
}

export function submissionSlotFilter(slotNumber: number) {
  return slotNumber === 1 ? { $or: [{ slotNumber: 1 }, { slotNumber: null }] } : { slotNumber };
}

export function latestInSlot(
  scope: { campaignId: Types.ObjectId; creatorId: string; platform: Platform },
  slotNumber: number,
) {
  return SubmissionModel.findOne({ ...scope, ...submissionSlotFilter(slotNumber) }).sort({ version: -1 }).exec();
}

export async function ownSubmission(id: string, creatorId: string) {
  const submission = await SubmissionModel.findOne({ _id: id, creatorId });
  if (!submission || !await CampaignModel.exists({
    _id: submission.campaignId,
    "deliverables.creatorId": creatorId,
  })) throw notFound("Clipul nu există.");
  return submission;
}

export function submissionData(submission: SubmissionDocument, audience: "influencer" | "sponsor" = "influencer") {
  const id = String(submission._id);
  const mediaUrl = `/api/${audience}/submissions/${id}`;
  const analysis = submission.analysis;
  const edit = submission.aiEdit;
  // Influencerul vede versiunea editată doar după ce brandul o aprobă: atunci ea e clipul final de postat.
  const showEdit = edit && (audience === "sponsor" || (["APPROVED", "POSTED"].includes(submission.status) && edit.path));
  const finalEdited = ["APPROVED", "POSTED"].includes(submission.status) && !!edit?.path;
  return {
    id,
    campaignId: String(submission.campaignId),
    creatorId: String(submission.creatorId),
    platform: submission.platform,
    slotNumber: submission.slotNumber ?? 1,
    version: submission.version,
    status: submission.status,
    video: { durationSec: submission.video.durationSec, url: `${mediaUrl}/video` },
    aiEdit: showEdit ? {
      status: edit.status,
      prompt: edit.prompt,
      summary: edit.summary ?? "",
      notPossible: edit.notPossible ?? [],
      error: edit.error ?? null,
      durationSec: edit.durationSec ?? null,
      url: edit.path ? `${mediaUrl}/edited-video?v=${encodeURIComponent(edit.path.split("/").at(-2) ?? "")}` : null,
      history: (edit.history ?? []).map(({ prompt, summary, at }) => ({ prompt, summary, at })),
      requestedAt: edit.requestedAt,
      finishedAt: edit.finishedAt ?? null,
    } : null,
    /** Clipul de postat: versiunea editată cu AI aprobată de brand, altfel originalul. */
    finalVideo: ["APPROVED", "POSTED"].includes(submission.status)
      ? { edited: finalEdited, downloadUrl: `${mediaUrl}/final-video` }
      : null,
    score: submission.score ?? null,
    sponsorDecision: submission.sponsorDecision ? {
      decision: submission.sponsorDecision.decision,
      message: submission.sponsorDecision.message,
      at: submission.sponsorDecision.at,
    } : null,
    postLinks: submission.postLinks.map(({ url, externalId, postedAt }) => ({ url, externalId, postedAt })),
    analysis: analysis ? {
      source: analysis.source,
      model: analysis.model ?? null,
      summary: analysis.summary,
      highlights: analysis.highlights.map(({ second, text }) => ({ second, text })),
      analyzedAt: analysis.analyzedAt,
      error: analysis.error ?? null,
      requirements: analysis.requirements.map(({ requirementId, passed, second, evidence, framePath }) => ({
        requirementId, passed, second, evidence,
        frameUrl: framePath ? `${mediaUrl}/frames/${encodeURIComponent(requirementId)}` : null,
      })),
    } : null,
  };
}
