import { Router } from "express";
import { getAuth } from "../../core/middleware/authorize.js";
import { validate } from "../../core/middleware/validate.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { type ListMessages, listMessagesSchema, sendMessageSchema } from "./messages.schema.js";
import { listMessages, sendMessages } from "./messages.service.js";

export const sponsorMessageRouter = Router();
export const influencerMessageRouter = Router();

for (const router of [sponsorMessageRouter, influencerMessageRouter]) {
  router.get("/", validate({ query: listMessagesSchema }), async (req, res) => {
    const { data, meta } = await listMessages(getAuth(req), res.locals.query as ListMessages);
    sendData(res, data, 200, meta);
  });
}

sponsorMessageRouter.post("/", validate({ body: sendMessageSchema }), async (req, res) => {
  sendData(res, await sendMessages(getAuth(req).organizationId, req.body), 201);
});
