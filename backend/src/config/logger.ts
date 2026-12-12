import { pino } from "pino";
import { env, isTest } from "./env.js";

export const logger = pino({
  level: isTest ? "silent" : env.LOG_LEVEL,
  redact: {
    paths: ["*.password", "*.passwordHash", "*.accessToken", "*.refreshToken", "*.authorization", "*.cookie"],
    censor: "[ascuns]",
  },
});
