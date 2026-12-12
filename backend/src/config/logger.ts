import { pino } from "pino";
import { env, isProduction, isTest } from "./env.js";

export const logger = pino({
  level: isTest ? "silent" : env.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      'req.headers["x-sensor-key"]',
      "*.password",
      "*.passwordHash",
      "*.accessToken",
      "*.refreshToken",
    ],
    censor: "[ascuns]",
  },
  ...(isProduction || isTest
    ? {}
    : { transport: { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:HH:MM:ss" } } }),
});
