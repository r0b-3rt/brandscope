import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import mongoose from "mongoose";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { getRedis, redisEnabled } from "../../config/redis.js";
import { CampaignModel } from "../../modules/campaigns/campaigns.model.js";
import { snapshotRecentPosts } from "../../modules/metrics/metricSnapshots.service.js";
import { ReportModel } from "../../modules/reports/reports.model.js";
import { SubmissionModel } from "../../modules/submissions/submissions.model.js";
import { processReport } from "../processors/report.processor.js";
import { VIDEO_QUEUE_PREFIX } from "./videoAnalysis.queue.js";

const REPORT_QUEUE = "campaign-reports";
const REPORT_ATTEMPTS = 2;
const HOUR = 60 * 60 * 1000;
const milestoneHours = { "24H": 24, "7D": 168 } as const;

export async function schedulePostedReports(now: Date) {
  const submissions = await SubmissionModel.find({
    status: "POSTED", reportsScheduledAt: null, "postLinks.0": { $exists: true },
  }).sort({ _id: 1 }).limit(100).select("campaignId creatorId postLinks").lean();
  for (const submission of submissions) {
    const post = submission.postLinks[0];
    const campaign = await CampaignModel.findById(submission.campaignId).select("brandId festivalId").lean();
    if (campaign && post) {
      for (const [milestone, hours] of Object.entries(milestoneHours)) {
        const filter = { submissionId: submission._id, milestone };
        await ReportModel.updateOne(filter, {
          $setOnInsert: { ...filter, type: "CAMPAIGN", status: "PENDING", campaignId: campaign._id,
            brandId: campaign.brandId, festivalId: campaign.festivalId, creatorId: submission.creatorId,
            createdAt: now, updatedAt: now,
            scheduledFor: new Date(post.postedAt.getTime() + hours * HOUR) },
        }, { upsert: true, timestamps: false }).catch((error: { code?: number }) => {
          if (error.code !== 11000) throw error;
        });
      }
    }
    await SubmissionModel.updateOne({ _id: submission._id, reportsScheduledAt: null }, {
      $set: { reportsScheduledAt: now },
    }, { timestamps: false });
  }
}

export function startReportWorker(intervalMs = 5000) {
  if (!redisEnabled) return null;
  const producer = new Redis(env.REDIS_URL!, {
    maxRetriesPerRequest: 1, enableOfflineQueue: false, commandTimeout: 5000,
  });
  const queue = new Queue<{ reportId: string }>(REPORT_QUEUE, {
    connection: producer, prefix: VIDEO_QUEUE_PREFIX,
    defaultJobOptions: {
      attempts: REPORT_ATTEMPTS, backoff: { type: "fixed", delay: 5000 },
      removeOnComplete: true, removeOnFail: true,
    },
  });
  const worker = new Worker<{ reportId: string }>(REPORT_QUEUE, (job) =>
    processReport(job.data.reportId, job.attemptsMade + 1 >= REPORT_ATTEMPTS),
  { connection: getRedis(), prefix: VIDEO_QUEUE_PREFIX, concurrency: 1 });
  const onError = () => logger.warn("Coada de rapoarte este temporar indisponibilă.");
  producer.on("error", onError);
  queue.on("error", onError);
  worker.on("error", onError);
  worker.on("failed", onError);

  let lastSnapshotCheck = 0;
  let pending: Promise<void> | null = null;
  let closed = false;

  async function reconcile() {
    if (producer.status !== "ready" || mongoose.connection.readyState !== 1) return;
    const now = new Date();
    await schedulePostedReports(now);
    const reports = ReportModel.find({ type: "CAMPAIGN", status: { $in: ["PENDING", "GENERATING"] } })
      .select("scheduledFor").sort({ scheduledFor: 1 }).lean().cursor();
    let batch: { name: string; data: { reportId: string }; opts: { jobId: string; delay: number } }[] = [];
    for await (const report of reports) {
      const reportId = String(report._id);
      batch.push({ name: REPORT_QUEUE, data: { reportId }, opts: {
        jobId: reportId, delay: Math.max(0, (report.scheduledFor?.getTime() ?? 0) - Date.now()),
      } });
      if (batch.length === 100) {
        await queue.addBulk(batch);
        batch = [];
      }
    }
    if (batch.length) await queue.addBulk(batch);
    if (now.getTime() - lastSnapshotCheck >= 60_000) {
      await snapshotRecentPosts(now);
      lastSnapshotCheck = now.getTime();
    }
  }

  function tick() {
    if (closed || pending) return;
    pending = reconcile().catch(onError).finally(() => { pending = null; });
  }
  producer.on("ready", tick);
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  return {
    async close() {
      closed = true;
      clearInterval(timer);
      await pending;
      await worker.close();
      await queue.close();
      producer.disconnect();
    },
  };
}
