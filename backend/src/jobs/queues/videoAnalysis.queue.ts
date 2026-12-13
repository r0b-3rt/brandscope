import { createHash } from "node:crypto";
import { Queue } from "bullmq";
import { Redis } from "ioredis";
import mongoose from "mongoose";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { hasVideoFile } from "../processors/videoAnalysis.processor.js";
import { SubmissionModel } from "../../modules/submissions/submissions.model.js";

export const VIDEO_QUEUE = "video-analysis";
const namespace = createHash("sha256").update(env.MONGO_URI).digest("hex").slice(0, 16);
export const VIDEO_QUEUE_PREFIX = `brandscope:${namespace}`;

export interface VideoAnalysisJob {
  submissionId: string;
}

export function startVideoQueue() {
  const producer = new Redis(env.REDIS_URL!, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    commandTimeout: 5000,
  });
  const queue = new Queue<VideoAnalysisJob>(VIDEO_QUEUE, {
    connection: producer,
    prefix: VIDEO_QUEUE_PREFIX,
    defaultJobOptions: {
      removeOnComplete: true,
      removeOnFail: true,
      attempts: 2,
      backoff: { type: "fixed", delay: 5000 },
    },
  });
  const onError = () => logger.warn("Coada video este temporar indisponibilă.");
  producer.on("error", onError);
  queue.on("error", onError);

  // Starea din MongoDB păstrează uploadurile eligibile dacă Redis sau serverul se repornește.
  async function reconcile() {
    if (producer.status !== "ready" || mongoose.connection.readyState !== 1) return;
    const found = await SubmissionModel.find({ status: { $in: ["UPLOADED", "ANALYZING"] } })
      .sort({ createdAt: 1, _id: 1 }).limit(50).select("_id video.path").lean();
    // Doar clipurile al căror fișier e pe acest server (vezi hasVideoFile).
    const pending = [];
    for (const submission of found) if (await hasVideoFile(submission.video.path)) pending.push(submission);

    if (pending.length) {
      await queue.addBulk(pending.map(({ _id }) => ({
        name: VIDEO_QUEUE,
        data: { submissionId: String(_id) },
        opts: { jobId: String(_id) },
      })));
    }
  }

  let pending: Promise<void> | null = null;
  let closed = false;
  function tick() {
    if (closed || pending) return;
    pending = reconcile().catch(onError).finally(() => { pending = null; });
  }
  producer.on("ready", tick);
  const timer = setInterval(tick, 2000);
  timer.unref();

  return {
    async close() {
      closed = true;
      clearInterval(timer);
      await pending;
      await queue.close();
      producer.disconnect();
    },
  };
}
