import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../../core/middleware/authorize.js";
import { validate } from "../../core/middleware/validate.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { paginationSchema, type Pagination } from "../../core/utils/pagination.js";
import { campaignParamsSchema } from "../campaigns/campaigns.schema.js";
import { sendMedia } from "../submissions/submissions.routes.js";
import { sampleReport } from "./reportBuilder.service.js";
import { createReportSchema } from "./reports.schema.js";
import { createReport, describeReport, getSponsorReport, listReports, reportMediaPath } from "./reports.service.js";

export const sponsorReportRouter = Router();
export const publicReportRouter = Router();
const id = validate({ params: campaignParamsSchema });
const frameParams = campaignParamsSchema.extend({ requirementId: z.string().min(1).max(40) });

sponsorReportRouter.get("/campaigns/:id/reports", validate({ params: campaignParamsSchema, query: paginationSchema }), async (req, res) => {
  const { data, meta } = await listReports(getAuth(req).organizationId, res.locals.params.id, res.locals.query as Pagination);
  sendData(res, data, 200, meta);
});
sponsorReportRouter.post("/campaigns/:id/reports", validate({ params: campaignParamsSchema, body: createReportSchema }), async (req, res) => {
  sendData(res, await createReport(getAuth(req).organizationId, res.locals.params.id, req.body), 202);
});
sponsorReportRouter.get("/reports/:id", id, async (req, res) => {
  sendData(res, describeReport(await getSponsorReport(getAuth(req).organizationId, res.locals.params.id)));
});
sponsorReportRouter.get("/reports/:id/video", id, async (req, res, next) => {
  const report = await getSponsorReport(getAuth(req).organizationId, res.locals.params.id);
  sendMedia(res, reportMediaPath(report), next);
});
sponsorReportRouter.get("/reports/:id/frames/:requirementId", validate({ params: frameParams }), async (req, res, next) => {
  const report = await getSponsorReport(getAuth(req).organizationId, res.locals.params.id);
  sendMedia(res, reportMediaPath(report, res.locals.params.requirementId), next);
});
publicReportRouter.get("/sample-report", (_req, res) => sendData(res, sampleReport()));
