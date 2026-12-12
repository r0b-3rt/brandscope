import { Router } from "express";
import { authenticate } from "../../core/middleware/authenticate.js";
import { authorize, getAuth, requireOwner, requireStats } from "../../core/middleware/authorize.js";
import { validate } from "../../core/middleware/validate.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { heatmap, trafficSeries, type TrafficQuery } from "../live/live.service.js";
import { ensureReportPdf, pdfFileName } from "../reports/reportPdf.service.js";
import { sendMedia } from "../submissions/submissions.routes.js";
import {
  assertOwnStand, describeFestivalReport, festivalAccount, festivalDashboard, festivalInfluencers, festivalMembers,
  festivalSponsors, getFestivalReport, updateFestivalAccount, updateFestivalMember,
} from "./festival.service.js";
import { addMemberSchema, brandSearchSchema, createStandSchema, idParamsSchema, standParamsSchema, updateStandSchema, trafficQuerySchema, updateFestivalAccountSchema, updateMemberSchema } from "./festival.schema.js";
import { createStandReport } from "./standReport.service.js";
import { addFestivalMember } from "../organizations/festivalAccounts.service.js";
import { createStand, listStands, rotateSensorKey, searchBrands, updateStand } from "./stands.service.js";

export const festivalRouter = Router();
const org = (req: Parameters<typeof getAuth>[0]) => getAuth(req).organizationId;
const id = validate({ params: idParamsSchema });

festivalRouter.use(authenticate, authorize("FESTIVAL"));

// Contul și membrii: orice membru vede; doar OWNER modifică.
festivalRouter.get("/account", async (req, res) => sendData(res, await festivalAccount(org(req))));
festivalRouter.patch("/account", requireOwner, validate({ body: updateFestivalAccountSchema }), async (req, res) => {
  sendData(res, await updateFestivalAccount(org(req), req.body));
});
festivalRouter.get("/members", async (req, res) => sendData(res, await festivalMembers(org(req))));
// Adminul festivalului (OWNER) își adaugă colegii; fiecare primește pe email linkul de activare.
festivalRouter.post("/members", requireOwner, validate({ body: addMemberSchema }), async (req, res) => {
  sendData(res, await addFestivalMember(org(req), req.body), 201);
});
festivalRouter.patch("/members/:id", requireOwner, validate({ params: idParamsSchema, body: updateMemberSchema }), async (req, res) => {
  sendData(res, await updateFestivalMember(org(req), res.locals.params.id, req.body.canViewStats));
});

// Standurile (câte un ESP32 fiecare): toți membrii le văd; doar adminul festivalului le creează și le schimbă.
festivalRouter.get("/stands", async (req, res) => sendData(res, await listStands(org(req))));
festivalRouter.get("/brands", validate({ query: brandSearchSchema }), async (_req, res) => {
  sendData(res, await searchBrands((res.locals.query as { q?: string }).q));
});
festivalRouter.post("/stands", requireOwner, validate({ body: createStandSchema }), async (req, res) => {
  sendData(res, await createStand(org(req), req.body), 201);
});
festivalRouter.patch("/stands/:standId", requireOwner, validate({ params: standParamsSchema, body: updateStandSchema }), async (req, res) => {
  sendData(res, await updateStand(org(req), res.locals.params.standId, req.body));
});
festivalRouter.post("/stands/:standId/sensor-key", requireOwner, validate({ params: standParamsSchema }), async (req, res) => {
  sendData(res, await rotateSensorKey(org(req), res.locals.params.standId));
});

// Statisticile cer canViewStats.
festivalRouter.use(requireStats);
festivalRouter.get("/dashboard", async (req, res) => sendData(res, await festivalDashboard(org(req))));
festivalRouter.get("/live/heatmap", async (req, res) => sendData(res, await heatmap(org(req))));
festivalRouter.get("/live/traffic", validate({ query: trafficQuerySchema }), async (req, res) => {
  const query = res.locals.query as TrafficQuery;
  if (query.standId) await assertOwnStand(org(req), query.standId);
  sendData(res, await trafficSeries(org(req), query));
});
festivalRouter.get("/sponsors", async (req, res) => sendData(res, await festivalSponsors(org(req))));
festivalRouter.post("/sponsors/:standId/reports", validate({ params: standParamsSchema }), async (req, res) => {
  const report = await createStandReport(org(req), res.locals.params.standId);
  sendData(res, describeFestivalReport(report.toObject()), 201);
});
festivalRouter.get("/influencers", async (req, res) => sendData(res, await festivalInfluencers(org(req))));
festivalRouter.get("/reports/:id", id, async (req, res) => {
  sendData(res, describeFestivalReport(await getFestivalReport(org(req), res.locals.params.id)));
});
festivalRouter.get("/reports/:id/pdf", id, async (req, res, next) => {
  const report = await getFestivalReport(org(req), res.locals.params.id);
  const pdfPath = await ensureReportPdf(report);
  res.attachment(pdfFileName(report));
  sendMedia(res, pdfPath, next);
});
