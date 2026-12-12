import { Router } from "express";
import { authenticate } from "../../core/middleware/authenticate.js";
import { authorize } from "../../core/middleware/authorize.js";
import { validate } from "../../core/middleware/validate.js";
import { paginationSchema } from "../../core/utils/pagination.js";
import { sponsorAiRouter } from "../ai/ai.routes.js";
import { sponsorMessageRouter } from "../messages/messages.routes.js";
import { sponsorSearchRouter } from "../search/search.routes.js";
import { sponsorSalesRouter } from "../sales-data/sales-data.routes.js";
import { sponsorReportRouter } from "../reports/reports.routes.js";
import { sponsorSubmissionRouter } from "../submissions/submissions.routes.js";
import * as controller from "./campaigns.controller.js";
import {
  campaignOptionsSchema, campaignParamsSchema, cpmSchema, createCampaignSchema, respondInvitationSchema,
} from "./campaigns.schema.js";

export const sponsorRouter = Router();
export const influencerCampaignRouter = Router();

const list = validate({ query: paginationSchema });
const id = validate({ params: campaignParamsSchema });

sponsorRouter.use(authenticate, authorize("BRAND"));
sponsorRouter.use(sponsorSubmissionRouter);
sponsorRouter.use(sponsorReportRouter);
sponsorRouter.use("/messages", sponsorMessageRouter);
sponsorRouter.use("/ai", sponsorAiRouter);
sponsorRouter.use("/sales", sponsorSalesRouter);
sponsorRouter.use(sponsorSearchRouter);
sponsorRouter.get("/dashboard", controller.sponsorDashboard);
sponsorRouter.get("/campaigns", list, controller.list);
sponsorRouter.post("/campaigns", validate({ body: createCampaignSchema }), controller.create);
sponsorRouter.get("/campaigns/options", validate({ query: campaignOptionsSchema }), controller.options);
sponsorRouter.get("/campaigns/:id", id, controller.detail);
sponsorRouter.patch("/campaigns/:id/cpm", validate({ params: campaignParamsSchema, body: cpmSchema }), controller.updateCpm);

influencerCampaignRouter.get("/", list, controller.list);
influencerCampaignRouter.get("/:id", id, controller.detail);
// Doar brandul face campanii; influencerul acceptă sau refuză invitația.
influencerCampaignRouter.post("/:id/accept", id, controller.acceptInvitation);
influencerCampaignRouter.post(
  "/:id/decline",
  validate({ params: campaignParamsSchema, body: respondInvitationSchema }),
  controller.declineInvitation,
);
