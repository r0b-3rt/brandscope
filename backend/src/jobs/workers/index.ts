import { Worker } from "bullmq";
import { logger } from "../../config/logger.js";
import { getRedis, redisEnabled } from "../../config/redis.js";
import { processVideoAnalysis } from "../processors/videoAnalysis.processor.js";
import { type VideoAnalysisJob, VIDEO_QUEUE, VIDEO_QUEUE_PREFIX, startVideoQueue } from "../queues/videoAnalysis.queue.js";

export function startVideoAnalysisWorker() {
  if (!redisEnabled) return null;
  const worker = new Worker<VideoAnalysisJob>(VIDEO_QUEUE, (job) => processVideoAnalysis(job.data.submissionId), {
    connection: getRedis(),
    prefix: VIDEO_QUEUE_PREFIX,
    concurrency: 1,
  });
  worker.on("error", () => logger.warn("Workerul video a întâmpinat o eroare temporară."));
  worker.on("failed", (job) => logger.warn({ jobId: job?.id }, "Jobul video va fi reevaluat."));
  const producer = startVideoQueue();

  return {
    async close() {
      await producer.close();
      await worker.close();
    },
  };
}
