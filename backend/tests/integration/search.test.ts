import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";

const storageDir = await mkdtemp(path.join(tmpdir(), "brandscope-search-"));
process.env.STORAGE_DIR = storageDir;
const { createApp } = await import("../../src/app.js");
const { signSession } = await import("../../src/core/utils/jwt.js");
const { runDemoSeed } = await import("../../src/db/seeds/demo.seed.js");
const { CampaignModel, MembershipModel, OrganizationModel, UserModel } = await import("../../src/models/index.js");

const available = await mongoAvailable();
const app = createApp();

async function bearer(email: string) {
  const user = await UserModel.findOne({ email });
  const membership = await MembershipModel.findOne({ userId: user!._id });
  return `Bearer ${signSession({ sub: String(user!._id), org: String(membership!.organizationId) })}`;
}
const names = (rows: { name: string }[]) => rows.map((r) => r.name);

describe.runIf(available)("căutare, recomandări, recolaborare", () => {
  let cartofiseria: string, racoare: string, iulia: string;
  let iuliaId: string;

  beforeAll(async () => {
    await connectTestDb("search");
    await runDemoSeed({ now: new Date(), storageDir });
    cartofiseria = await bearer("cartofiseria@demo.brandscope.ro");
    racoare = await bearer("racoare@demo.brandscope.ro");
    iulia = await bearer("iulia@demo.brandscope.ro");
    iuliaId = String((await OrganizationModel.findOne({ name: "Iulia SCS" }))!._id);
  });
  afterAll(async () => {
    await dropTestDb();
    await rm(storageDir, { recursive: true, force: true });
  });

  it("filtrează după nișă, urmăritori, platformă, notă și nume", async () => {
    const get = (query: Record<string, string | number>) =>
      request(app).get("/api/sponsor/search/influencers").query(query).set("Authorization", cartofiseria);

    const all = await get({});
    expect(all.status).toBe(200);
    expect(all.body.meta.total).toBe(8);
    // Cei cu notă primii, descrescător; cei fără notă la final.
    const ratings = all.body.data.map((r: { rating: number | null }) => r.rating);
    const rated = ratings.filter((r: number | null) => r !== null);
    expect(rated).toEqual([...rated].sort((a: number, b: number) => b - a));
    expect(ratings.slice(rated.length).every((r: number | null) => r === null)).toBe(true);

    expect(names((await get({ niche: "FOOD" })).body.data).sort()).toEqual(["Ioana Gustări", "Iulia SCS"]);
    expect(names((await get({ minFollowers: 150_000 })).body.data).sort()).toEqual(["Bianca Glow", "Iulia SCS"]);
    const youtube = await get({ platform: "YOUTUBE" });
    expect(names(youtube.body.data)).toEqual(["Vlad Gadget"]);
    expect(youtube.body.data[0].reach).toBe(58_000);
    expect(names((await get({ platform: "INSTAGRAM", minFollowers: 70_000 })).body.data).sort()).toEqual(["Bianca Glow", "Radu Fit"]);
    expect((await get({ minRating: 0 })).body.data.every((r: { rating: number | null }) => r.rating !== null)).toBe(true);
    expect(names((await get({ q: "bian" })).body.data)).toEqual(["Bianca Glow"]);
    expect(names((await get({ q: "(.*" })).body.data)).toEqual([]);

    const page = await get({ limit: 3, page: 3 });
    expect(page.body.data).toHaveLength(2);
    expect(page.body.meta).toMatchObject({ page: 3, limit: 3, total: 8, pages: 3 });
  });

  it("arată colaborările doar cu brandul care caută", async () => {
    const own = await request(app).get("/api/sponsor/search/influencers").query({ q: "Iulia" }).set("Authorization", cartofiseria);
    expect(own.body.data[0].collaboration).toMatchObject({ campaigns: expect.any(Number), postedVideos: expect.any(Number) });
    expect(own.body.data[0].collaboration.campaigns).toBeGreaterThanOrEqual(2);
    expect(own.body.data[0].collaboration.averageScore).toEqual(expect.any(Number));
    const bianca = await request(app).get("/api/sponsor/search/influencers").query({ q: "Bianca" }).set("Authorization", cartofiseria);
    expect(bianca.body.data[0].collaboration).toBeNull();
  });

  it("refuză cereri greșite și conturi care nu sunt de sponsor", async () => {
    expect((await request(app).get("/api/sponsor/search/influencers")).status).toBe(401);
    expect((await request(app).get("/api/sponsor/search/influencers").set("Authorization", iulia)).status).toBe(403);
    for (const query of [{ minRating: 11 }, { platform: "MYSPACE" }, { minFollowers: -1 }, { sort: "x" }]) {
      expect((await request(app).get("/api/sponsor/search/influencers").query(query).set("Authorization", cartofiseria)).status).toBe(400);
    }
  });

  it("recomandă candidați aleși de cod, fără cei deja alocați, cu motivul fiecăruia", async () => {
    const campaign = await CampaignModel.findOne({ title: /Cartofiseria/, "deliverables.creatorId": iuliaId });
    const res = await request(app).get(`/api/sponsor/campaigns/${campaign!._id}/recommendations`).set("Authorization", cartofiseria);
    expect(res.status).toBe(200);
    expect(res.body.data.source).toBe("template");
    const candidates = res.body.data.candidates as { id: string; name: string; matchScore: number; why: string; reasons: string[] }[];
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.length).toBeLessThanOrEqual(5);
    const assigned = new Set(campaign!.deliverables.map((d) => String(d.creatorId)));
    expect(candidates.some((c) => assigned.has(c.id))).toBe(false);
    expect(candidates.map((c) => c.matchScore)).toEqual([...candidates.map((c) => c.matchScore)].sort((a, b) => b - a));
    // Ioana are aceeași nișă (food) ca brandul și cont pe TikTok.
    const ioana = candidates.find((c) => c.name === "Ioana Gustări");
    expect(ioana?.reasons.join(" ")).toContain("la fel ca brandul");
    for (const c of candidates) {
      expect(c.why).toBe(c.reasons.join(" "));
      expect(c.matchScore).toBeGreaterThan(0);
      expect(c.matchScore).toBeLessThanOrEqual(100);
    }

    expect((await request(app).get(`/api/sponsor/campaigns/${campaign!._id}/recommendations`).set("Authorization", racoare)).status).toBe(404);
    expect((await request(app).get("/api/sponsor/campaigns/nu-e-id/recommendations").set("Authorization", cartofiseria)).status).toBe(400);
  });

  it("invitația de recolaborare pornește de la colaborarea anterioară, într-o campanie nouă", async () => {
    const created = await request(app).post("/api/sponsor/campaigns").set("Authorization", cartofiseria).send({
      title: "Toamna la Cartofiseria", product: "Cartofi copți", budget: 150000, cpm: 2500, discountCode: "TOAMNA",
      targetUrl: "https://example.com/toamna", requirements: [{ id: "cod", type: "DISCOUNT_CODE", text: "Arată codul TOAMNA." }],
      deliverables: [{ creatorId: iuliaId, slots: [{ platform: "TIKTOK", count: 1 }], fee: 100000, expectedViews: 80000, deadline: "2030-10-01T16:00:00Z" }],
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const invite = await request(app).post("/api/sponsor/ai/draft-invite").set("Authorization", cartofiseria)
      .send({ campaignId: created.body.data.id, creatorId: iuliaId });
    expect(invite.status).toBe(200);
    expect(invite.body.data.source).toBe("template");
    expect(invite.body.data.text).toContain("Iulia SCS");
    expect(invite.body.data.text).toContain("„Toamna la Cartofiseria”");
    expect(invite.body.data.text).toMatch(/raportul de exemplu a avut nota \d+(,\d)?\/10/);
    expect(invite.body.data.text).toContain("campanie nouă");

    // Influencer nealocat: ciorna nu se face (mesajul nu ar putea fi trimis).
    const bianca = String((await OrganizationModel.findOne({ name: "Bianca Glow" }))!._id);
    expect((await request(app).post("/api/sponsor/ai/draft-invite").set("Authorization", cartofiseria)
      .send({ campaignId: created.body.data.id, creatorId: bianca })).status).toBe(404);
  });
});
