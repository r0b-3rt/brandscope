import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../../core/middleware/authorize.js";
import { validate } from "../../core/middleware/validate.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { objectIdSchema } from "../campaigns/campaigns.schema.js";
import { draftFeedback, draftInvite } from "./messageDraft.service.js";

export const sponsorAiRouter = Router();
const instructions = z.string().trim().max(1200).default("");
const feedbackSchema = z.object({ submissionId: objectIdSchema, instructions });
const inviteSchema = z.object({ campaignId: objectIdSchema, creatorId: objectIdSchema, instructions });

sponsorAiRouter.post("/draft-feedback", validate({ body: feedbackSchema }), async (req, res) => {
  const input: z.infer<typeof feedbackSchema> = req.body;
  sendData(res, await draftFeedback(getAuth(req).organizationId, input.submissionId, input.instructions));
});

sponsorAiRouter.post("/draft-invite", validate({ body: inviteSchema }), async (req, res) => {
  const input: z.infer<typeof inviteSchema> = req.body;
  sendData(res, await draftInvite(getAuth(req).organizationId, input.campaignId, input.creatorId, input.instructions));
});
