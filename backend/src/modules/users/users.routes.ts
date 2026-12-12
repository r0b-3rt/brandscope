import { Router } from "express";
import { authenticate } from "../../core/middleware/authenticate.js";
import { authorize } from "../../core/middleware/authorize.js";
import { validate } from "../../core/middleware/validate.js";
import { influencerCampaignRouter } from "../campaigns/campaigns.routes.js";
import { influencerMessageRouter } from "../messages/messages.routes.js";
import { influencerFestivalRouter } from "../live/live.routes.js";
import { influencerReportRouter } from "../reports/reports.routes.js";
import { submissionRouter } from "../submissions/submissions.routes.js";
import * as controller from "./users.controller.js";
import { updateInfluencerAccountSchema } from "./users.schema.js";

export const influencerRouter = Router();

influencerRouter.use(authenticate, authorize("CREATOR"));
influencerRouter.get("/dashboard", controller.dashboard);
influencerRouter.get("/account", controller.account);
influencerRouter.patch("/account", validate({ body: updateInfluencerAccountSchema }), controller.updateAccount);
influencerRouter.use("/messages", influencerMessageRouter);
influencerRouter.use(submissionRouter);
influencerRouter.use(influencerReportRouter);
influencerRouter.use(influencerFestivalRouter);
influencerRouter.use("/campaigns", influencerCampaignRouter);
