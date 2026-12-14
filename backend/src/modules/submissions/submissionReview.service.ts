import { emitLivePost } from "../../realtime/socket.js";
import { env } from "../../config/env.js";
import { badRequest, conflict, notFound } from "../../core/errors/httpErrors.js";
import { pickScenario } from "../simulation/simulation.service.js";
import { CampaignModel, deliverableStatus } from "../campaigns/campaigns.model.js";
import { parsePostLink } from "./postLink.js";
import {
  REVIEW_LOCK_STATUSES, SPONSOR_VISIBLE_STATUSES, type SubmissionDocument, SubmissionModel,
} from "./submissions.model.js";
import type { PostSubmission } from "./submissions.schema.js";
import { latestInSlot, ownSubmission, submissionSlotFilter } from "./submissions.service.js";

export async function sponsorSubmission(id: string, brandId: string) {
  const submission = await SubmissionModel.findOne({ _id: id, status: { $in: SPONSOR_VISIBLE_STATUSES } });
  if (!submission) throw notFound("Clipul nu există.");
  const campaign = await CampaignModel.findOne({
    _id: submission.campaignId, brandId, "deliverables.creatorId": submission.creatorId,
  }).select("title status requirements deliverables").lean();
  if (!campaign) throw notFound("Clipul nu există.");
  return { submission, campaign };
}

export async function sendSubmission(id: string, creatorId: string) {
  const submission = await ownSubmission(id, creatorId);
  if (REVIEW_LOCK_STATUSES.includes(submission.status)) return submission;
  if (submission.status !== "ANALYZED" && submission.status !== "ANALYSIS_FAILED") {
    throw conflict("Poți trimite doar o versiune disponibilă pentru verificare.");
  }
  const campaign = await CampaignModel.findOne({ _id: submission.campaignId, "deliverables.creatorId": creatorId })
    .select("status deliverables").lean();
  if (campaign?.status !== "ACTIVE") throw conflict("Poți trimite clipul doar într-o campanie activă.");
  const slotNumber = submission.slotNumber ?? 1;
  const assigned = campaign.deliverables.find((item) => item.creatorId.equals(creatorId));
  if (assigned && deliverableStatus(assigned) !== "ACCEPTED") throw conflict("Campania nu este acceptată.");
  if (!assigned?.slots.some((slot) => slot.platform === submission.platform && slot.count >= slotNumber)) {
    throw conflict("Locul clipului nu mai este alocat influencerului.");
  }
  const scope = { campaignId: submission.campaignId, creatorId, platform: submission.platform };
  const [latest, review] = await Promise.all([
    latestInSlot(scope, slotNumber),
    SubmissionModel.exists({ ...scope, ...submissionSlotFilter(slotNumber), status: { $in: REVIEW_LOCK_STATUSES } }),
  ]);
  if (review) {
    if (review._id.equals(submission._id)) return ownSubmission(id, creatorId);
    throw conflict("Altă versiune a clipului este deja la sponsor sau a fost aprobată.");
  }
  if (!latest?._id.equals(submission._id)) throw conflict("Trimite cea mai recentă versiune a clipului.");

  try {
    const updated = await SubmissionModel.findOneAndUpdate(
      { _id: submission._id, creatorId, status: submission.status },
      { $set: { status: "SENT", slotNumber } },
      { new: true, runValidators: true },
    );
    if (updated) return updated;
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
  }
  const current = await ownSubmission(id, creatorId);
  if (REVIEW_LOCK_STATUSES.includes(current.status)) return current;
  throw conflict("Starea clipului s-a schimbat sau altă versiune este în verificare.");
}

type Decision = "APPROVED" | "CHANGES_REQUESTED";

function sameDecision(submission: SubmissionDocument, decision: Decision, message: string) {
  const previous = submission.sponsorDecision;
  return previous?.decision === decision && previous.message === message;
}

