import { Router } from "express";
import { z } from "zod";
import { unauthorized } from "../../core/errors/httpErrors.js";
import { createRateLimiter } from "../../core/middleware/rateLimiter.js";
import { validate } from "../../core/middleware/validate.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { sensorCountsSchema, type SensorCountsInput } from "./sensors.schema.js";
import { authenticateSensor, ingestCounts } from "./sensors.service.js";

export const sensorRouter = Router();
const sensorLimiter = createRateLimiter({ windowMinutes: 1, max: 240 });
const params = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i) });

/** POST /api/sensors/:id/counts — `:id` e standul, antet `X-Sensor-Key`. */
sensorRouter.post("/:id/counts", sensorLimiter, async (req, res, next) => {
  const parsed = params.safeParse(req.params);
  // Același 401 pentru stand inexistent și cheie greșită, ca să nu se poată ghici standurile.
  const stand = parsed.success ? await authenticateSensor(parsed.data.id, req.get("x-sensor-key")) : null;
  if (!stand) return next(unauthorized("Senzor neautorizat."));
  res.locals.stand = stand;
  next();
}, validate({ body: sensorCountsSchema }), async (req, res) => {
  const body = req.body as SensorCountsInput;
  sendData(res, await ingestCounts(res.locals.stand, body.counts, body.source));
});
