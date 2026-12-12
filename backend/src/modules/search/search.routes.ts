import { Router } from "express";
import { getAuth } from "../../core/middleware/authorize.js";
import { validate } from "../../core/middleware/validate.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { campaignParamsSchema } from "../campaigns/campaigns.schema.js";
import { searchInfluencersSchema, type SearchInfluencersQuery } from "./search.schema.js";
import { recommendInfluencers, searchInfluencers } from "./search.service.js";
import { collaborationReport } from "../reports/collaborationReport.service.js";
import { objectIdSchema } from "../campaigns/campaigns.schema.js";
import { z } from "zod";

const collaborationParams = validate({ params: z.object({ id: objectIdSchema, creatorId: objectIdSchema }) });
type CollaborationParams = { id: string; creatorId: string };

/** Montat în sponsorRouter (autentificare + BRAND). */
export const sponsorSearchRouter = Router();

sponsorSearchRouter.get("/search/influencers", validate({ query: searchInfluencersSchema }), async (req, res) => {
  const { data, meta } = await searchInfluencers(getAuth(req).organizationId, res.locals.query as SearchInfluencersQuery);
  sendData(res, data, 200, meta);
});

sponsorSearchRouter.get("/campaigns/:id/recommendations", validate({ params: campaignParamsSchema }), async (req, res) => {
  sendData(res, await recommendInfluencers(getAuth(req).organizationId, (res.locals.params as { id: string }).id));
});

/** Raportul întregii colaborări cu un influencer (toate clipurile lui din campanie). */
sponsorSearchRouter.get("/campaigns/:id/collaborations/:creatorId", collaborationParams, async (req, res) => {
  const { id, creatorId } = res.locals.params as CollaborationParams;
  sendData(res, await collaborationReport(id, creatorId, { role: "BRAND", organizationId: getAuth(req).organizationId }));
});

/** Alți influenceri potriviți pentru campania următoare, comparați cu cel din colaborare. */
sponsorSearchRouter.get("/campaigns/:id/collaborations/:creatorId/recommendations", collaborationParams, async (req, res) => {
  const { id, creatorId } = res.locals.params as CollaborationParams;
  const brandId = getAuth(req).organizationId;
  const report = await collaborationReport(id, creatorId, { role: "BRAND", organizationId: brandId });
  sendData(res, await recommendInfluencers(brandId, id, { name: report.creator.name, score: report.score }));
});
