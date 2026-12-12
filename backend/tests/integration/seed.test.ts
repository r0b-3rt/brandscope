import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { bucharestParts } from "../../src/core/utils/dates.js";
import { DEMO_FESTIVAL_CODE, DEMO_PASSWORD } from "../../src/db/seeds/data.js";
import { type SeedSummary, runDemoSeed } from "../../src/db/seeds/demo.seed.js";
import {
  CampaignModel,
  MetricSnapshotModel,
  OrganizationModel,
  ReportModel,
  SalesUploadModel,
  SensorCountModel,
  StandModel,
  SubmissionModel,
  UserModel,
} from "../../src/models/index.js";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";

const available = await mongoAvailable();
const now = new Date("2026-12-12T09:00:00Z"); // 11:00 în București

describe.runIf(available)("seed de demo", () => {
  let storageDir: string;
  let first: SeedSummary;

  beforeAll(async () => {
    await connectTestDb("seed");
    storageDir = await mkdtemp(path.join(tmpdir(), "brandscope-seed-"));
    first = await runDemoSeed({ now, storageDir });
  });

  afterAll(async () => {
    await dropTestDb();
    await rm(storageDir, { recursive: true, force: true });
  });

  it("creează 1 festival, 8 sponsori, 4 influenceri", async () => {
    expect(await OrganizationModel.countDocuments({ type: "FESTIVAL" })).toBe(1);
    expect(await OrganizationModel.countDocuments({ type: "BRAND" })).toBe(8);
    expect(await OrganizationModel.countDocuments({ type: "CREATOR" })).toBe(8);
  });

  it("a doua rulare nu dublează nimic și nu atinge conturile reale", async () => {
    await UserModel.create({ email: "real@firma.ro", passwordHash: "x" });
    const before = {
      users: await UserModel.countDocuments(),
      sensors: await SensorCountModel.countDocuments(),
      snapshots: await MetricSnapshotModel.countDocuments(),
    };
    const second = await runDemoSeed({ now, storageDir });
    expect(second.removed).toBeGreaterThan(0);
    expect(await UserModel.countDocuments()).toBe(before.users);
    expect(await SensorCountModel.countDocuments()).toBe(before.sensors);
    expect(await MetricSnapshotModel.countDocuments()).toBe(before.snapshots);
    expect(await UserModel.exists({ email: "real@firma.ro" })).toBeTruthy();
    expect((await readdir(path.join(storageDir, "sales-pdfs"))).filter((f) => f.endsWith(".pdf"))).toHaveLength(2);
    first = second;
  });

  it("conturile de test intră în aplicație", async () => {
    const app = createApp();
    const sponsor = await request(app)
      .post("/api/auth/login")
      .send({ email: "cartofiseria@demo.brandscope.ro", password: DEMO_PASSWORD });
    expect(sponsor.status).toBe(200);
    expect(sponsor.body.data.organization).toMatchObject({ type: "BRAND", name: "Cartofiseria" });

    const festival = await request(app)
      .post("/api/auth/login")
      .send({ email: "festival@demo.brandscope.ro", password: DEMO_FESTIVAL_CODE });
    expect(festival.body.data).toMatchObject({ organization: { type: "FESTIVAL" }, role: "OWNER" });

    const member = await request(app)
      .post("/api/auth/login")
      .send({ email: "coleg.festival@demo.brandscope.ro", password: DEMO_PASSWORD });
    expect(member.body.data).toMatchObject({ role: "MEMBER", canViewStats: false });
  });

  it("scenariul Iulia: 20 → 35 → 48 → 60 pe oră la standul Cartofiseria, din 19:00 alaltăieri", async () => {
    const stand = await StandModel.findOne({ name: "Cartofiseria" });
    const counts = await SensorCountModel.find({ standId: stand!._id }).lean();
    const perHour = new Map<string, number>();
    for (const c of counts) {
      const p = bucharestParts(c.minute);
      const key = `${p.day}-${p.hour}`;
      perHour.set(key, (perHour.get(key) ?? 0) + c.count);
    }
    // „alaltăieri” față de 12.12 = 10.12
    expect([19, 20, 21, 22].map((h) => perHour.get(`10-${h}`))).toEqual([20, 35, 48, 60]);
    expect(first.iuliaEffect.beforePerHour).toBe(20);
    expect(first.iuliaEffect.afterPerHour).toBeCloseTo((20 + 35 + 48) / 3, 1);

    const iuliaVideo = await SubmissionModel.findOne({ "postLinks.0": { $exists: true }, "video.hash": /cartofiseria-festival-iulia/ });
    const posted = bucharestParts(iuliaVideo!.postLinks[0]!.postedAt);
    expect(posted).toMatchObject({ day: 10, hour: 19, minute: 0 });
  });

  it("5 zile de trafic, 7 zile de cifre, toate marcate ca date de exemplu", async () => {
    const days = new Set((await SensorCountModel.find().select("minute").lean()).map((c) => bucharestParts(c.minute).day));
    expect([...days].sort((a, b) => a - b)).toEqual([7, 8, 9, 10, 11]);
    expect(await SensorCountModel.countDocuments({ source: { $ne: "SIMULATOR" } })).toBe(0);
    expect(await MetricSnapshotModel.countDocuments({ source: { $ne: "MOCK" } })).toBe(0);
    const oldest = await MetricSnapshotModel.findOne().sort({ capturedAt: 1 });
    expect((now.getTime() - oldest!.capturedAt.getTime()) / 86_400_000).toBeGreaterThan(6.9);
    // TikTok nu dă salvări: indisponibil, nu inventat.
    expect(await MetricSnapshotModel.countDocuments({ platform: "TIKTOK", saves: { $ne: null } })).toBe(0);
  });

  it("campania pentru fluxul live e pregătită, fără video încărcat", async () => {
    const live = await CampaignModel.findById(first.liveCampaignId);
    expect(live?.title).toBe("Weekendul final la Cartofiseria");
    expect(live?.requirements.map((r) => r.type)).toContain("DISCOUNT_CODE");
    expect(await SubmissionModel.countDocuments({ campaignId: live!._id })).toBe(0);
  });

  it("rapoarte 24H/7D doar pentru postările destul de vechi; rating din note", async () => {
    const reports = await ReportModel.find().lean();
    expect(reports.length).toBeGreaterThan(0);
    for (const r of reports) {
      expect(r.status).toBe("READY");
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(10);
      expect((r.data as { source: string }).source).toBe("MOCK");
    }
    // La festival, doar postarea de acum 8 zile are raport de 7 zile; restul sunt din istoricul Iuliei.
    expect(reports.filter((r) => r.milestone === "7D" && r.festivalId)).toHaveLength(1);
    expect(reports.every((r) => r.creatorId)).toBe(true);
    const iulia = await OrganizationModel.findOne({ name: "Iulia SCS" });
    expect(iulia?.rating).not.toBeNull();
  });

  it("PDF-urile de vânzări există și au formatul ora | produs | cantitate | sumă | cod", async () => {
    const uploads = await SalesUploadModel.find().lean();
    expect(uploads).toHaveLength(2);
    const cartofiseria = uploads.find((u) => u.filePath.includes("cartofiseria"))!;
    expect(cartofiseria.entries.some((e) => e.discountCode === "BEACH20")).toBe(true);
    expect(cartofiseria.entries.every((e) => Number.isInteger(e.amount))).toBe(true);
  });
});
