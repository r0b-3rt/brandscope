import { pingDatabase } from "../../config/database.js";
import { env } from "../../config/env.js";
import { pingRedis, redisEnabled } from "../../config/redis.js";

export interface HealthStatus {
  status: "ok" | "degraded";
  mongo: "up" | "down";
  redis: "up" | "down" | "disabled";
  dataMode: "mock" | "live";
  uptimeSec: number;
  time: string;
}

export async function getHealth(): Promise<HealthStatus> {
  const [mongoUp, redisUp] = await Promise.all([pingDatabase(), redisEnabled ? pingRedis() : null]);
  const redisOk = redisUp !== false;
  return {
    status: mongoUp && redisOk ? "ok" : "degraded",
    mongo: mongoUp ? "up" : "down",
    redis: redisUp === null ? "disabled" : redisUp ? "up" : "down",
    dataMode: env.DATA_MODE,
    uptimeSec: Math.round(process.uptime()),
    time: new Date().toISOString(),
  };
}
