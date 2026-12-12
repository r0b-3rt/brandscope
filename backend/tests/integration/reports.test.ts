import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { disconnectRedis } from "../../src/config/redis.js";
import { signSession } from "../../src/core/utils/jwt.js";
import { startReportWorker } from "../../src/jobs/queues/report.queue.js";
import {
  CampaignModel, MembershipModel, MetricSnapshotModel, OrganizationModel, ReportModel,
  SalesUploadModel, SubmissionModel, TrackingLinkModel, UserModel,
} from "../../src/models/index.js";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";

const HOUR = 60 * 60 * 1000;
const app = createApp();
const available = await mongoAvailable();
const redis = env.REDIS_URL ? new Redis(env.REDIS_URL, {
  lazyConnect: true, retryStrategy: () => null, connectTimeout: 1000,
}) : null;
redis?.on("error", () => {});
const redisReady = await redis?.connect().then(() => true, () => false);
redis?.disconnect();

async function account(type: "BRAND" | "CREATOR", name: string) {
  const org = await OrganizationModel.create({ type, name });
  const user = await UserModel.create({ email: `${name}@test.ro`, passwordHash: "demo", emailVerified: true });
  await MembershipModel.create({ userId: user._id, organizationId: org._id, role: "OWNER" });
  return { id: String(org._id), authorization: `Bearer ${signSession({ sub: String(user._id), org: String(org._id) })}` };
}

