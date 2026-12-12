import { Router } from "express";
import { getAuth } from "../../core/middleware/authorize.js";
import { validate } from "../../core/middleware/validate.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { campaignParamsSchema } from "../campaigns/campaigns.schema.js";
import { searchInfluencersSchema, type SearchInfluencersQuery } from "./search.schema.js";
import { recommendInfluencers, searchInfluencers } from "./search.service.js";

/** Montat în sponsorRouter (autentificare + BRAND). */
export const sponsorSearchRouter = Router();

sponsorSearchRouter.get("/search/influencers", validate({ query: searchInfluencersSchema }), async (req, res) => {
  const { data, meta } = await searchInfluencers(getAuth(req).organizationId, res.locals.query as SearchInfluencersQuery);
  sendData(res, data, 200, meta);
});

sponsorSearchRouter.get("/campaigns/:id/recommendations", validate({ params: campaignParamsSchema }), async (req, res) => {
  sendData(res, await recommendInfluencers(getAuth(req).organizationId, (res.locals.params as { id: string }).id));
});
