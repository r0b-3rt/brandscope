import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { logger } from "../../config/logger.js";

export const requestLogger: RequestHandler = (req, res, next) => {
  const id = req.get("x-request-id") ?? randomUUID();
  res.setHeader("x-request-id", id);
  if (req.originalUrl === "/api/health") return next();
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
    logger[level]({ id, method: req.method, url: req.originalUrl, status: res.statusCode, ms: Math.round(ms) }, "cerere");
  });
  next();
};
