import { Redis } from "ioredis";
import { env } from "./env.js";
import { logger } from "./logger.js";

let client: Redis | null = null;

/** Conexiune comună. `maxRetriesPerRequest: null` e cerut de BullMQ. */
export const redisEnabled = Boolean(env.REDIS_URL);

export function getRedis(): Redis {
  if (!env.REDIS_URL) throw new Error("REDIS_URL lipsește din backend/.env");
  if (!client) {
    client = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, lazyConnect: true });
    let lastError = "";
    client.on("error", (err: Error) => {
      // Evităm să umplem consola cu aceeași eroare la fiecare reîncercare.
      if (err.message !== lastError) logger.warn({ err: err.message }, "Redis indisponibil");
      lastError = err.message;
    });
    client.on("ready", () => {
      lastError = "";
      logger.info("Redis conectat");
    });
  }
  return client;
}

export async function connectRedis(): Promise<void> {
  if (!redisEnabled) {
    logger.info("Redis dezactivat (REDIS_URL gol). Joburile în fundal vor cere Redis mai târziu.");
    return;
  }
  const redis = getRedis();
  if (redis.status === "wait") await redis.connect();
}

export async function pingRedis(): Promise<boolean> {
  if (!client || client.status !== "ready") return false;
  try {
    return (await client.ping()) === "PONG";
  } catch {
    return false;
  }
}

export async function disconnectRedis(): Promise<void> {
  if (client) {
    client.disconnect();
    client = null;
  }
}
