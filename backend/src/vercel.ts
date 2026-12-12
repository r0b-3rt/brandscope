import express from "express";
import { createApp } from "./app.js";
import { connectDatabase } from "./config/database.js";
import { logger } from "./config/logger.js";

/**
 * Intrarea pentru Vercel (funcție serverless). `server.ts` rămâne pentru dezvoltare și servere
 * obișnuite. Aici nu pornim Socket.IO, workerii BullMQ sau verificarea periodică a campaniilor:
 * au nevoie de un proces care rulează permanent.
 */
let connection: Promise<void> | null = null;

const app = express();

// O singură conectare per instanță; dacă eșuează, reîncercăm la cererea următoare.
app.use(async (_req, _res, next) => {
  connection ??= connectDatabase().catch((err: Error) => {
    connection = null;
    logger.error({ err: err.message }, "MongoDB nu răspunde.");
  });
  await connection;
  next();
});
app.use(createApp());

export default app;
