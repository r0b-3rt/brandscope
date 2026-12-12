/**
 * Repetiția de demo (etapa 13): bază goală → seed → tot scenariul, prin HTTP, cu login real.
 * Iulia urcă v1 (AI-ul prinde lipsa codului) → sponsorul cere modificări → v2 → aprobare → postare → raport (+ PDF)
 * → festivalul vede postarea, traficul live și raportul de stand → sponsorul caută, primește recomandări și reinvită.
 */
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { access, cp, mkdtemp, rm } from "node:fs/promises";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { Redis } from "ioredis";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";

const execute = promisify(execFile);
const storageDir = await mkdtemp(path.join(tmpdir(), "brandscope-demo-"));
process.env.STORAGE_DIR = storageDir;
// Playwright deschide pagina de print pe un server real; portul trebuie știut înainte de a încărca configurația.
let handler: RequestListener = (_req, res) => res.end();
const server = createServer((req, res) => handler(req, res));
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
process.env.PDF_PRINT_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/print/reports/{id}?token={token}`;

const { createApp } = await import("../../src/app.js");
const { env } = await import("../../src/config/env.js");
const { disconnectRedis } = await import("../../src/config/redis.js");
const { resolveChromium } = await import("../../src/integrations/pdf/browser.js");
const { startReportWorker } = await import("../../src/jobs/queues/report.queue.js");
const { startVideoAnalysisWorker } = await import("../../src/jobs/workers/index.js");
const { runDemoSeed } = await import("../../src/db/seeds/demo.seed.js");
const { DEMO_FESTIVAL_CODE, DEMO_PASSWORD } = await import("../../src/db/seeds/data.js");
const mongoose = (await import("mongoose")).default;

const redisReady = await (async () => {
  if (!env.REDIS_URL) return false;
  const redis = new Redis(env.REDIS_URL, { lazyConnect: true, connectTimeout: 1000, retryStrategy: () => null });
  redis.on("error", () => undefined);
  try { await redis.connect(); return (await redis.ping()) === "PONG"; } catch { return false; } finally { redis.disconnect(); }
})();
const tools = await Promise.all(["ffmpeg", "ffprobe"].map((t) => execute(t, ["-version"]).then(() => true, () => false)));
const available = (await mongoAvailable()) && redisReady && tools.every(Boolean);
const app = createApp();
handler = app as unknown as RequestListener;

/** Clipurile sintetice v1/v2 și analiza lor de exemplu: copiate din storage/ sau generate acum. */
async function prepareDemoVideos() {
  const source = path.resolve(import.meta.dirname, "../../storage/demo/mock");
  const ready = await access(path.join(source, "v1.mp4")).then(() => access(path.join(source, "v2.mp4"))).then(() => true, () => false);
  if (ready) await cp(source, path.join(storageDir, "demo/mock"), { recursive: true });
  else await execute("npx", ["tsx", "scripts/prepare-demo-videos.ts"], { env: { ...process.env, STORAGE_DIR: storageDir }, timeout: 60_000 });
}

async function login(email: string, password: string) {
  const agent = request.agent(app);
  await agent.post("/api/auth/login").send({ email, password }).expect(200);
  return agent;
}

async function waitForAnalysis(agent: request.Agent, id: string) {
  let body: any;
  await expect.poll(async () => {
    body = (await agent.get(`/api/influencer/submissions/${id}`)).body.data;
    return body?.status;
  }, { timeout: 15_000, interval: 150 }).toMatch(/^(ANALYZED|ANALYSIS_FAILED)$/);
  return body;
}

describe.runIf(available)("repetiția de demo, cap-coadă", () => {
  let videoWorker: ReturnType<typeof startVideoAnalysisWorker>;
  let reportWorker: ReturnType<typeof startReportWorker>;
  let iulia: request.Agent, cartofiseria: request.Agent, festival: request.Agent;
  let campaignId: string, v2Id: string, postedAt: Date;

  beforeAll(async () => {
    await connectTestDb("demo");
    await prepareDemoVideos();
    videoWorker = startVideoAnalysisWorker();
    reportWorker = startReportWorker(150);
  }, 90_000);
  afterAll(async () => {
    await Promise.allSettled([videoWorker?.close(), reportWorker?.close()]);
    await disconnectRedis();
    await dropTestDb();
    await new Promise((resolve) => server.close(resolve));
    await rm(storageDir, { recursive: true, force: true });
  });

  it("pornește de la o bază goală și o umple cu seed-ul", async () => {
    const collections = await mongoose.connection.db!.collections();
    const counts = await Promise.all(collections.map((c) => c.countDocuments()));
    expect(counts.every((n) => n === 0)).toBe(true);

    const seed = await runDemoSeed({ now: new Date(), storageDir });
    expect(seed.counts).toMatchObject({ standuri: 8, campanii: expect.any(Number) });
    campaignId = seed.liveCampaignId;

    iulia = await login("iulia@demo.brandscope.ro", DEMO_PASSWORD);
    cartofiseria = await login("cartofiseria@demo.brandscope.ro", DEMO_PASSWORD);
    festival = await login("festival@demo.brandscope.ro", DEMO_FESTIVAL_CODE);
    await request(app).post("/api/auth/login").send({ email: "iulia@demo.brandscope.ro", password: "gresit" }).expect(401);
  }, 60_000);

  it("Iulia urcă v1: analiza prinde lipsa codului FINAL15", async () => {
    const campaigns = (await iulia.get("/api/influencer/campaigns").expect(200)).body.data as { id: string; title: string }[];
    expect(campaigns.find((c) => c.id === campaignId)?.title).toBe("Weekendul final la Cartofiseria");

    const upload = await iulia.post(`/api/influencer/campaigns/${campaignId}/submissions`)
      .field("platform", "TIKTOK").field("slotNumber", 1).attach("video", path.join(storageDir, "demo/mock/v1.mp4"));
    expect(upload.status, JSON.stringify(upload.body)).toBe(202);
    const v1 = await waitForAnalysis(iulia, upload.body.data.id);
    expect(v1.status).toBe("ANALYZED");
    expect(v1.analysis.source).toBe("MOCK");
    const code = v1.analysis.requirements.find((r: { requirementId: string }) => r.requirementId === "r3");
    expect(code).toMatchObject({ passed: false, second: null });

    // Iulia trimite totuși, sponsorul vede checklist-ul și cere modificări cu o ciornă.
    await iulia.post(`/api/influencer/submissions/${v1.id}/send`).expect(200);
    const seen = (await cartofiseria.get(`/api/sponsor/submissions/${v1.id}`).expect(200)).body.data;
    expect(seen.status).toBe("SENT");
    const draft = (await cartofiseria.post("/api/sponsor/ai/draft-feedback").send({ submissionId: v1.id }).expect(200)).body.data;
    expect(draft.text).toContain("FINAL15");
    const changed = await cartofiseria.post(`/api/sponsor/submissions/${v1.id}/request-changes`).send({ message: draft.text });
    expect(changed.status, JSON.stringify(changed.body)).toBe(200);
    expect(changed.body.data.status).toBe("CHANGES_REQUESTED");
    // Iulia vede cererea sponsorului pe clip.
    const mine = (await iulia.get(`/api/influencer/submissions/${v1.id}`).expect(200)).body.data;
    expect(mine.status).toBe("CHANGES_REQUESTED");
    expect(JSON.stringify(mine.sponsorDecision)).toContain("FINAL15");
  }, 30_000);

  it("v2 are codul la ▶ 0:03 → trimitere → aprobare → „Am postat”", async () => {
    const upload = await iulia.post(`/api/influencer/campaigns/${campaignId}/submissions`)
      .field("platform", "TIKTOK").field("slotNumber", 1).attach("video", path.join(storageDir, "demo/mock/v2.mp4"));
    expect(upload.status).toBe(202);
    expect(upload.body.data.version).toBe(2);
    const v2 = await waitForAnalysis(iulia, upload.body.data.id);
    v2Id = v2.id;
    expect(v2.analysis.requirements.find((r: { requirementId: string }) => r.requirementId === "r3")).toMatchObject({ passed: true, second: 3.5 });
    const frame = await iulia.get(`/api/influencer/submissions/${v2Id}/frames/r3`);
    expect(frame.status).toBe(200);
    expect(frame.headers["content-type"]).toBe("image/jpeg");

    await iulia.post(`/api/influencer/submissions/${v2Id}/send`).expect(200);
    const approved = await cartofiseria.post(`/api/sponsor/submissions/${v2Id}/approve`).send({});
    expect(approved.status, JSON.stringify(approved.body)).toBe(200);
    expect(approved.body.data.status).toBe("APPROVED");

    // La demo: „Am postat” cu ora de ieri, ca raportul generat acum să aibă cifrele primei zile.
    postedAt = new Date(Date.now() - 26 * 3_600_000);
    const posted = await iulia.post(`/api/influencer/submissions/${v2Id}/posted`)
      .send({ url: "https://www.tiktok.com/@iulia.scs/video/7400000000000000001", postedAt: postedAt.toISOString() });
    expect(posted.status, JSON.stringify(posted.body)).toBe(200);
    expect(posted.body.data.status).toBe("POSTED");
  }, 30_000);

  it("sponsorul generează raportul acum; se vede în istoric și se descarcă PDF", async () => {
    const created = await cartofiseria.post(`/api/sponsor/campaigns/${campaignId}/reports`).send({ requestId: randomUUID() });
    expect(created.status, JSON.stringify(created.body)).toBe(202);
    const reportId = created.body.data.id as string;
    let report: any;
    await expect.poll(async () => {
      report = (await cartofiseria.get(`/api/sponsor/reports/${reportId}`)).body.data;
      return report?.status;
    }, { timeout: 15_000, interval: 150 }).toMatch(/^(READY|FAILED)$/);
    expect(report.status, JSON.stringify(report.error)).toBe("READY");
    expect(report.data.brief.requirements.find((r: { id: string }) => r.id === "r3")).toMatchObject({ passed: true, second: 3.5 });
    expect(report.data.source).toBe("MOCK");
    expect(report.data.metrics.views).toBeGreaterThan(0);
    expect(report.score).toBeGreaterThan(5);

    const history = (await cartofiseria.get("/api/sponsor/history").expect(200)).body.data as { id: string }[];
    expect(history.some((h) => h.id === reportId)).toBe(true);

    if (resolveChromium()) {
      const pdf = await cartofiseria.get(`/api/sponsor/reports/${reportId}/pdf`).buffer(true).parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => done(null, Buffer.concat(chunks)));
      });
      expect(pdf.status, Buffer.isBuffer(pdf.body) ? pdf.body.toString().slice(0, 300) : "").toBe(200);
      expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe("%PDF-");
    }
  }, 60_000);

  it("festivalul vede postarea nouă, traficul live și generează raportul de stand", async () => {
    const before = (await festival.get("/api/festival/dashboard").expect(200)).body.data;
    expect(before).toMatchObject({ sponsors: 8, influencers: 4, stands: 8 });
    const influencers = (await festival.get("/api/festival/influencers").expect(200)).body.data as { submissionId: string }[];
    expect(influencers.some((p) => p.submissionId === v2Id)).toBe(true);

    // Ca `npm run simulate`: minutele recente pentru standul Cartofiseria.
    const stand = ((await festival.get("/api/festival/sponsors").expect(200)).body.data as { standId: string; standName: string }[])
      .find((s) => s.standName === "Cartofiseria")!;
    const base = Math.floor(Date.now() / 60_000) * 60_000;
    const counts = Array.from({ length: 10 }, (_, i) => ({ minute: new Date(base - (10 - i) * 60_000).toISOString(), count: 4 }));
    const sent = await request(app).post(`/api/sensors/${stand.standId}/counts`).set("X-Sensor-Key", "senzor-cartofiseria-demo")
      .send({ counts, source: "SIMULATOR" });
    expect(sent.body.data).toEqual({ accepted: 10, duplicates: 0, rejected: 0 });
    const heat = (await festival.get("/api/festival/live/heatmap").expect(200)).body.data;
    expect(heat.stands.find((s: { standId: string }) => s.standId === stand.standId)).toMatchObject({ estimate: 40, online: true });

    const report = await festival.post(`/api/festival/sponsors/${stand.standId}/reports`);
    expect(report.status, JSON.stringify(report.body)).toBe(201);
    expect(report.body.data.data.posts.some((p: { submissionId: string }) => p.submissionId === v2Id)).toBe(true);
    // Scenariul Iulia (alaltăieri la 19:00): traficul crește după postare.
    const iuliaPost = report.body.data.data.posts.find((p: { creatorName: string; trafficEffect: unknown }) => p.creatorName === "Iulia SCS" && p.trafficEffect);
    expect(iuliaPost.trafficEffect.afterPerHour).toBeGreaterThan(iuliaPost.trafficEffect.beforePerHour);
  }, 30_000);

  it("sponsorul caută, primește recomandări și o reinvită pe Iulia într-o campanie nouă", async () => {
    const found = (await cartofiseria.get("/api/sponsor/search/influencers").query({ niche: "food" }).expect(200)).body.data as { id: string; name: string }[];
    const iuliaId = found.find((c) => c.name === "Iulia SCS")!.id;
    const recs = (await cartofiseria.get(`/api/sponsor/campaigns/${campaignId}/recommendations`).expect(200)).body.data;
    expect(recs.candidates.some((c: { id: string }) => c.id === iuliaId)).toBe(false);
    expect(recs.candidates.length).toBeGreaterThan(0);

    const created = await cartofiseria.post("/api/sponsor/campaigns").send({
      title: "Toamna la Cartofiseria", product: "Cartofi copți", budget: 150000, cpm: 2500, discountCode: "TOAMNA",
      targetUrl: "https://example.com/toamna", requirements: [{ id: "cod", type: "DISCOUNT_CODE", text: "Arată codul TOAMNA." }],
      deliverables: [{ creatorId: iuliaId, slots: [{ platform: "TIKTOK", count: 1 }], fee: 100000, expectedViews: 80000, deadline: "2030-10-01T16:00:00Z" }],
    }).expect(201);
    const invite = (await cartofiseria.post("/api/sponsor/ai/draft-invite").send({ campaignId: created.body.data.id, creatorId: iuliaId }).expect(200)).body.data;
    expect(invite.text).toContain("campanie nouă");
    const message = await cartofiseria.post("/api/sponsor/messages").send({
      campaignId: created.body.data.id, requestId: randomUUID(), recipientIds: [iuliaId], text: invite.text, aiDrafted: true,
    });
    expect(message.status, JSON.stringify(message.body)).toBe(201);
    const inbox = (await iulia.get("/api/influencer/messages").expect(200)).body.data;
    expect(JSON.stringify(inbox)).toContain("Toamna la Cartofiseria");
  }, 30_000);
});
