import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";

// Serverul de print pornește întâi, ca să știm portul înainte de a încărca configurația.
let handler: RequestListener = (_req, res) => res.end();
const server = createServer((req, res) => handler(req, res));
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = (server.address() as AddressInfo).port;
const storageDir = await mkdtemp(path.join(tmpdir(), "brandscope-pdf-"));
process.env.STORAGE_DIR = storageDir;
process.env.PDF_PRINT_URL = `http://127.0.0.1:${port}/api/print/reports/{id}?token={token}`;

const { createApp } = await import("../../src/app.js");
const { signPrintToken, signSession } = await import("../../src/core/utils/jwt.js");
const { resolveChromium } = await import("../../src/integrations/pdf/browser.js");
const { runDemoSeed } = await import("../../src/db/seeds/demo.seed.js");
const { MembershipModel, ReportModel, UserModel } = await import("../../src/models/index.js");

const available = (await mongoAvailable()) && Boolean(resolveChromium());
const app = createApp();
handler = app as unknown as RequestListener;

async function bearer(email: string) {
  const user = await UserModel.findOne({ email });
  const membership = await MembershipModel.findOne({ userId: user!._id });
  return `Bearer ${signSession({ sub: String(user!._id), org: String(membership!.organizationId) })}`;
}

describe.runIf(available)("PDF și istoric", () => {
  let cartofiseria: string;
  let racoare: string;

  beforeAll(async () => {
    await connectTestDb("pdf");
    await runDemoSeed({ now: new Date("2026-12-12T09:00:00Z"), storageDir });
    cartofiseria = await bearer("cartofiseria@demo.brandscope.ro");
    racoare = await bearer("racoare@demo.brandscope.ro");
  });

  afterAll(async () => {
    await dropTestDb();
    await new Promise((resolve) => server.close(resolve));
    await rm(storageDir, { recursive: true, force: true });
  });

  it("istoricul arată doar rapoartele brandului, cu titlu, influencer și link de PDF", async () => {
    const res = await request(app).get("/api/sponsor/history").set("Authorization", cartofiseria);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    for (const item of res.body.data) {
      expect(item.campaignTitle).toContain("Cartofiseria");
      expect(item.status).toBe("READY");
      expect(item.pdfUrl).toBe(`/api/sponsor/reports/${item.id}/pdf`);
    }
    expect(res.body.data.map((i: { creatorName: string }) => i.creatorName)).toContain("Iulia SCS");
    expect(res.body.meta).toMatchObject({ page: 1, limit: 20 });

    const other = await request(app).get("/api/sponsor/history").set("Authorization", racoare);
    const ids = new Set(res.body.data.map((i: { id: string }) => i.id));
    expect(other.body.data.some((i: { id: string }) => ids.has(i.id))).toBe(false);
  });

  it("pagina de print cere token valid pentru acel raport", async () => {
    const report = await ReportModel.findOne({ "data.trafficEffect": { $ne: null }, status: "READY" });
    const id = String(report!._id);
    expect((await request(app).get(`/api/print/reports/${id}`)).status).toBe(400);
    expect((await request(app).get(`/api/print/reports/${id}?token=${"x".repeat(30)}`)).status).toBe(403);
    const otherId = String((await ReportModel.findOne({ _id: { $ne: report!._id } }))!._id);
    expect((await request(app).get(`/api/print/reports/${id}?token=${signPrintToken(otherId)}`)).status).toBe(403);

    const page = await request(app).get(`/api/print/reports/${id}?token=${signPrintToken(id)}`);
    expect(page.status).toBe(200);
    expect(page.text).toContain("Date de exemplu");
    expect(page.text).toContain("Iulia SCS");
    expect(page.text).toContain("alături de alți factori");
    expect(page.text).toContain("indisponibil"); // salvări TikTok

    // Tokenul de print nu ține loc de sesiune.
    expect((await request(app).get("/api/auth/me").set("Authorization", `Bearer ${signPrintToken(id)}`)).status).toBe(401);
  });

  it("generează PDF-ul o singură dată, refolosit la a doua cerere; alt brand primește 404", async () => {
    const report = await ReportModel.findOne({ "data.trafficEffect": { $ne: null }, status: "READY" });
    const id = String(report!._id);

    expect((await request(app).get(`/api/sponsor/reports/${id}/pdf`).set("Authorization", racoare)).status).toBe(404);

    const [first, parallel] = await Promise.all([
      request(app).get(`/api/sponsor/reports/${id}/pdf`).set("Authorization", cartofiseria).buffer(true),
      request(app).get(`/api/sponsor/reports/${id}/pdf`).set("Authorization", cartofiseria).buffer(true),
    ]);
    for (const res of [first, parallel]) {
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toBe("application/pdf");
      expect(res.headers["content-disposition"]).toMatch(/^attachment; filename="?raport-reducere-de-festival-la-cartofiseria-24h-[a-f0-9]{6}\.pdf"?$/);
    }
    const saved = await ReportModel.findById(id);
    expect(saved?.pdfPath).toBe(`reports/${id}.pdf`);
    const file = path.join(storageDir, saved!.pdfPath!);
    const bytes = await readFile(file);
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(10_000);
    const { mtimeMs } = await stat(file);

    const again = await request(app).get(`/api/sponsor/reports/${id}/pdf`).set("Authorization", cartofiseria);
    expect(again.status).toBe(200);
    expect((await stat(file)).mtimeMs).toBe(mtimeMs);
  }, 60_000);

  it("raport negata → 409", async () => {
    const report = await ReportModel.findOne({ brandId: (await ReportModel.findOne({ status: "READY", "data.trafficEffect": { $ne: null } }))!.brandId });
    await ReportModel.updateOne({ _id: report!._id }, { status: "PENDING", pdfPath: null });
    const res = await request(app).get(`/api/sponsor/reports/${report!._id}/pdf`).set("Authorization", cartofiseria);
    expect(res.status).toBe(409);
  });
});
