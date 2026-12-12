import { Types } from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { signSession } from "../../src/core/utils/jwt.js";
import {
  CampaignModel,
  ConnectedAccountModel,
  MembershipModel,
  MetricSnapshotModel,
  OrganizationModel,
  ReportModel,
  SubmissionModel,
  UserModel,
} from "../../src/models/index.js";
import type { OrganizationType } from "../../src/core/db/enums.js";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";

const available = await mongoAvailable();
const app = createApp();
const sponsor = "/api/sponsor";
const influencer = "/api/influencer";
const deadline = "2030-07-12T19:00:00+03:00";

async function account(type: OrganizationType, name: string) {
  const org = await OrganizationModel.create({ type, name });
  const user = await UserModel.create({ email: `${name}@test.ro`, passwordHash: "test", emailVerified: true });
  await MembershipModel.create({ userId: user._id, organizationId: org._id, role: "OWNER" });
  return { id: String(org._id), authorization: `Bearer ${signSession({ sub: String(user._id), org: String(org._id) })}` };
}

describe.runIf(available)("campanii și pagini de influencer", () => {
  let brand: Awaited<ReturnType<typeof account>>;
  let otherBrand: typeof brand;
  let creator: typeof brand;
  let otherCreator: typeof brand;
  let stranger: typeof brand;
  let festival: typeof brand;

  beforeAll(async () => {
    await connectTestDb("campaigns");
    [brand, otherBrand, creator, otherCreator, stranger, festival] = await Promise.all([
      account("BRAND", "brand"),
      account("BRAND", "sponsor"),
      account("CREATOR", "creator"),
      account("CREATOR", "colaborator"),
      account("CREATOR", "strain"),
      account("FESTIVAL", "festival"),
    ]);
  });
  afterAll(() => dropTestDb());

  function campaign(title: string, count = 2) {
    return {
      title, product: "Cartofi", budget: 12000, cpm: 1200, festivalId: festival.id,
      discountCode: " vara20 ", targetUrl: "https://example.com/oferta",
      requirements: [{ text: "Arată codul de reducere", type: "DISCOUNT_CODE" }],
      deliverables: [
        { creatorId: creator.id, slots: [{ platform: "TIKTOK", count }], deadline, fee: 10000, expectedViews: 1000 },
        { creatorId: otherCreator.id, slots: [{ platform: "INSTAGRAM", count: 1 }], deadline, fee: 2000, expectedViews: 250 },
      ],
    };
  }

  it("creează campanii și păstrează accesul pe organizație", async () => {
    const path = `${sponsor}/campaigns`;
    const post = (who: typeof brand, body: object) =>
      request(app).post(path).set("Authorization", who.authorization).send(body);
    expect((await request(app).get(path)).status).toBe(401);
    expect((await post(creator, campaign("Refuzată"))).status).toBe(403);

    const created = await post(brand, { ...campaign("Prima"), brandId: otherBrand.id });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      brandId: brand.id, discountCode: "VARA20", status: "ACTIVE",
      requirements: [{ id: expect.any(String), type: "DISCOUNT_CODE" }],
      deliverables: [
        { deadline: "2030-07-12T16:00:00.000Z", slots: [{ count: 2, notStartedCount: 2, videos: [] }] },
        { creatorId: otherCreator.id },
      ],
    });
    const id = created.body.data.id;
    const cpmPath = `${path}/${id}/cpm`;
    expect((await request(app).get(`${path}/${id}`).set("Authorization", otherBrand.authorization)).status).toBe(404);
    expect((await request(app).patch(cpmPath).set("Authorization", otherBrand.authorization).send({ cpm: 2500 })).status).toBe(404);
    const changed = await request(app).patch(cpmPath).set("Authorization", brand.authorization).send({ cpm: 2500 });
    expect(changed.body.data).toEqual({ id, cpm: 2500 });
    const mine = await request(app).get(`${influencer}/campaigns/${id}`).set("Authorization", creator.authorization);
    expect(mine.status).toBe(200);
    expect(mine.body.data.deliverables.map((item: { creatorId: string }) => item.creatorId)).toEqual([creator.id]);
    expect(mine.body.data).not.toHaveProperty("budget");
    expect((await request(app).get(`${influencer}/campaigns/${id}`).set("Authorization", stranger.authorization)).status).toBe(404);

    const foreign = await post(otherBrand, campaign("Străină"));
    expect(foreign.status).toBe(201);
    const list = await request(app).get(`${path}?limit=1`).set("Authorization", brand.authorization);
    expect(list.body.meta).toMatchObject({ page: 1, total: 1, limit: 1 });
    expect(list.body.data.map((item: { id: string }) => item.id)).toEqual([id]);
    const options = await request(app).get(`${path}/options?type=FESTIVAL`).set("Authorization", brand.authorization);
    expect(options.body.data).toEqual([{ id: festival.id, type: "FESTIVAL", name: "festival", niche: null }]);
  });

  it("validează referințele, banii și locurile pe platformă", async () => {
    const body = campaign("Invalidă");
    const deliverable = body.deliverables[0]!;
    const post = (payload: object) =>
      request(app).post(`${sponsor}/campaigns`).set("Authorization", brand.authorization).send(payload);
    for (const payload of [
      { ...body, targetUrl: "file:///tmp/test" },
      { ...body, discountCode: "ß".repeat(30) },
      { ...body, festivalId: brand.id },
      { ...body, deliverables: [{ ...deliverable, creatorId: new Types.ObjectId().toString() }] },
      { ...body, deliverables: [{ ...deliverable, creatorId: brand.id }] },
      { ...body, deliverables: [deliverable, { ...deliverable, creatorId: creator.id.toUpperCase() }] },
      { ...body, deliverables: [{ ...deliverable, slots: [...deliverable.slots, ...deliverable.slots] }] },
      { ...body, budget: 11000 },
      { ...body, cpm: 1.5 },
    ]) {
      const result = await post(payload);
      expect(result.status).toBe(400);
      expect(result.body.error.code).toBe("VALIDATION_ERROR");
    }
    expect(await CampaignModel.exists({ title: body.title })).toBeNull();
  });

  it("distinge locurile, versiunile private și rapoartele gata", async () => {
    const created = await request(app).post(`${sponsor}/campaigns`).set("Authorization", brand.authorization).send(campaign("Versiuni"));
    expect(created.status).toBe(201);
    const campaignId = created.body.data.id;
    const base = {
      campaignId, creatorId: creator.id, platform: "TIKTOK",
      video: { durationSec: 30, hash: "test", path: "storage/videos/private.mp4" },
    };
    const [legacy, draft, posted] = await SubmissionModel.create([
      { ...base, status: "CHANGES_REQUESTED", version: 1 },
      { ...base, status: "ANALYZED", version: 2 },
      { ...base, slotNumber: 2, status: "POSTED", version: 3 },
    ]);
    await SubmissionModel.collection.updateOne({ _id: legacy!._id }, { $unset: { slotNumber: "" } });
    await ReportModel.create({
      type: "CAMPAIGN", brandId: brand.id, campaignId, submissionId: posted!._id,
      status: "READY", score: 8, data: { source: "MOCK" },
    });

    const sponsorView = await request(app).get(`${sponsor}/campaigns/${campaignId}`).set("Authorization", brand.authorization);
    expect(sponsorView.body.data.deliverables[0].slots[0]).toMatchObject({
      notStartedCount: 0,
      videos: [
        { id: String(legacy!._id), slotNumber: 1, state: "CHANGES_REQUESTED" },
        { id: String(posted!._id), slotNumber: 2, state: "REPORT_READY" },
      ],
    });
    expect(JSON.stringify(sponsorView.body)).not.toContain("storage/videos");
    const creatorView = await request(app).get(`${influencer}/campaigns/${campaignId}`).set("Authorization", creator.authorization);
    expect(creatorView.body.data.deliverables[0].slots[0].videos[0]).toMatchObject({
      id: String(draft!._id), slotNumber: 1, state: "ANALYZED",
    });
    const dashboard = await request(app).get(`${sponsor}/dashboard`).set("Authorization", brand.authorization);
    expect(dashboard.body.data).toMatchObject({
      influencerCount: 2, postedVideos: 1, recentReports: [{ campaignId, score: 8, source: "MOCK" }],
    });
    const empty = await request(app).get(`${sponsor}/dashboard`).set("Authorization", otherBrand.authorization);
    expect(empty.body.data).toMatchObject({ postedVideos: 0, recentReports: [] });
  });

  it("calculează câștigurile o singură dată și folosește ultimul snapshot al fiecărui clip", async () => {
    const own = await account("CREATOR", "statistici");
    const input = campaign("Statistici");
    const created = await request(app).post(`${sponsor}/campaigns`).set("Authorization", brand.authorization).send({
      ...input, deliverables: [{ ...input.deliverables[0], creatorId: own.id }],
    });
    expect(created.status).toBe(201);
    const campaignId = created.body.data.id;
    const posted = {
      campaignId, creatorId: own.id, platform: "TIKTOK", status: "POSTED",
      video: { durationSec: 30, hash: "test", path: "test" },
    };
    const first = await SubmissionModel.create({ ...posted, version: 1 });
    const dashboard = () => request(app).get(`${influencer}/dashboard`).set("Authorization", own.authorization);
    expect((await dashboard()).body.data).toMatchObject({
      earned: 0, averageScore: null, bestVideo: null, deadlines: [{ campaignId, remainingSlots: 1 }],
      viewProgress: { views: null, ratio: null, postedVideos: 1, measuredVideos: 0 },
    });

    const second = await SubmissionModel.create({ ...posted, version: 2, slotNumber: 2 });
    await MetricSnapshotModel.create([
      { submissionId: first._id, platform: "TIKTOK", views: 100, source: "MOCK", capturedAt: new Date("2026-01-01") },
      { submissionId: first._id, platform: "TIKTOK", views: 300, source: "MOCK", capturedAt: new Date("2026-01-02") },
      { submissionId: second._id, platform: "TIKTOK", views: 500, source: "MOCK", capturedAt: new Date("2026-01-02") },
    ]);
    await ReportModel.create([
      { type: "CAMPAIGN", campaignId, submissionId: first._id, status: "READY", score: 6, data: { source: "MOCK" } },
      { type: "CAMPAIGN", campaignId, submissionId: second._id, status: "READY", score: 8, data: { source: "MOCK" } },
      { type: "CAMPAIGN", campaignId, submissionId: second._id, status: "FAILED", score: 10 },
    ]);
    const result = await dashboard();
    expect(result.status).toBe(200);
    expect(result.body.data).toMatchObject({
      earned: 10000, averageScore: 7, scoreSources: ["MOCK"], deadlines: [],
      viewProgress: { views: 800, expectedViews: 1000, ratio: 0.8, measuredVideos: 2, sources: ["MOCK"] },
      bestVideo: { submissionId: String(second._id), views: 500, source: "MOCK" },
    });
  });

  it("editează profilul propriu și exclude datele de conectare", async () => {
    await ConnectedAccountModel.create({
      organizationId: creator.id, platform: "TIKTOK", externalId: "id-privat",
      handle: "@creator", followers: 42, accessTokenEnc: "test-intern",
    });
    const authorization = creator.authorization;
    const path = `${influencer}/account`;
    const update = await request(app).patch(path).set("Authorization", authorization)
      .send({ name: "Creator actualizat", niche: "food", id: otherCreator.id, rating: 10 });
    expect(update.status).toBe(200);
    expect(update.body.data).toMatchObject({
      id: creator.id, name: "Creator actualizat", niche: "food", rating: null,
      connectedAccounts: [{ platform: "TIKTOK", handle: "@creator", followers: 42, source: "MOCK" }],
    });
    const profile = await request(app).get(path).set("Authorization", authorization);
    expect(profile.body).toEqual(update.body);
    expect(JSON.stringify(profile.body)).not.toMatch(/id-privat|test-intern/);
    const cleared = await request(app).patch(path).set("Authorization", authorization).send({ niche: null });
    expect(cleared.body.data.niche).toBeNull();
  });
});
