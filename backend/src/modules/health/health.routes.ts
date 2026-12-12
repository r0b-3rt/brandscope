import { Router } from "express";
import { getHealth } from "./health.service.js";

export const healthRouter = Router();

/** 200 când MongoDB și Redis răspund, 503 altfel (corpul spune ce lipsește). */
healthRouter.get("/", async (_req, res) => {
  const health = await getHealth();
  res.status(health.status === "ok" ? 200 : 503).json({ data: health });
});

/**
 * „Procesul trăiește”: 200 imediat ce serverul ascultă, chiar dacă MongoDB sau Redis nu răspund încă.
 * Pentru verificarea platformei de hosting (Railway / Render), ca deploy-ul să nu pice din cauza bazei;
 * starea bazelor se vede la GET /api/health.
 */
healthRouter.get("/live", (_req, res) => {
  res.json({ data: { status: "alive", uptimeSec: Math.round(process.uptime()) } });
});
