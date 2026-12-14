import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { promisify } from "node:util";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { signSession } from "../../src/core/utils/jwt.js";
import { storagePath } from "../../src/integrations/storage/storage.js";
import { CampaignModel, MembershipModel, OrganizationModel, SubmissionModel, UserModel } from "../../src/models/index.js";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";

const { askClaude } = vi.hoisted(() => ({ askClaude: vi.fn() }));
vi.mock("../../src/integrations/ai/claude.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../src/integrations/ai/claude.js")>(),
  askClaude,
}));

const execute = promisify(execFile);
const ffmpegAvailable = await execute("ffmpeg", ["-version"]).then(() => true, () => false);
const available = ffmpegAvailable && await mongoAvailable();
const app = createApp();

async function account(type: "BRAND" | "CREATOR", name: string) {
  const org = await OrganizationModel.create({ type, name });
  const user = await UserModel.create({ email: `${name}@test.ro`, passwordHash: "test", emailVerified: true });
  await MembershipModel.create({ userId: user._id, organizationId: org._id, role: "OWNER" });
  return { id: org._id, authorization: `Bearer ${signSession({ sub: String(user._id), org: String(org._id) })}` };
}

describe.runIf(available)("editarea clipului cu AI, cerută de brand", () => {
  const previous = { STORAGE_DIR: env.STORAGE_DIR, ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY };
  let directory = "";

  beforeAll(async () => {
    await connectTestDb("ai-edit");
    directory = await mkdtemp(path.join(tmpdir(), "brandscope-ai-edit-"));
    Object.assign(env, { STORAGE_DIR: directory, ANTHROPIC_API_KEY: "test" });
  });
  afterAll(async () => {
    Object.assign(env, previous);
    await rm(directory, { recursive: true, force: true });
    await dropTestDb();
  });

  it("brandul cere o modificare, aprobă versiunea editată, iar influencerul o descarcă", async () => {
    const [brand, creator] = await Promise.all([account("BRAND", "brand-edit"), account("CREATOR", "creator-edit")]);
    const campaign = await CampaignModel.create({
      title: "Editare", product: "Cartofi", budget: 1000, cpm: 1200, brandId: brand.id, discountCode: "BEACH20",
      requirements: [{ id: "cod", type: "DISCOUNT_CODE", text: "Arată codul BEACH20" }],
      deliverables: [{
        creatorId: creator.id, slots: [{ platform: "TIKTOK", count: 1 }],
        fee: 1000, expectedViews: 1000, deadline: new Date("2030-07-12T16:00:00Z"), status: "ACCEPTED",
      }],
    });
    await mkdir(storagePath("videos/test"), { recursive: true });
    await execute("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=360x640:rate=30:duration=6",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", storagePath("videos/test/original.mp4"),
    ]);
    const clip = await SubmissionModel.create({
      campaignId: campaign._id, creatorId: creator.id, platform: "TIKTOK", version: 1, status: "SENT",
      video: { durationSec: 6, hash: "test", path: "videos/test/original.mp4" },
      analysis: { source: "MOCK", analyzedAt: new Date(), requirements: [{ requirementId: "cod", passed: false, second: null }] },
    });
    const sponsorUrl = `/api/sponsor/submissions/${clip._id}`;
    const creatorUrl = `/api/influencer/submissions/${clip._id}`;

    askClaude.mockResolvedValue({
      keepSegments: [{ start: 2, end: 6 }], speed: 1,
      textOverlays: [{ text: "Cod: BEACH20", start: 2, end: 6, position: "bottom", size: "medium", color: "yellow", box: true }],
      color: { brightness: 0, contrast: 1, saturation: 1 }, aspect: "original",
      audio: { mute: false, volume: 1 }, fadeIn: false, fadeOut: false,
      summary: "Am tăiat primele 2 secunde și am pus codul BEACH20 jos.", notPossible: ["Nu pot adăuga muzică."],
    });

    // influencerul nu poate cere editări; brandul da
    expect((await request(app).post(`/api/influencer/submissions/${clip._id}/ai-edit`).set("Authorization", creator.authorization)
      .send({ prompt: "Taie începutul" })).status).toBe(404);
    const started = await request(app).post(`${sponsorUrl}/ai-edit`).set("Authorization", brand.authorization)
      .send({ prompt: "Taie primele 2 secunde, pune codul BEACH20 jos și adaugă muzică" });
    expect(started.status).toBe(202);
    expect(started.body.data.aiEdit).toMatchObject({ status: "PROCESSING" });
    // cât editează AI-ul, brandul nu poate aproba
    expect((await request(app).post(`${sponsorUrl}/approve`).set("Authorization", brand.authorization).send({})).status).toBe(409);

    let edit: { status: string; url: string | null; durationSec: number | null; notPossible: string[] } | null = null;
    for (let i = 0; i < 100 && edit?.status !== "READY"; i++) {
      await wait(100);
      edit = (await request(app).get(sponsorUrl).set("Authorization", brand.authorization)).body.data.aiEdit;
      if (edit?.status === "FAILED") throw new Error(JSON.stringify(edit));
    }
    expect(edit).toMatchObject({ status: "READY", notPossible: ["Nu pot adăuga muzică."] });
    expect(edit!.durationSec).toBeGreaterThan(3.5);
    expect(edit!.durationSec).toBeLessThan(4.5);
    // Claude a primit cadre (imagini) și cererea brandului
    const content = askClaude.mock.calls[0]?.[2].content as { type: string; text?: string }[];
    expect(content.some((block) => block.type === "image")).toBe(true);
    expect(content.at(-1)?.text).toContain("pune codul BEACH20");

    // înainte de aprobare influencerul nu vede versiunea editată
    expect((await request(app).get(creatorUrl).set("Authorization", creator.authorization)).body.data.aiEdit).toBeNull();
    expect((await request(app).get(`${creatorUrl}/edited-video`).set("Authorization", creator.authorization)).status).toBe(404);

    const approved = await request(app).post(`${sponsorUrl}/approve`).set("Authorization", brand.authorization).send({});
    expect(approved.status).toBe(200);
    const creatorView = (await request(app).get(creatorUrl).set("Authorization", creator.authorization)).body.data;
    expect(creatorView.finalVideo).toEqual({ edited: true, downloadUrl: `${creatorUrl}/final-video` });
    const download = await request(app).get(`${creatorUrl}/final-video`).set("Authorization", creator.authorization);
    expect(download.status).toBe(200);
    expect(download.headers["content-disposition"]).toContain("attachment");
    expect(download.headers["content-type"]).toBe("video/mp4");
  });
});
