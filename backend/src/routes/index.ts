import { Router } from "express";
import { adminRouter } from "../modules/admin/admin.routes.js";
import { liveRouter } from "../modules/live/live.routes.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { sponsorRouter } from "../modules/campaigns/campaigns.routes.js";
import { festivalRouter } from "../modules/festival/festival.routes.js";
import { sensorRouter } from "../modules/sensors/sensors.routes.js";
import { contactRouter } from "../modules/contact/contact.routes.js";
import { healthRouter } from "../modules/health/health.routes.js";
import { printReportRouter, publicReportRouter } from "../modules/reports/reports.routes.js";
import { influencerRouter } from "../modules/users/users.routes.js";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/contact", contactRouter);
apiRouter.use("/public", publicReportRouter);
apiRouter.use("/print", printReportRouter);
apiRouter.use("/sensors", sensorRouter);

apiRouter.use("/sponsor", sponsorRouter);
apiRouter.use("/influencer", influencerRouter);
apiRouter.use("/festival", festivalRouter);
apiRouter.use("/admin", adminRouter);
apiRouter.use("/live", liveRouter);
