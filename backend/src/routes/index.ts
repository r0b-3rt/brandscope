import { Router } from "express";
import { authRouter } from "../modules/auth/auth.routes.js";
import { sponsorRouter } from "../modules/campaigns/campaigns.routes.js";
import { contactRouter } from "../modules/contact/contact.routes.js";
import { healthRouter } from "../modules/health/health.routes.js";
import { publicReportRouter } from "../modules/reports/reports.routes.js";
import { influencerRouter } from "../modules/users/users.routes.js";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/contact", contactRouter);
apiRouter.use("/public", publicReportRouter);

apiRouter.use("/sponsor", sponsorRouter);
apiRouter.use("/influencer", influencerRouter);
