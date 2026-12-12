import { type Document, Types } from "mongoose";
import { describe, expect, it } from "vitest";
import {
  CampaignModel,
  OrganizationModel,
  ReportModel,
  SensorCountModel,
  StandModel,
  SubmissionModel,
  UserModel,
  allModels,
} from "../../src/models/index.js";

const id = () => new Types.ObjectId();

function errorsOf(doc: unknown) {
  const errors = (doc as Document).validateSync()?.errors ?? {};
  return Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, v.message]));
}

const validCampaign = () => ({
  brandId: id(),
  title: "Vara cu Cartofiseria",
  product: "Cartofi prăjiți",
  budget: 500_000,
  cpm: 2_500,
  requirements: [
    { id: "r1", text: "Spune numele brandului", type: "SPOKEN" },
    { id: "r2", text: "Arată codul VARA10", type: "DISCOUNT_CODE" },
  ],
  deliverables: [
    {
      creatorId: id(),
      slots: [{ platform: "TIKTOK", count: 1 }],
      deadline: new Date(),
      fee: 150_000,
      expectedViews: 50_000,
    },
  ],
});

describe("nume colecții", () => {
  it("sunt exact cele din specificație", () => {
    expect(allModels.map((m) => m.collection.collectionName).sort()).toEqual(
      [
        "campaigns",
        "connectedAccounts",
        "contactMessages",
        "emailTokens",
        "messages",
        "metricSnapshots",
        "memberships",
        "organizations",
        "performanceScenarios",
        "rateLimits",
        "reports",
        "revokedSessions",
        "salesUploads",
        "sensorCounts",
        "stands",
        "submissions",
        "trackingLinks",
        "users",
      ].sort(),
    );
  });
});

describe("validări", () => {
  it("user: email normalizat, valori implicite pentru sesiuni", () => {
    const u = new UserModel({ email: "  Ana@Exemplu.RO ", passwordHash: "x" });
    expect(errorsOf(u)).toEqual({});
    expect(u.email).toBe("ana@exemplu.ro");
    expect(u.sessionVersion).toBe(0);
    expect(u.emailVerified).toBe(false);
  });

  it("user: toJSON nu scoate passwordHash și dă id în loc de _id", () => {
    const json = new UserModel({ email: "a@b.ro", passwordHash: "secret" }).toJSON() as Record<string, unknown>;
    expect(json.passwordHash).toBeUndefined();
    expect(json._id).toBeUndefined();
    expect(typeof json.id).toBe("string");
  });

  it("organizație: tip obligatoriu, endsAt după startsAt", () => {
    expect(errorsOf(new OrganizationModel({ name: "X" }))).toHaveProperty("type");
    const bad = new OrganizationModel({
      type: "FESTIVAL",
      name: "Beach, Please!",
      startsAt: new Date("2026-07-10"),
      endsAt: new Date("2026-07-01"),
    });
    expect(errorsOf(bad)).toHaveProperty("endsAt");
  });

  it("campanie validă trece; banii trebuie să fie întregi", () => {
    expect(errorsOf(new CampaignModel(validCampaign()))).toEqual({});
    expect(errorsOf(new CampaignModel({ ...validCampaign(), budget: 10.5 }))).toHaveProperty("budget");
    expect(errorsOf(new CampaignModel({ ...validCampaign(), cpm: -1 }))).toHaveProperty("cpm");
  });

  it("campanie: cerințe cu id dublat, livrabil fără locuri, influencer dublat", () => {
    const c = validCampaign();
    expect(errorsOf(new CampaignModel({ ...c, requirements: [c.requirements[0], c.requirements[0]] }))).toHaveProperty(
      "requirements",
    );
    const noSlots = { ...c, deliverables: [{ ...c.deliverables[0]!, slots: [] }] };
    expect(Object.keys(errorsOf(new CampaignModel(noSlots))).join()).toContain("slots");
    const dup = { ...c, deliverables: [c.deliverables[0]!, c.deliverables[0]!] };
    expect(errorsOf(new CampaignModel(dup))).toHaveProperty("deliverables");
  });

  it("submission: secundele din analiză nu pot depăși durata", () => {
    const base = {
      campaignId: id(),
      creatorId: id(),
      platform: "TIKTOK",
      video: { path: "storage/videos/a.mp4", hash: "abc", durationSec: 30 },
    };
    const analysis = (second: number) => ({
      requirements: [{ requirementId: "r1", passed: true, second, evidence: "spune Cartofiseria" }],
      highlights: [],
      summary: "ok",
      source: "AI",
      analyzedAt: new Date(),
    });
    expect(errorsOf(new SubmissionModel({ ...base, analysis: analysis(12) }))).toEqual({});
    expect(errorsOf(new SubmissionModel({ ...base, analysis: analysis(45) }))).toHaveProperty("analysis");
    expect(errorsOf(new SubmissionModel({ ...base, video: { ...base.video, durationSec: 200 } }))).toHaveProperty(
      "video.durationSec",
    );
  });

  it("raport: tipul cere campaignId sau standId", () => {
    expect(errorsOf(new ReportModel({ type: "CAMPAIGN" }))).toHaveProperty("campaignId");
    expect(errorsOf(new ReportModel({ type: "STAND" }))).toHaveProperty("standId");
    expect(errorsOf(new ReportModel({ type: "STAND", standId: id() }))).toEqual({});
  });

  it("stand: coordonate între 0 și 1", () => {
    const s = (x: number) => new StandModel({ festivalId: id(), brandId: id(), name: "Cartofiseria", x, y: 0.5 });
    expect(errorsOf(s(0.3))).toEqual({});
    expect(errorsOf(s(1.2))).toHaveProperty("x");
  });

  it("sensorCount: minutul e tăiat la început de minut", () => {
    const c = new SensorCountModel({
      standId: id(),
      minute: new Date("2026-07-10T19:05:42.123Z"),
      count: 12,
      source: "SIMULATOR",
    });
    expect(c.minute.toISOString()).toBe("2026-07-10T19:05:00.000Z");
    expect(errorsOf(new SensorCountModel({ standId: id(), minute: new Date(), count: -1, source: "ESP32" }))).toHaveProperty(
      "count",
    );
  });
});
