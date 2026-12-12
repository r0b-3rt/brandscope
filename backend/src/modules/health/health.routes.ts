import { Router } from "express";
import { getHealth } from "./health.service.js";

export const healthRouter = Router();

/** 200 când MongoDB și Redis răspund, 503 altfel (corpul spune ce lipsește). */
healthRouter.get("/", async (_req, res) => {
  const health = await getHealth();
  res.status(health.status === "ok" ? 200 : 503).json({ data: health });
});
