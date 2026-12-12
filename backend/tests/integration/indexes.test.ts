import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  EmailTokenModel,
  MembershipModel,
  ReportModel,
  SensorCountModel,
  SubmissionModel,
  UserModel,
  syncAllIndexes,
} from "../../src/models/index.js";

/** Rulează pe MongoDB-ul din docker, într-o bază temporară. Fără MongoDB pornit, testele se sar. */
const baseUri = process.env.MONGO_TEST_URI ?? "mongodb://127.0.0.1:27017";
const dbName = `brandscope-test-${process.pid}-${Date.now()}`;

let available = false;
try {
  const probe = await mongoose.createConnection(`${baseUri}/${dbName}`, { serverSelectionTimeoutMS: 1500 }).asPromise();
  await probe.close();
  available = true;
} catch {
  console.warn(`MongoDB indisponibil la ${baseUri}; testele de indexuri sunt sărite.`);
}

const id = () => new Types.ObjectId();
const isDuplicate = (err: unknown) => (err as { code?: number }).code === 11000;

describe.runIf(available)("indexuri MongoDB", () => {
  beforeAll(async () => {
    await mongoose.connect(`${baseUri}/${dbName}`, { autoIndex: false });
    await syncAllIndexes();
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it("users: email unic (fără diferență de litere mari/mici)", async () => {
    await UserModel.create({ email: "iulia@exemplu.ro", passwordHash: "h" });
    await expect(UserModel.create({ email: "IULIA@exemplu.ro", passwordHash: "h" })).rejects.toSatisfy(isDuplicate);
  });

  it("memberships: unic pe (userId, organizationId)", async () => {
    const doc = { userId: id(), organizationId: id(), role: "OWNER" };
    await MembershipModel.create(doc);
    await expect(MembershipModel.create(doc)).rejects.toSatisfy(isDuplicate);
    await expect(MembershipModel.create({ ...doc, organizationId: id() })).resolves.toBeTruthy();
  });

  it("submissions: unic pe (campanie, influencer, platformă, versiune)", async () => {
    const base = {
      campaignId: id(),
      creatorId: id(),
      platform: "TIKTOK",
      video: { path: "v1.mp4", hash: "h1", durationSec: 20 },
    };
    await SubmissionModel.create({ ...base, version: 1 });
    await expect(SubmissionModel.create({ ...base, version: 1 })).rejects.toSatisfy(isDuplicate);
    await expect(SubmissionModel.create({ ...base, version: 2 })).resolves.toBeTruthy();
  });

  it("sensorCounts: aceeași minută se numără o dată per sursă", async () => {
    const standId = id();
    await SensorCountModel.create({ standId, minute: new Date("2026-07-10T19:00:10Z"), count: 5, source: "ESP32" });
    await expect(
      SensorCountModel.create({ standId, minute: new Date("2026-07-10T19:00:50Z"), count: 7, source: "ESP32" }),
    ).rejects.toSatisfy(isDuplicate);
    await expect(
      SensorCountModel.create({ standId, minute: new Date("2026-07-10T19:00:00Z"), count: 7, source: "SIMULATOR" }),
    ).resolves.toBeTruthy();
  });

  it("reports: un singur raport 24H per postare, oricâte MANUAL", async () => {
    const r = { type: "CAMPAIGN", campaignId: id(), submissionId: id() };
    await ReportModel.create({ ...r, milestone: "24H" });
    await expect(ReportModel.create({ ...r, milestone: "24H" })).rejects.toSatisfy(isDuplicate);
    await ReportModel.create({ ...r, milestone: "MANUAL" });
    await expect(ReportModel.create({ ...r, milestone: "MANUAL" })).resolves.toBeTruthy();
  });

  it("emailTokens: index TTL pe expiresAt", async () => {
    const indexes = await EmailTokenModel.collection.indexes();
    const ttl = indexes.find((i) => i.key.expiresAt === 1);
    expect(ttl?.expireAfterSeconds).toBe(0);
  });

  it("passwordHash nu e citit implicit", async () => {
    const u = await UserModel.findOne({ email: "iulia@exemplu.ro" });
    expect(u?.passwordHash).toBeUndefined();
    const withHash = await UserModel.findOne({ email: "iulia@exemplu.ro" }).select("+passwordHash");
    expect(withHash?.passwordHash).toBe("h");
  });
});
