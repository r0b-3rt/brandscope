import { createHash } from "node:crypto";
import { Types } from "mongoose";
import { env } from "../../config/env.js";
import type { DataSource } from "../../core/db/enums.js";
import { CampaignModel, type Campaign } from "../campaigns/campaigns.model.js";
import { type Submission, SubmissionModel } from "../submissions/submissions.model.js";
import { MetricSnapshotModel } from "./metricSnapshots.model.js";

const HOUR = 60 * 60 * 1000;
export const METRIC_WINDOW = 168 * HOUR;
const SAMPLE_HOURS = Array.from({ length: 49 }, (_, hour) => hour)
  .concat(Array.from({ length: 20 }, (_, interval) => 54 + interval * 6));

type PostedVideo = Pick<Submission, "platform" | "postLinks"> & { _id: Types.ObjectId };

export function snapshotSources(): DataSource[] {
  return env.DATA_MODE === "mock" ? ["MOCK", "MANUAL", "REAL"] : ["MANUAL", "REAL"];
}

export async function collectMockSnapshots(video: PostedVideo, expectedViews: number, asOf: Date) {
  if (env.DATA_MODE !== "mock") return;
  const postedAt = video.postLinks[0]?.postedAt.getTime();
  if (postedAt === undefined || postedAt > asOf.getTime()) return;

  const filter = { submissionId: video._id, source: "MOCK" as const };
  const latest = await MetricSnapshotModel.findOne(filter).sort({ capturedAt: -1 }).lean();
  const hours = SAMPLE_HOURS.filter((hour) =>
    postedAt + hour * HOUR <= asOf.getTime() && (!latest || postedAt + hour * HOUR > latest.capturedAt.getTime()),
  );
  if (!hours.length) return;

  const seed = Number.parseInt(String(video._id).slice(-4), 16) / 0xffff;
  const baseline = latest?.views ?? 0;
  const previousHours = latest ? (latest.capturedAt.getTime() - postedAt) / HOUR : 0;
  const curve = (hour: number) => Math.round(expectedViews * (1.2 + seed) * (1 - Math.exp(-Math.max(0, hour) / 48)));
  const documents = hours.map((hour) => {
    const capturedAt = new Date(postedAt + hour * HOUR);
    const views = Math.min(Number.MAX_SAFE_INTEGER,
      baseline + curve(hour) - curve(previousHours));
    const added = views - baseline;
    const _id = new Types.ObjectId(createHash("sha256").update(`mock:${video._id}:${hour}`).digest("hex").slice(0, 24));
    return {
      _id, ...filter, platform: video.platform, capturedAt, views,
      likes: (latest?.likes ?? 0) + Math.round(added * 0.057),
      comments: (latest?.comments ?? 0) + Math.round(added * 0.006),
      shares: (latest?.shares ?? 0) + Math.round(added * 0.009),
      saves: video.platform === "TIKTOK" ? null : (latest?.saves ?? 0) + Math.round(added * 0.004),
      sentimentPositive: hour > 0 ? Math.round((0.65 + seed * 0.24) * 100) / 100 : null,
    };
  });

  // ID-ul aceluiași interval este stabil și după restart.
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
  }).select("campaignId creatorId platform postLinks").lean().cursor();
  const campaigns = new Map<string, Pick<Campaign, "deliverables"> | null>();
  for await (const post of posts) {
    const key = String(post.campaignId);
    if (!campaigns.has(key)) campaigns.set(key, await CampaignModel.findById(post.campaignId).select("deliverables").lean());
    const deliverable = campaigns.get(key)?.deliverables.find(({ creatorId }) => creatorId.equals(post.creatorId));
    if (deliverable) await collectMockSnapshots(post, deliverable.expectedViews, now);
  }
}
