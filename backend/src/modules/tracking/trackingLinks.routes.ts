import { Router } from "express";
import { z } from "zod";
import { validate } from "../../core/middleware/validate.js";
import { followTrackingLink } from "./trackingLinks.service.js";

export const trackingRouter = Router();
const codeParams = z.object({ code: z.string().regex(/^[A-Za-z0-9_-]{4,32}$/) });

trackingRouter.route("/r/:code")
  .head(validate({ params: codeParams }), async (_req, res) => {
    res.set("Cache-Control", "no-store").redirect(302, await followTrackingLink(res.locals.params.code, false));
  })
  .get(validate({ params: codeParams }), async (_req, res) => {
    res.set("Cache-Control", "no-store").redirect(302, await followTrackingLink(res.locals.params.code, true));
  });
