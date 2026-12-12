import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { Redis } from "ioredis";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { disconnectRedis } from "../../src/config/redis.js";
import { signSession } from "../../src/core/utils/jwt.js";
import { videoHash } from "../../src/integrations/storage/storage.js";
import { startVideoAnalysisWorker } from "../../src/jobs/workers/index.js";
import { CampaignModel, MembershipModel, OrganizationModel, SubmissionModel, UserModel } from "../../src/models/index.js";
import { writeAnalysis } from "../../src/modules/ai/ai.service.js";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";

const execute = promisify(execFile);
const toolsAvailable = await Promise.all([
  mongoAvailable(),
  execute("ffmpeg", ["-version"]).then(() => true, () => false),
  execute("ffprobe", ["-version"]).then(() => true, () => false),
  (async () => {
    if (!env.REDIS_URL) return false;
    const redis = new Redis(env.REDIS_URL, { lazyConnect: true, connectTimeout: 1000, retryStrategy: () => null });
    redis.on("error", () => undefined);
    try {
      await redis.connect();
      return await redis.ping() === "PONG";
    } catch {
      return false;
    } finally {
      redis.disconnect();
    }
  })(),
]);
const app = createApp();
const requirements = [{ id: "r1", type: "VISUAL" as const, text: "Arată un ecran albastru." }];

async function user(name: string) {
  const org = await OrganizationModel.create({ type: "CREATOR", name });
  const account = await UserModel.create({ email: `${name}@test.ro`, emailVerified: true, passwordHash: "test" });
  await MembershipModel.create({ userId: account._id, organizationId: org._id, role: "OWNER" });
  return { id: org._id, token: `Bearer ${signSession({ sub: String(account._id), org: String(org._id) })}` };
}

describe.runIf(toolsAvailable.every(Boolean))("upload video și worker BullMQ", () => {
  let temp: string | undefined;
  let worker: ReturnType<typeof startVideoAnalysisWorker> = null;

  beforeAll(async () => {
    await connectTestDb("video");
    temp = await mkdtemp(path.join(tmpdir(), "brandscope-video-"));
    env.STORAGE_DIR = temp;
  });

  afterAll(async () => {
    await worker?.close();
    await disconnectRedis();
    await dropTestDb();
    if (temp) await rm(temp, { recursive: true, force: true });
  });

  it("păstrează uploadul până când pornește workerul, verifică accesul și servește cadrele", async () => {
    const [creator, other, brand] = await Promise.all([
      user("creator-video"), user("alt-creator-video"), OrganizationModel.create({ name: "Brand", type: "BRAND" }),
    ]);
    const campaign = await CampaignModel.create({
      brandId: brand._id, title: "Test", product: "Produs", budget: 1000, cpm: 1000,
      requirements, deliverables: [{
        creatorId: creator.id, slots: [{ platform: "TIKTOK", count: 1 }],
        fee: 1000, expectedViews: 1000, deadline: new Date("2030-01-01"), status: "ACCEPTED",
      }],
    });
    const asset = path.join(temp!, "demo.mp4");
    await execute("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=blue:s=64x64:r=10:d=2",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", asset,
    ], { timeout: 5000 });
    await writeAnalysis("mock", await videoHash(asset), requirements, {
      requirements: [{ requirementId: "r1", passed: true, second: 1, evidence: "Ecran albastru." }],
      highlights: [], summary: "Exemplu.",
    });

    const route = `/api/influencer/campaigns/${campaign._id}/submissions`;
    const upload = (token: string, file: string | Buffer, slot = 1) =>
      request(app).post(route).set("Authorization", token)
        .field("platform", "TIKTOK").field("slotNumber", slot).attach("video", file, "video.mp4");
    expect((await upload(other.token, asset)).status).toBe(404);
    expect((await upload(creator.token, Buffer.from("Nu este video."))).status).toBe(400);
    expect((await upload(creator.token, asset, 2)).status).toBe(400);
    const [created, resent] = await Promise.all([upload(creator.token, asset), upload(creator.token, asset)]);
    expect(created.status).toBe(202);
    expect(created.body.data).toMatchObject({ version: 1, status: "UPLOADED", analysis: null });
    expect(resent.body.data.id).toBe(created.body.data.id);
    expect(await SubmissionModel.countDocuments({ campaignId: campaign._id })).toBe(1);
    expect(await readdir(path.join(temp!, "tmp"))).toEqual([]);

    worker = startVideoAnalysisWorker();
    const detailRoute = `/api/influencer/submissions/${created.body.data.id}`;
    let result: request.Response | undefined;
    for (let i = 0; i < 80; i++) {
      result = await request(app).get(detailRoute).set("Authorization", creator.token);
      if (["ANALYZED", "ANALYSIS_FAILED"].includes(result.body.data?.status)) break;
      await delay(100);
    }
    expect(result?.body.data).toMatchObject({
      status: "ANALYZED", score: 10,
      analysis: { source: "MOCK", requirements: [{ requirementId: "r1", passed: true, second: 1 }] },
    });
    const frameUrl = result?.body.data.analysis.requirements[0].frameUrl;
    expect(frameUrl).toBe(`${detailRoute}/frames/r1`);
    const frame = await request(app).get(frameUrl).set("Authorization", creator.token);
    expect(frame.status).toBe(200);
    expect(frame.headers["content-type"]).toBe("image/jpeg");
    expect((await request(app).get(frameUrl).set("Authorization", other.token)).status).toBe(404);
    const range = await request(app).get(`${detailRoute}/video`).set("Authorization", creator.token).set("Range", "bytes=0-31");
    expect(range.status).toBe(206);
    expect(range.body).toHaveLength(32);
  }, 15_000);
});
