import { createServer } from "node:http";
import { createApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { connectRedis, disconnectRedis } from "./config/redis.js";
import { startReportWorker } from "./jobs/queues/report.queue.js";
import { startCampaignLifecycle } from "./modules/campaigns/campaignLifecycle.service.js";
import { startVideoAnalysisWorker } from "./jobs/workers/index.js";
import { recoverAiEdits } from "./modules/ai/videoEdit.service.js";
import { ensureScenarios } from "./modules/simulation/simulation.service.js";
import { attachRealtime, closeRealtime } from "./realtime/socket.js";

async function main() {
  const app = createApp();
  const server = createServer(app);
  attachRealtime(server);

  // Pornim chiar dacă bazele lipsesc: /api/health arată ce nu merge, iar Mongo/Redis se reconectează singure.
  await Promise.all([
    connectDatabase().then(async () => {
      // Scenariile de performanță din modul demo (le adaugă doar pe cele lipsă).
      if (env.DATA_MODE === "mock") await ensureScenarios();
      // Editările cu AI întrerupte de o repornire pot fi cerute din nou.
      await recoverAiEdits().catch(() => undefined);
    }).catch((err: Error) =>
      logger.error({ err: err.message }, "MongoDB nu răspunde. Ai pornit `docker compose up -d`?"),
    ),
    connectRedis().catch((err: Error) =>
      logger.error({ err: err.message }, "Redis nu răspunde. Ai pornit `docker compose up -d`?"),
    ),
  ]);

  const videoWorker = startVideoAnalysisWorker();
  const reportWorker = startReportWorker();
  // Invitațiile fără răspuns expiră și campaniile ajunse la `endsAt` se încheie singure.
  const campaignLifecycle = startCampaignLifecycle();

  server.listen(env.PORT, () => {
    logger.info(`API pornit pe http://localhost:${env.PORT}/api (DATA_MODE=${env.DATA_MODE})`);
  });

  let closing = false;
  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    logger.info({ signal }, "Oprire...");
    campaignLifecycle.close();
    await closeRealtime();
    server.close();
    await Promise.allSettled([videoWorker?.close(), reportWorker?.close()]);
    await Promise.allSettled([disconnectDatabase(), disconnectRedis()]);
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err: unknown) => {
  // EnvError are deja un mesaj clar în română.
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