export async function decideSubmission(id: string, brandId: string, decision: Decision, message: string) {
  const { submission, campaign } = await sponsorSubmission(id, brandId);
  if (sameDecision(submission, decision, message)) return submission;
  if (campaign.status !== "ACTIVE" || submission.status !== "SENT") {
    throw conflict("Clipul poate primi o decizie doar cât timp este la sponsor într-o campanie activă.");
  }
  if (submission.aiEdit?.status === "PROCESSING") throw conflict("AI-ul editează încă clipul. Așteaptă versiunea editată, apoi decide.");
  const updated = await SubmissionModel.findOneAndUpdate(
    { _id: submission._id, status: "SENT", "aiEdit.status": { $ne: "PROCESSING" } },
    { $set: {
      status: decision,
      slotNumber: submission.slotNumber ?? 1,
      sponsorDecision: { decision, message, at: new Date() },
    } },
    { new: true, runValidators: true },
  );
  if (updated) return updated;
  const latest = (await sponsorSubmission(id, brandId)).submission;
  if (sameDecision(latest, decision, message)) return latest;
  throw conflict("Clipul are deja o decizie.");
}

export async function markSubmissionPosted(id: string, creatorId: string, input: PostSubmission) {
  const submission = await ownSubmission(id, creatorId);
  const post = parsePostLink(input.url, submission.platform);
  if (submission.status === "POSTED" && submission.postLinks.some(({ url }) => url === post.url)) return submission;
  if (submission.status !== "APPROVED") throw conflict("Clipul trebuie aprobat înainte de a marca postarea.");
  const now = new Date();
  const postedAt = input.postedAt ?? now;
  if (postedAt > now) throw badRequest("Data postării nu poate fi în viitor.");

  const updated = await SubmissionModel.findOneAndUpdate(
    { _id: submission._id, creatorId, status: "APPROVED" },
    { $set: {
      status: "POSTED", slotNumber: submission.slotNumber ?? 1, postLinks: [{ ...post, postedAt }],
      ...(await simulationFor()),
    } },
    { new: true, runValidators: true },
  );
  if (updated) {
    await markDeliverableCompleted(String(updated.campaignId), creatorId).catch(() => undefined);
    await announceLivePost(updated).catch(() => undefined);
    return updated;
  }
  const current = await ownSubmission(id, creatorId);
  if (current.status === "POSTED" && current.postLinks.some(({ url }) => url === post.url)) return current;
  throw conflict("Clipul are deja o postare sau starea s-a schimbat.");
}

/**
 * Când toate clipurile cerute de livrabil sunt postate, salvează `completedAt` (data ultimei postări).
 * De la această dată onorariul se socotește câștigat. Se scrie o singură dată.
 */
export async function markDeliverableCompleted(campaignId: string, creatorId: string) {
  const campaign = await CampaignModel.findOne({ _id: campaignId, "deliverables.creatorId": creatorId })
    .select("deliverables").lean();
  const deliverable = campaign?.deliverables.find((item) => String(item.creatorId) === String(creatorId));
  if (!campaign || !deliverable || deliverable.completedAt) return;
  const posted = await SubmissionModel.find({ campaignId, creatorId, status: "POSTED" })
    .select("platform slotNumber postLinks").lean();
  let lastPostedAt: Date | null = null;
  for (const slot of deliverable.slots) {
    for (let number = 1; number <= slot.count; number++) {
      const video = posted.find((item) => item.platform === slot.platform && (item.slotNumber ?? 1) === number);
      const postedAt = video?.postLinks[0]?.postedAt;
      if (!postedAt) return;
      if (!lastPostedAt || postedAt > lastPostedAt) lastPostedAt = postedAt;
    }
  }
  if (!lastPostedAt) return;
  await CampaignModel.updateOne(
    { _id: campaignId, deliverables: { $elemMatch: { creatorId, completedAt: null } } },
    { $set: { "deliverables.$.completedAt": lastPostedAt } },
  );
}

/** În modul demo, fiecare postare primește un scenariu de performanță ales la întâmplare. */
async function simulationFor() {
  if (env.DATA_MODE !== "mock") return {};
  const scenario = await pickScenario();
  return scenario ? { simulation: { scenarioKey: scenario.key, assignedAt: new Date() } } : {};
}

/** Dacă postarea e dintr-o campanie legată de un festival, apare imediat în live-ul festivalului. */
async function announceLivePost(submission: { _id: unknown; campaignId: unknown; creatorId: unknown; platform: string; postLinks: { url: string; postedAt: Date }[] }) {
  const campaign = await CampaignModel.findById(submission.campaignId).select("festivalId").lean();
  const post = submission.postLinks[0];
  if (!campaign?.festivalId || !post) return;
  emitLivePost(String(campaign.festivalId), {
    submissionId: String(submission._id), creatorId: String(submission.creatorId), campaignId: String(submission.campaignId),
    platform: submission.platform, postedAt: post.postedAt, url: post.url,
  });
}