describe.runIf(available && Boolean(redisReady))("rapoarte și tracking", () => {
  let worker: ReturnType<typeof startReportWorker>;

  beforeAll(async () => {
    await connectTestDb("reports");
    worker = startReportWorker(150);
  });
  afterAll(async () => {
    await worker?.close();
    await disconnectRedis();
    await dropTestDb();
  });

  it("programează termenele, îngheață cifrele și verifică accesul la raport", async () => {
    const [brand, foreign, creator] = await Promise.all([
      account("BRAND", "brand-report"), account("BRAND", "foreign-report"), account("CREATOR", "creator-report"),
    ]);
    const requirements = [{ id: "cod", type: "DISCOUNT_CODE", text: "Arată codul." }];
    const response = await request(app).post("/api/sponsor/campaigns").set("Authorization", brand.authorization).send({
      title: "Test rapoarte", product: "Cartofi", budget: 120000, cpm: 2500, discountCode: "SAVE",
      targetUrl: "https://example.com/oferta?cod=SAVE",
      requirements, deliverables: [{
        creatorId: creator.id, slots: [{ platform: "TIKTOK", count: 1 }],
        fee: 100000, expectedViews: 60000, deadline: "2030-07-12T16:00:00Z",
      }],
    });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    // Influencerul acceptă invitația; abia atunci primește linkul scurt.
    const accepted = await request(app).post(`/api/influencer/campaigns/${response.body.data.id}/accept`)
      .set("Authorization", creator.authorization);
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
    const campaign = (await request(app).get(`/api/sponsor/campaigns/${response.body.data.id}`)
      .set("Authorization", brand.authorization)).body.data;
    const link = campaign.deliverables[0].trackingLink;
    const creatorDetail = await request(app).get(`/api/influencer/campaigns/${campaign.id}`).set("Authorization", creator.authorization);
    expect(creatorDetail.body.data.deliverables[0].trackingLink.path).toBe(link.path);
    await request(app).head(link.path).expect(302);
    for (let i = 0; i < 2; i++) {
      const click = await request(app).get(`${link.path}?next=https://example.net`).expect(302);
      expect(click.headers.location).toBe("https://example.com/oferta?cod=SAVE");
      expect(click.headers["cache-control"]).toBe("no-store");
    }
    expect((await TrackingLinkModel.findOne({ code: link.code }))?.clicks).toBe(2);

    const now = Date.now();
    const postedAt = new Date(now - 26 * HOUR);
    const submission = await SubmissionModel.create({
      campaignId: campaign.id, creatorId: creator.id, platform: "TIKTOK", status: "APPROVED",
      video: { durationSec: 8, path: "videos/private.mp4", hash: "test" },
      analysis: { source: "MOCK", analyzedAt: new Date(), requirements: [
        { requirementId: "cod", passed: true, second: 2, framePath: "frames/private.png" },
      ] },
    });
    await MetricSnapshotModel.create({
      source: "REAL", submissionId: submission._id, platform: "TIKTOK", views: 999999,
      capturedAt: new Date(postedAt.getTime() + 25 * HOUR), likes: 10,
    });
    await SalesUploadModel.create({
      brandId: brand.id, filePath: "manual.pdf", status: "PROCESSED",
      entries: [{ from: postedAt, to: new Date(postedAt.getTime() + HOUR),
        product: "Cartofi", discountCode: "SAVE", quantity: 3, amount: 7200 }],
    });
    await request(app).post(`/api/influencer/submissions/${submission._id}/posted`)
      .set("Authorization", creator.authorization).send({
        url: "https://www.tiktok.com/@demo/video/123456789", postedAt: postedAt.toISOString(),
      }).expect(200);

    const path = `/api/sponsor/campaigns/${campaign.id}/reports`;
    const body = { requestId: randomUUID() };
    await request(app).post(path).set("Authorization", foreign.authorization).send(body).expect(404);
    const first = await request(app).post(path).set("Authorization", brand.authorization).send(body).expect(202);
    const repeated = await request(app).post(path).set("Authorization", brand.authorization).send(body).expect(202);
    expect(first.body.data.id).toBe(repeated.body.data.id);
    const reportId = first.body.data.id;
    await expect.poll(async () => (await ReportModel.findById(reportId))?.status, { timeout: 5000 }).toBe("READY");
    await expect.poll(async () => (await ReportModel.findOne({
      submissionId: submission._id, milestone: "24H",
    }))?.status, { timeout: 5000 }).toBe("READY");
    const automatic = await ReportModel.find({ submissionId: submission._id, milestone: { $in: ["24H", "7D"] } }).lean();
    expect(automatic).toHaveLength(2);
    const day = automatic.find((report) => report.milestone === "24H")!;
    expect(day.scheduledFor?.getTime()).toBe(postedAt.getTime() + 24 * HOUR);
    expect(day.data.source).toBe("MOCK");
    expect(day.data.metrics.views).toBeLessThan(999999);
    expect(day.data.history.at(-1).capturedAt.getTime()).toBe(postedAt.getTime() + 24 * HOUR);
    expect(automatic.find((report) => report.milestone === "7D")).toMatchObject({
      scheduledFor: new Date(postedAt.getTime() + 168 * HOUR), status: "PENDING",
    });

    const reportPath = `/api/sponsor/reports/${reportId}`;
    const detail = await request(app).get(reportPath).set("Authorization", brand.authorization).expect(200);
    expect(detail.body.data.data).toMatchObject({
      source: "REAL", metrics: { views: 999999, saves: null }, narrative: { source: "template" },
      tracking: { clicks: 2 }, sales: { codeUses: 3, codeRevenue: 7200, source: "MANUAL" },
      brief: { requirements: [{ id: "cod", second: 2, frameUrl: `${reportPath}/frames/cod` }] },
    });
    expect(JSON.stringify(detail.body)).not.toContain("private.");
    await request(app).get(reportPath).set("Authorization", foreign.authorization).expect(404);
    await request(app).get(`${reportPath}/frames/cod`).set("Authorization", foreign.authorization).expect(404);
    await request(app).patch(`/api/sponsor/campaigns/${campaign.id}/cpm`).set("Authorization", brand.authorization).send({ cpm: 700 }).expect(200);
    await request(app).get(link.path).expect(302);
    const after = await request(app).get(reportPath).set("Authorization", brand.authorization).expect(200);
    expect(after.body).toEqual(detail.body);
    expect(await CampaignModel.findById(campaign.id).select("cpm")).toMatchObject({ cpm: 700 });
    expect((await request(app).get(path).set("Authorization", brand.authorization)).body.meta.total).toBe(3);
  }, 15_000);

  it("simulează postarea la 24 de ore și la 7 zile, după scenariul ei", async () => {
    const [brand, creator, other] = await Promise.all([
      account("BRAND", "brand-sim"), account("CREATOR", "creator-sim"), account("CREATOR", "other-sim"),
    ]);
    const created = await request(app).post("/api/sponsor/campaigns").set("Authorization", brand.authorization).send({
      title: "Simulare", product: "Suc", budget: 120000, cpm: 2500, discountCode: "SUC10",
      targetUrl: "https://example.com/suc", requirements: [{ id: "cod", type: "DISCOUNT_CODE", text: "Arată codul." }],
      deliverables: [{ creatorId: creator.id, slots: [{ platform: "INSTAGRAM", count: 1 }],
        fee: 100000, expectedViews: 50000, deadline: "2030-07-12T16:00:00Z" }],
    }).expect(201);
    const campaignId = created.body.data.id;
    await request(app).post(`/api/influencer/campaigns/${campaignId}/accept`).set("Authorization", creator.authorization).expect(200);
    const submission = await SubmissionModel.create({
      campaignId, creatorId: creator.id, platform: "INSTAGRAM", status: "APPROVED",
      video: { durationSec: 8, path: "videos/sim.mp4", hash: "sim" },
      analysis: { source: "MOCK", analyzedAt: new Date(), requirements: [{ requirementId: "cod", passed: true, second: 1 }] },
    });
    await request(app).post(`/api/influencer/submissions/${submission._id}/posted`).set("Authorization", creator.authorization)
      .send({ url: "https://www.instagram.com/reel/abc123/", postedAt: new Date(Date.now() - 60_000).toISOString() }).expect(200);
    const posted = await SubmissionModel.findById(submission._id).lean();
    expect(posted?.simulation?.scenarioKey).toBeTruthy();

    const path = `/api/sponsor/campaigns/${campaignId}/reports`;
    const ids: Record<string, string> = {};
    for (const horizon of ["24H", "7D"] as const) {
      const res = await request(app).post(path).set("Authorization", brand.authorization)
        .send({ requestId: randomUUID(), horizon }).expect(202);
      ids[horizon] = res.body.data.id;
    }
    for (const id of Object.values(ids)) {
      await expect.poll(async () => (await ReportModel.findById(id))?.status, { timeout: 8000 }).toBe("READY");
    }
    const day = (await request(app).get(`/api/sponsor/reports/${ids["24H"]}`).set("Authorization", brand.authorization)).body.data;
    const week = (await request(app).get(`/api/sponsor/reports/${ids["7D"]}`).set("Authorization", brand.authorization)).body.data;
    expect(day.simulatedHours).toBe(24);
    expect(day.data.simulation.scenario.key).toBe(posted?.simulation?.scenarioKey);
    expect(day.data.source).toBe("MOCK");
    expect(day.data.metrics.views).toBeGreaterThan(0);
    expect(week.data.metrics.views).toBeGreaterThan(day.data.metrics.views);
    expect(new Date(week.data.asOf).getTime() - new Date(week.data.postedAt).getTime()).toBe(168 * HOUR);
    expect(week.data.history.at(-1).views).toBe(week.data.metrics.views);
    expect(week.data.tracking.clicks).toBeGreaterThan(0);
    expect(week.data.sales).toMatchObject({ source: "MOCK" });
    expect(week.highlights.scenario).toBe(week.data.simulation.scenario.label);
    expect(week.pdfUrl).toBe(`/api/sponsor/reports/${ids["7D"]}/pdf`);

    // influencerul vede raportul complet al postării sale, cu media prin rutele lui; altcineva nu
    const own = await request(app).get(`/api/influencer/reports/${ids["7D"]}`).set("Authorization", creator.authorization).expect(200);
    expect(own.body.data.data.metrics).toEqual(week.data.metrics);
    expect(own.body.data.pdfUrl).toBeNull();
    expect(own.body.data.data.videoUrl).toBe(`/api/influencer/submissions/${submission._id}/video`);
    await request(app).get(`/api/influencer/reports/${ids["7D"]}`).set("Authorization", other.authorization).expect(404);

    // nota influencerului: clipul contează o dată, cu raportul lui cel mai complet (7 zile), nu media tuturor rapoartelor
    const early = await request(app).post(path).set("Authorization", brand.authorization)
      .send({ requestId: randomUUID(), horizon: "NOW" }).expect(202);
    await expect.poll(async () => (await ReportModel.findById(early.body.data.id))?.status, { timeout: 8000 }).toBe("READY");
    await expect.poll(async () => (await OrganizationModel.findById(creator.id))?.rating, { timeout: 5000 }).toBe(week.score);

    // raportul colaborării: toate clipurile, cu nota colaborării și concluzie
    const collab = await request(app).get(`/api/sponsor/campaigns/${campaignId}/collaborations/${creator.id}`)
      .set("Authorization", brand.authorization).expect(200);
    expect(collab.body.data).toMatchObject({
      videosPlanned: 1, videosPosted: 1, videosReported: 1, score: week.score,
      totals: { views: week.data.metrics.views, targetViews: 50000 },
      videos: [{ platform: "INSTAGRAM", slotNumber: 1, status: "POSTED", report: { id: ids["7D"], hours: 168 } }],
      narrative: { source: "template" },
    });
    expect(collab.body.data.verdict.label).toBeTruthy();
    const mine = await request(app).get(`/api/influencer/campaigns/${campaignId}/collaboration`).set("Authorization", creator.authorization).expect(200);
    expect(mine.body.data.score).toBe(week.score);
    await request(app).get(`/api/influencer/campaigns/${campaignId}/collaboration`).set("Authorization", other.authorization).expect(404);
    await request(app).get(`/api/sponsor/campaigns/${campaignId}/collaborations/${other.id}`).set("Authorization", brand.authorization).expect(404);

    // recomandări: alți influenceri, nu cel din colaborare
    const recs = await request(app).get(`/api/sponsor/campaigns/${campaignId}/collaborations/${creator.id}/recommendations`)
      .set("Authorization", brand.authorization).expect(200);
    expect(recs.body.data.candidates.map((c: { id: string }) => c.id)).not.toContain(creator.id);
  }, 20_000);
});

it("expune un raport public identificat ca exemplu", async () => {
  const sample = await request(app).get("/api/public/sample-report").expect(200);
  expect(sample.body.data).toMatchObject({
    source: "MOCK", metrics: { views: 72000, saves: null }, narrative: { source: "template" },
  });
});
