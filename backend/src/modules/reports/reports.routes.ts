import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../../core/middleware/authorize.js";
import { validate } from "../../core/middleware/validate.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { forbidden } from "../../core/errors/httpErrors.js";
import { verifyPrintToken } from "../../core/utils/jwt.js";
import { paginationSchema, type Pagination } from "../../core/utils/pagination.js";
import { campaignParamsSchema } from "../campaigns/campaigns.schema.js";
import { sendMedia } from "../submissions/submissions.routes.js";
import { sampleReport } from "./reportBuilder.service.js";
import { ensureReportPdf, pdfFileName } from "./reportPdf.service.js";
import { renderReportHtml, renderStandReportHtml } from "./reportPrint.js";
import { createReportSchema, historyQuerySchema, printQuerySchema } from "./reports.schema.js";
import {
  createReport, describeReport, getCreatorReport, getReportForPrint, getSponsorReport, listHistory, listReports, reportMediaPath,
} from "./reports.service.js";

export const sponsorReportRouter = Router();
/** Montat sub /api/influencer (deja autentificat ca influencer). */
export const influencerReportRouter = Router();
export const publicReportRouter = Router();
export const printReportRouter = Router();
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
influencerReportRouter.get("/reports/:id", id, async (req, res) => {
  sendData(res, describeReport(await getCreatorReport(getAuth(req).organizationId, res.locals.params.id), "influencer"));
});
sponsorReportRouter.get("/reports/:id/video", id, async (req, res, next) => {
  const report = await getSponsorReport(getAuth(req).organizationId, res.locals.params.id);
  sendMedia(res, reportMediaPath(report), next);
});
sponsorReportRouter.get("/reports/:id/frames/:requirementId", validate({ params: frameParams }), async (req, res, next) => {
  const report = await getSponsorReport(getAuth(req).organizationId, res.locals.params.id);
  sendMedia(res, reportMediaPath(report, res.locals.params.requirementId), next);
});
sponsorReportRouter.get("/history", validate({ query: paginationSchema.extend(historyQuerySchema.shape) }), async (req, res) => {
  const { campaignId, ...pagination } = res.locals.query as Pagination & { campaignId?: string };
  const { data, meta } = await listHistory(getAuth(req).organizationId, pagination, campaignId);
  sendData(res, data, 200, meta);
});
sponsorReportRouter.get("/reports/:id/pdf", id, async (req, res, next) => {
  const report = await getSponsorReport(getAuth(req).organizationId, res.locals.params.id);
  const pdfPath = await ensureReportPdf(report);
  res.attachment(pdfFileName(report));
  sendMedia(res, pdfPath, next);
});

/** Pagina pe care o deschide Playwright: fără sesiune, doar cu tokenul de 5 minute emis pentru acest raport. */
const printParams = validate({ params: campaignParamsSchema, query: printQuerySchema });
function checkPrintToken(token: string, reportId: string) {
  if (!verifyPrintToken(token, reportId)) throw forbidden("Linkul de print a expirat sau nu e valid.");
}
printReportRouter.get("/reports/:id", printParams, async (_req, res) => {
  const { id: reportId } = res.locals.params as { id: string };
  checkPrintToken((res.locals.query as { token: string }).token, reportId);
  const report = await getReportForPrint(reportId);
  res.set({ "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" });
  const data = (report.data ?? {}) as Record<string, unknown>;
  res.type("html").send(report.type === "STAND"
    ? renderStandReportHtml({ id: reportId }, data)
    : renderReportHtml({ id: reportId, milestone: report.milestone, score: report.score ?? null }, data));
});
/** Aceleași date în JSON, pentru o pagină de print din frontend (PDF_PRINT_URL). */
printReportRouter.get("/reports/:id/data", printParams, async (_req, res) => {
  const { id: reportId } = res.locals.params as { id: string };
  checkPrintToken((res.locals.query as { token: string }).token, reportId);
  res.set("Cache-Control", "private, no-store");
  sendData(res, describeReport(await getReportForPrint(reportId)));
});
publicReportRouter.get("/sample-report", (_req, res) => sendData(res, sampleReport()));
