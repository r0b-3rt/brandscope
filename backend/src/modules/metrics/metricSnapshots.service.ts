import { createHash } from "node:crypto";
import { Types } from "mongoose";
import { env } from "../../config/env.js";
import type { DataSource } from "../../core/db/enums.js";
import { CampaignModel, type Campaign } from "../campaigns/campaigns.model.js";
import { type Submission, SubmissionModel } from "../submissions/submissions.model.js";
import { SAMPLE_HOURS, getScenario, jitterFor, pickScenario, simulateMetrics } from "../simulation/simulation.service.js";
import { MetricSnapshotModel } from "./metricSnapshots.model.js";

const HOUR = 60 * 60 * 1000;
export const METRIC_WINDOW = 168 * HOUR;

type PostedVideo = Pick<Submission, "platform" | "postLinks"> & {
  _id: Types.ObjectId;
  simulation?: { scenarioKey: string; assignedAt: Date } | null;
};

export function snapshotSources(): DataSource[] {
  return env.DATA_MODE === "mock" ? ["MOCK", "MANUAL", "REAL"] : ["MANUAL", "REAL"];
}

/**
 * Scenariul de performanță al unei postări (modul demo). Postările mai vechi, fără scenariu,
 * primesc unul acum, o singură dată.
 */
export async function scenarioForPost(video: PostedVideo) {
  const existing = await getScenario(video.simulation?.scenarioKey);
  if (existing) return existing;
  const picked = await pickScenario();
  if (!picked) return null;
  const updated = await SubmissionModel.findOneAndUpdate(
    { _id: video._id, $or: [{ simulation: null }, { simulation: { $exists: false } }] },
    { $set: { simulation: { scenarioKey: picked.key, assignedAt: new Date() } } },
    { new: true },
  ).select("simulation").lean();
  // altă cerere a apucat să aleagă; folosim scenariul salvat
  return updated ? picked : (await getScenario((await SubmissionModel.findById(video._id).select("simulation").lean())?.simulation?.scenarioKey)) ?? picked;
}

/** Cifrele simulate la ora `hours` după postare, pentru o postare. */
export async function simulatedPostMetrics(video: PostedVideo, expectedViews: number, hours: number) {
  const scenario = await scenarioForPost(video);
  if (!scenario) return null;
  return { scenario, metrics: simulateMetrics(scenario, expectedViews, video.platform, hours, jitterFor(String(video._id))) };
}

/**
 * Modul demo: salvează măsurătorile pe care le-ar fi adus TikTok până la `asOf`, după scenariul postării
 * (din oră în oră în primele 2 zile, apoi la 6 ore). ID-urile sunt stabile: aceeași oră nu se salvează de două ori.
 */
export async function collectMockSnapshots(video: PostedVideo, expectedViews: number, asOf: Date) {
  if (env.DATA_MODE !== "mock") return;
  const postedAt = video.postLinks[0]?.postedAt.getTime();
  if (postedAt === undefined || postedAt > asOf.getTime()) return;

  const latest = await MetricSnapshotModel.findOne({ submissionId: video._id, source: "MOCK" }).sort({ capturedAt: -1 }).lean();
  const hours = SAMPLE_HOURS.filter((hour) =>
    postedAt + hour * HOUR <= asOf.getTime() && (!latest || postedAt + hour * HOUR > latest.capturedAt.getTime()),
  );
  if (!hours.length) return;
  const scenario = await scenarioForPost(video);
  if (!scenario) return;
  const jitter = jitterFor(String(video._id));

  const documents = hours.map((hour) => {
    const m = simulateMetrics(scenario, expectedViews, video.platform, hour, jitter);
    const _id = new Types.ObjectId(createHash("sha256").update(`mock:${video._id}:${hour}`).digest("hex").slice(0, 24));
    return {
      _id, submissionId: video._id, source: "MOCK" as const, platform: video.platform,
      capturedAt: new Date(postedAt + hour * HOUR),
      views: m.views, likes: m.likes, comments: m.comments, shares: m.shares, saves: m.saves,
      sentimentPositive: m.sentimentPositive,
    };
  });

  await MetricSnapshotModel.bulkWrite(documents.map(({ _id, ...snapshot }) => ({
    updateOne: { filter: { _id }, upsert: true, update: { $setOnInsert: snapshot } },
  })), { ordered: false }).catch((error: { code?: number; writeErrors?: { code: number }[] }) => {
    if (error.code !== 11000 || error.writeErrors?.some(({ code }) => code !== 11000)) throw error;
  });
}

export async function snapshotRecentPosts(now: Date) {
  if (env.DATA_MODE !== "mock") return;
  const posts = SubmissionModel.find({
    status: "POSTED",
    "postLinks.0.postedAt": { $gte: new Date(now.getTime() - METRIC_WINDOW), $lte: now },
  }).select("campaignId creatorId platform postLinks simulation").lean().cursor();
  const campaigns = new Map<string, Pick<Campaign, "deliverables"> | null>();
  for await (const post of posts) {
    const key = String(post.campaignId);
    if (!campaigns.has(key)) campaigns.set(key, await CampaignModel.findById(post.campaignId).select("deliverables").lean());
    const deliverable = campaigns.get(key)?.deliverables.find(({ creatorId }) => creatorId.equals(post.creatorId));
    if (deliverable) await collectMockSnapshots(post, deliverable.expectedViews, now);
  }
}
