import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../core/middleware/authenticate.js";
import { getAuth } from "../../core/middleware/authorize.js";
import { validate } from "../../core/middleware/validate.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { objectIdSchema } from "../campaigns/campaigns.schema.js";
import { trafficQuerySchema } from "../festival/festival.schema.js";
import { festivalPosts, liveFestivals, liveOverview, loadFestival } from "./festivalLive.service.js";
import { involvedFestivals, liveRole } from "./liveAccess.js";
import { ambassadorFestival, assertInvolved, brandFestival, myFestivals } from "./festivalInsights.service.js";
import { trafficSeries, type TrafficQuery } from "./live.service.js";

/**
 * /api/live: live-ul festivalurilor, comun pentru festival, branduri, ambasadori (influenceri) și adminii BrandScope.
 * Fiecare vede doar festivalurile la care participă (vezi liveAccess.ts). În timp real: socket.io, `live:join`.
 */
export const liveRouter = Router();
liveRouter.use(authenticate);

const festivalParams = validate({ params: z.object({ id: objectIdSchema }) });
const festivalId = (res: { locals: Record<string, unknown> }) => (res.locals.params as { id: string }).id;

liveRouter.get("/festivals", async (req, res) => {
  sendData(res, await liveFestivals(await involvedFestivals(getAuth(req))));
});

liveRouter.get("/festivals/:id", festivalParams, async (req, res) => {
  const auth = getAuth(req);
  await loadFestival(festivalId(res));
  const role = await liveRole(auth, festivalId(res));
  sendData(res, await liveOverview(festivalId(res), role, { organizationId: auth.organizationId }));
});

/** Seria de trafic (implicit ultimele 3 ore, la 5 minute), cu postările ambasadorilor din interval ca repere. */
liveRouter.get("/festivals/:id/traffic", validate({ params: z.object({ id: objectIdSchema }), query: trafficQuerySchema }), async (req, res) => {
  await loadFestival(festivalId(res));
  await liveRole(getAuth(req), festivalId(res));
  const query = res.locals.query as TrafficQuery;
  const [series, posts] = await Promise.all([trafficSeries(festivalId(res), query), festivalPosts(festivalId(res))]);
  sendData(res, {
    ...series,
    posts: posts.filter((p) => p.postedAt >= query.from && p.postedAt < query.to).map((p) => ({
      submissionId: p.submissionId, at: p.postedAt, creatorName: p.creator.name, brandName: p.brand.name, platform: p.platform,
      standIds: p.stands.map((s) => s.id),
    })),
  });
});

/** Toate postările ambasadorilor de la festival, cu efectul lor asupra traficului. */
liveRouter.get("/festivals/:id/posts", festivalParams, async (req, res) => {
  await loadFestival(festivalId(res));
  await liveRole(getAuth(req), festivalId(res));
  sendData(res, await festivalPosts(festivalId(res)));
});

// ---------- Festivalul văzut de brand și de ambasador (montate în /api/sponsor și /api/influencer) ----------

export const sponsorFestivalRouter = Router();
export const influencerFestivalRouter = Router();

for (const [router, audience] of [[sponsorFestivalRouter, "BRAND"], [influencerFestivalRouter, "CREATOR"]] as const) {
  router.get("/festivals", async (req, res) => {
    const involved = await involvedFestivals(getAuth(req));
    sendData(res, await myFestivals(involved ?? new Map()));
  });
  router.get("/festivals/:id", festivalParams, async (req, res) => {
    const auth = getAuth(req);
    const role = assertInvolved(await involvedFestivals(auth), festivalId(res));
    sendData(res, audience === "BRAND"
      ? await brandFestival(auth.organizationId, festivalId(res), role)
      : await ambassadorFestival(auth.organizationId, festivalId(res), role));
  });
}
