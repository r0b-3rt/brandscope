import { Router } from "express";
import { authenticate } from "../../core/middleware/authenticate.js";
import { authorize } from "../../core/middleware/authorize.js";
import { validate } from "../../core/middleware/validate.js";
import { sponsorAiRouter } from "../ai/ai.routes.js";
import { sponsorMessageRouter } from "../messages/messages.routes.js";
import { sponsorFestivalRouter } from "../live/live.routes.js";
import { sponsorSearchRouter } from "../search/search.routes.js";
import { sponsorSalesRouter } from "../sales-data/sales-data.routes.js";
import { sponsorReportRouter } from "../reports/reports.routes.js";
import { sponsorSubmissionRouter } from "../submissions/submissions.routes.js";
import * as controller from "./campaigns.controller.js";
import {
  campaignListSchema, campaignOptionsSchema, campaignParamsSchema, cancelCampaignSchema, cpmSchema,
  createCampaignSchema, deliverableInputSchema, invitationParamsSchema, respondInvitationSchema, updateCampaignSchema,
} from "./campaigns.schema.js";

export const sponsorRouter = Router();
export const influencerCampaignRouter = Router();

const list = validate({ query: campaignListSchema });
const id = validate({ params: campaignParamsSchema });
const withBody = (body: Parameters<typeof validate>[0]["body"]) => validate({ params: campaignParamsSchema, body });

sponsorRouter.use(authenticate, authorize("BRAND"));
sponsorRouter.use(sponsorSubmissionRouter);
sponsorRouter.use(sponsorReportRouter);
sponsorRouter.use("/messages", sponsorMessageRouter);
sponsorRouter.use("/ai", sponsorAiRouter);
sponsorRouter.use("/sales", sponsorSalesRouter);
sponsorRouter.use(sponsorSearchRouter);
sponsorRouter.use(sponsorFestivalRouter);
sponsorRouter.get("/dashboard", controller.sponsorDashboard);

// Campanii: doar brandul le creează și le gestionează.
sponsorRouter.get("/campaigns/form", controller.form);
sponsorRouter.get("/campaigns/options", validate({ query: campaignOptionsSchema }), controller.options);
sponsorRouter.get("/campaigns", list, controller.list);
sponsorRouter.post("/campaigns", validate({ body: createCampaignSchema }), controller.create);
sponsorRouter.get("/campaigns/:id", id, controller.detail);
sponsorRouter.patch("/campaigns/:id", withBody(updateCampaignSchema), controller.update);
sponsorRouter.post("/campaigns/:id/publish", id, controller.publish);
sponsorRouter.post("/campaigns/:id/cancel", withBody(cancelCampaignSchema), controller.cancel);
sponsorRouter.patch("/campaigns/:id/cpm", withBody(cpmSchema), controller.updateCpm);
// Invitații: invitare (sau ofertă nouă după refuz / expirare / retragere) și retragere.
sponsorRouter.post("/campaigns/:id/invitations", withBody(deliverableInputSchema), controller.invite);
sponsorRouter.delete(
  "/campaigns/:id/invitations/:creatorId",
  validate({ params: invitationParamsSchema, body: cancelCampaignSchema }),
  controller.revoke,
);

// Influencerul vede aceleași câmpuri și doar acceptă sau refuză.
influencerCampaignRouter.get("/form", controller.form);
influencerCampaignRouter.get("/", list, controller.list);
influencerCampaignRouter.get("/:id", id, controller.detail);
influencerCampaignRouter.post("/:id/accept", id, controller.acceptInvitation);
influencerCampaignRouter.get("/:id/reports", id, controller.creatorReports);
influencerCampaignRouter.get("/:id/collaboration", id, controller.creatorCollaboration);
influencerCampaignRouter.post("/:id/decline", withBody(respondInvitationSchema), controller.declineInvitation);
