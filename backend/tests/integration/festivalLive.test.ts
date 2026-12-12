import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { signSession } from "../../src/core/utils/jwt.js";
import {
  MembershipModel, OrganizationModel, SensorCountModel, StandModel, SubmissionModel, UserModel,
} from "../../src/models/index.js";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";

const app = createApp();
const available = await mongoAvailable();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

async function account(type: "BRAND" | "CREATOR" | "FESTIVAL" | "ADMIN", name: string, role: "OWNER" | "MEMBER" = "OWNER") {
  const org = await OrganizationModel.create({
    type, name, ...(type === "FESTIVAL" ? { startsAt: new Date(Date.now() - 24 * HOUR), endsAt: new Date(Date.now() + 24 * HOUR) } : {}),
  });
  const user = await UserModel.create({ email: `${name.toLowerCase().replace(/\W+/g, "")}@test.ro`, passwordHash: "x", emailVerified: true });
  await MembershipModel.create({ userId: user._id, organizationId: org._id, role, canViewStats: role === "OWNER" });
  return { id: String(org._id), auth: `Bearer ${signSession({ sub: String(user._id), org: String(org._id) })}` };
}

describe.runIf(available)("live-ul festivalului, comun pentru festival, branduri și ambasadori", () => {
  let festival: Awaited<ReturnType<typeof account>>;
  let brand: Awaited<ReturnType<typeof account>>;
  let otherBrand: Awaited<ReturnType<typeof account>>;
  let stranger: Awaited<ReturnType<typeof account>>;
  let creator: Awaited<ReturnType<typeof account>>;
  let admin: Awaited<ReturnType<typeof account>>;
  let standId: string;
  let otherStandId: string;
  const postedAt = new Date(Math.floor((Date.now() - 2 * HOUR) / MINUTE) * MINUTE);

  beforeAll(async () => {
    await connectTestDb("festival-live");
    [festival, brand, otherBrand, stranger, creator, admin] = await Promise.all([
      account("FESTIVAL", "Beach Live"), account("BRAND", "Cartofi Live"), account("BRAND", "Suc Live"),
      account("BRAND", "Strain Live"), account("CREATOR", "Iulia Live"), account("ADMIN", "BrandScope Live"),
    ]);
  });
  afterAll(dropTestDb);

  it("adminul festivalului creează standurile și primește cheia pentru ESP32", async () => {
    const brands = await request(app).get("/api/festival/brands?q=live").set("Authorization", festival.auth).expect(200);
    expect(brands.body.data.map((b: { name: string }) => b.name)).toEqual(expect.arrayContaining(["Cartofi Live", "Suc Live"]));

    const created = await request(app).post("/api/festival/stands").set("Authorization", festival.auth)
      .send({ brandId: brand.id, name: "Cartofiseria", x: 0.2, y: 0.3, fee: 150000 });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    standId = created.body.data.id;
    const key = created.body.data.sensor.key;
    expect(created.body.data).toMatchObject({ brandName: "Cartofi Live", fee: 150000, sensor: { endpoint: `/api/sensors/${standId}/counts`, header: "X-Sensor-Key" } });
    expect(JSON.stringify(await StandModel.findById(standId).select("+sensorKeyHash").lean())).not.toContain(key);

    // ESP32 trimite cu cheia primită
    const sent = await request(app).post(`/api/sensors/${standId}/counts`).set("X-Sensor-Key", key)
      .send({ counts: [{ minute: new Date(Date.now() - 3 * MINUTE).toISOString(), count: 4 }] });
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    // cheie nouă: cea veche nu mai merge
    const rotated = await request(app).post(`/api/festival/stands/${standId}/sensor-key`).set("Authorization", festival.auth).expect(200);
    await request(app).post(`/api/sensors/${standId}/counts`).set("X-Sensor-Key", key)
      .send({ counts: [{ minute: new Date().toISOString(), count: 1 }] }).expect(401);
    await request(app).post(`/api/sensors/${standId}/counts`).set("X-Sensor-Key", rotated.body.data.sensor.key)
      .send({ counts: [{ minute: new Date(Date.now() - 2 * MINUTE).toISOString(), count: 4 }] }).expect(200);

    await request(app).post("/api/festival/stands").set("Authorization", festival.auth)
      .send({ brandId: brand.id, name: "Cartofiseria", x: 0.5, y: 0.5 }).expect(409);
    otherStandId = (await request(app).post("/api/festival/stands").set("Authorization", festival.auth)
      .send({ brandId: otherBrand.id, name: "Suc", x: 0.7, y: 0.6, fee: 100000 }).expect(201)).body.data.id;
    const patched = await request(app).patch(`/api/festival/stands/${otherStandId}`).set("Authorization", festival.auth)
      .send({ calibration: 1.5 }).expect(200);
    expect(patched.body.data.calibration).toBe(1.5);

    // un coleg fără drept de admin nu creează standuri
    const member = await UserModel.create({ email: "coleg-live@test.ro", passwordHash: "x", emailVerified: true });
    await MembershipModel.create({ userId: member._id, organizationId: festival.id, role: "MEMBER", canViewStats: true });
    const memberAuth = `Bearer ${signSession({ sub: String(member._id), org: festival.id })}`;
    await request(app).post("/api/festival/stands").set("Authorization", memberAuth)
      .send({ brandId: brand.id, name: "Alt", x: 0.1, y: 0.1 }).expect(403);
  });

  it("ambasadorul postează; toți participanții văd același live, cu efectul postării asupra traficului", async () => {
    // campania brandului la festival, acceptată de influencer
    const campaign = await request(app).post("/api/sponsor/campaigns").set("Authorization", brand.auth).send({
      title: "Cartofi la Beach", product: "Cartofi", budget: 200000, cpm: 2500, discountCode: "BEACH10",
      targetUrl: "https://example.com", festivalId: festival.id, requirements: [{ id: "cod", type: "DISCOUNT_CODE", text: "Arată codul." }],
      deliverables: [{ creatorId: creator.id, slots: [{ platform: "TIKTOK", count: 1 }], fee: 80000, expectedViews: 20000, deadline: "2030-01-01T00:00:00Z" }],
    });
    expect(campaign.status, JSON.stringify(campaign.body)).toBe(201);
    const campaignId = campaign.body.data.id;
    await request(app).post(`/api/influencer/campaigns/${campaignId}/accept`).set("Authorization", creator.auth).expect(200);

    // trafic: 3/minut în ora dinainte (180/oră), 7/minut după (420/oră)
    const docs = [];
    for (let m = -60; m < 120; m++) {
      docs.push({ standId, minute: new Date(postedAt.getTime() + m * MINUTE), count: m < 0 ? 3 : 7, source: "SIMULATOR" as const });
      docs.push({ standId: otherStandId, minute: new Date(postedAt.getTime() + m * MINUTE), count: 2, source: "SIMULATOR" as const });
    }
    await SensorCountModel.deleteMany({});
    await SensorCountModel.insertMany(docs);

    const submission = await SubmissionModel.create({
      campaignId, creatorId: creator.id, platform: "TIKTOK", status: "APPROVED",
      video: { durationSec: 8, path: "videos/live.mp4", hash: "live" },
    });
    await request(app).post(`/api/influencer/submissions/${submission._id}/posted`).set("Authorization", creator.auth)
      .send({ url: "https://www.tiktok.com/@iulia/video/7301234567890123456", postedAt: postedAt.toISOString() }).expect(200);

    // cine vede festivalul
    for (const [who, role] of [[festival, "ORGANIZER"], [brand, "SPONSOR"], [otherBrand, "SPONSOR"], [creator, "AMBASSADOR"], [admin, "ADMIN"]] as const) {
      const list = await request(app).get("/api/live/festivals").set("Authorization", who.auth).expect(200);
      expect(list.body.data).toEqual([expect.objectContaining({ id: festival.id, status: "LIVE", role })]);
    }
    expect((await request(app).get("/api/live/festivals").set("Authorization", stranger.auth)).body.data).toEqual([]);
    await request(app).get(`/api/live/festivals/${festival.id}`).set("Authorization", stranger.auth).expect(404);

    // același live pentru toți
    const views = await Promise.all([festival, brand, creator].map((who) =>
      request(app).get(`/api/live/festivals/${festival.id}`).set("Authorization", who.auth).expect(200)));
    const live = views[1]!.body.data;
    expect(live.festival).toMatchObject({ name: "Beach Live", status: "LIVE" });
    expect(live.heatmap.stands).toHaveLength(2);
    expect(live.heatmap.stands.find((s: { standId: string }) => s.standId === standId).mine).toBe(true);
    expect(views[0]!.body.data.heatmap.stands.every((s: { mine: boolean }) => !s.mine)).toBe(true);
    expect(views[2]!.body.data.posts).toEqual(live.posts);
    expect(live.ranking[0]).toMatchObject({ standId, name: "Cartofiseria" });

    // efectul postării: 180/oră înainte → 420/oră după, la stand
    const post = live.posts[0];
    expect(post).toMatchObject({ creator: { name: "Iulia Live" }, brand: { name: "Cartofi Live" }, stands: [{ id: standId }] });
    expect(post.impact.atStand).toMatchObject({ beforePerHour: 180, afterPerHour: 420, afterMinutes: 120, final: false, source: "SIMULATOR" });
    expect(post.impact.atStand.change).toBeCloseTo(1.3333, 3);
    // pe tot festivalul: standul vecin (2/minut × 1,5) se adaugă
    expect(post.impact.atFestival).toMatchObject({ beforePerHour: 360, afterPerHour: 600 });

    const traffic = await request(app).get(`/api/live/festivals/${festival.id}/traffic`)
      .query({ from: new Date(postedAt.getTime() - HOUR).toISOString(), to: new Date().toISOString(), bucket: 15 })
      .set("Authorization", creator.auth).expect(200);
    expect(traffic.body.data.posts).toEqual([expect.objectContaining({ creatorName: "Iulia Live", standIds: [standId] })]);
    expect(traffic.body.data.stands).toHaveLength(2);
  });

  it("brandul vede standul, banii și ambasadorii; ambasadorul vede postările lui și clasamentul", async () => {
    const mine = await request(app).get(`/api/sponsor/festivals/${festival.id}`).set("Authorization", brand.auth).expect(200);
    const b = mine.body.data;
    expect(b.stands).toEqual([expect.objectContaining({ id: standId, name: "Cartofiseria", fee: 150000, rank: 1, of: 2 })]);
    expect(b.stands[0].visitors).toBeGreaterThan(0);
    expect(b.money).toMatchObject({ standFees: 150000, influencerFees: 80000, spent: 230000, revenue: null, roi: null });
    expect(b.ambassadors).toEqual([expect.objectContaining({ name: "Iulia Live", fee: 80000, posts: 1 })]);
    expect(b.ambassadors[0].averageStandChange).toBeCloseTo(1.3333, 3);
    expect((await request(app).get("/api/sponsor/festivals").set("Authorization", brand.auth)).body.data)
      .toEqual([expect.objectContaining({ id: festival.id, role: "SPONSOR" })]);
    await request(app).get(`/api/sponsor/festivals/${festival.id}`).set("Authorization", stranger.auth).expect(404);
    // brandul vecin vede doar standul lui, nu banii celuilalt
    const other = (await request(app).get(`/api/sponsor/festivals/${festival.id}`).set("Authorization", otherBrand.auth).expect(200)).body.data;
    expect(other.stands.map((s: { id: string }) => s.id)).toEqual([otherStandId]);
    expect(other.money.influencerFees).toBe(0);

    const amb = (await request(app).get(`/api/influencer/festivals/${festival.id}`).set("Authorization", creator.auth).expect(200)).body.data;
    expect(amb).toMatchObject({ earnings: 80000, totals: { posts: 1 }, ranking: { position: 1, of: 1 } });
    expect(amb.best.impact.change).toBeCloseTo(1.3333, 3);
    expect(amb.campaigns).toEqual([expect.objectContaining({ title: "Cartofi la Beach", fee: 80000 })]);
  });
});
