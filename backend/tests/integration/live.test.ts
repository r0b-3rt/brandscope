import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { io as connectSocket, type Socket } from "socket.io-client";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";
import { simplePdf as textPdf } from "../../src/db/seeds/simplePdf.js";

const storageDir = await mkdtemp(path.join(tmpdir(), "brandscope-live-"));
process.env.STORAGE_DIR = storageDir;

const { createApp } = await import("../../src/app.js");
const { attachRealtime, closeRealtime } = await import("../../src/realtime/socket.js");
const { signPrintToken, signSession } = await import("../../src/core/utils/jwt.js");
const { hashSecret } = await import("../../src/core/utils/password.js");
const { runDemoSeed } = await import("../../src/db/seeds/demo.seed.js");
const { MembershipModel, OrganizationModel, ReportModel, SensorCountModel, StandModel, UserModel } =
  await import("../../src/models/index.js");

const available = await mongoAvailable();
const app = createApp();
const server = createServer(app);
attachRealtime(server);
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

// Minutul de referință e fixat o dată, ca testele să nu depindă de trecerea la minutul următor.
const BASE_MINUTE = Math.floor(Date.now() / 60_000) * 60_000;
const minute = (offset: number) => new Date(BASE_MINUTE + offset * 60_000);

async function bearerToken(email: string) {
  const user = await UserModel.findOne({ email });
  const membership = await MembershipModel.findOne({ userId: user!._id });
  return signSession({ sub: String(user!._id), org: String(membership!.organizationId) });
}

describe.runIf(available)("festival și live", () => {
  let owner: string, member: string, cartofiseria: string, racoare: string, foreignFestival: string;
  let ownerToken: string;
  let festivalId: string, standId: string, racoareStandId: string, foreignStandId: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    await connectTestDb("live");
    await runDemoSeed({ now: new Date(), storageDir });
    // Traficul demo merge până în ultima oră a zilei de ieri; după miezul nopții ar intra în fereastra de 15 minute
    // a hărții. Testele de mai jos trimit ele traficul recent, deci scoatem ce a pus seed-ul în ultimele 4 ore.
    await SensorCountModel.deleteMany({ minute: { $gte: new Date(Date.now() - 4 * 3_600_000) } });
    ownerToken = await bearerToken("festival@demo.brandscope.ro");
    owner = `Bearer ${ownerToken}`;
    member = `Bearer ${await bearerToken("coleg.festival@demo.brandscope.ro")}`;
    cartofiseria = `Bearer ${await bearerToken("cartofiseria@demo.brandscope.ro")}`;
    racoare = `Bearer ${await bearerToken("racoare@demo.brandscope.ro")}`;
    const stand = await StandModel.findOne({ name: "Cartofiseria" });
    standId = String(stand!._id);
    festivalId = String(stand!.festivalId);
    racoareStandId = String((await StandModel.findOne({ name: "Limonada Răcoare" }))!._id);

    // Un alt festival, cu standul lui.
    const other = await OrganizationModel.create({ type: "FESTIVAL", name: "Alt festival" });
    const otherUser = await UserModel.create({ email: "alt@festival.ro", passwordHash: "x", emailVerified: true });
    await MembershipModel.create({ userId: otherUser._id, organizationId: other._id, role: "OWNER" });
    foreignFestival = `Bearer ${signSession({ sub: String(otherUser._id), org: String(other._id) })}`;
    foreignStandId = String((await StandModel.create({
      festivalId: other._id, brandId: stand!.brandId, name: "Alt stand", x: 0.5, y: 0.5, fee: 0, sensorKeyHash: await hashSecret("alta-cheie"),
    }))._id);
  });

  afterAll(async () => {
    for (const s of sockets) s.disconnect();
    await closeRealtime();
    await new Promise((resolve) => server.close(resolve));
    await dropTestDb();
    await rm(storageDir, { recursive: true, force: true });
  });

  function socket(token: string | undefined): Promise<Socket> {
    const s = connectSocket(base, { auth: token ? { token } : {}, transports: ["websocket"], reconnection: false });
    sockets.push(s);
    return new Promise((resolve, reject) => {
      s.on("connect", () => resolve(s));
      s.on("connect_error", reject);
    });
  }

  it("senzorul: cheie greșită și stand inexistent dau același 401; schema refuză câmpuri în plus", async () => {
    const body = { counts: [{ minute: minute(-1).toISOString(), count: 3 }], source: "SIMULATOR" };
    const wrong = await request(app).post(`/api/sensors/${standId}/counts`).set("X-Sensor-Key", "gresit").send(body);
    const missing = await request(app).post("/api/sensors/000000000000000000000000/counts").set("X-Sensor-Key", "senzor-cartofiseria-demo").send(body);
    const noKey = await request(app).post(`/api/sensors/${standId}/counts`).send(body);
    for (const r of [wrong, missing, noKey]) expect(r.status).toBe(401);
    expect(wrong.body).toEqual(missing.body);

    // Senzorul nu are voie să trimită identificatori de dispozitiv.
    const mac = await request(app).post(`/api/sensors/${standId}/counts`).set("X-Sensor-Key", "senzor-cartofiseria-demo")
      .send({ counts: [{ minute: minute(-1).toISOString(), count: 3, mac: "aa:bb:cc:dd:ee:ff" }] });
    expect(mac.status).toBe(400);
    const extra = await request(app).post(`/api/sensors/${standId}/counts`).set("X-Sensor-Key", "senzor-cartofiseria-demo")
      .send({ ...body, devices: ["aa:bb"] });
    expect(extra.status).toBe(400);
  });

  it("socket: fără sesiune e refuzat; festivalul primește traffic:update și heatmap:update", async () => {
    await expect(socket(undefined)).rejects.toThrow("UNAUTHORIZED");
    const s = await socket(ownerToken);
    const traffic = new Promise<any>((resolve) => s.once("traffic:update", resolve));
    const heat = new Promise<any>((resolve) => s.once("heatmap:update", resolve));

    const counts = Array.from({ length: 10 }, (_, i) => ({ minute: minute(-10 + i).toISOString(), count: 5 }));
    const res = await request(app).post(`/api/sensors/${standId}/counts`).set("X-Sensor-Key", "senzor-cartofiseria-demo")
      .send({ counts, source: "SIMULATOR" });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data).toEqual({ accepted: 10, duplicates: 0, rejected: 0 });

    const update = await traffic;
    expect(update).toMatchObject({ standId, points: expect.any(Array) });
    expect(update.points).toHaveLength(10);
    const map = await heat;
    expect(map.stands.find((x: { standId: string }) => x.standId === standId).estimate).toBe(50);
  });

  it("același minut retrimis se numără o singură dată; minutele din afara ferestrei sunt refuzate", async () => {
    const res = await request(app).post(`/api/sensors/${standId}/counts`).set("X-Sensor-Key", "senzor-cartofiseria-demo").send({
      source: "SIMULATOR",
      counts: [
        { minute: minute(-5).toISOString(), count: 99 },
        { minute: minute(-1).toISOString(), count: 99 },
        { minute: new Date(Date.now() - 25 * 3_600_000).toISOString(), count: 1 },
        { minute: minute(10).toISOString(), count: 1 },
      ],
    });
    expect(res.body.data).toEqual({ accepted: 0, duplicates: 2, rejected: 2 });
    const stored = await SensorCountModel.find({ standId, minute: { $gte: minute(-10) } });
    expect(stored).toHaveLength(10);
    expect(stored.every((c) => c.count === 5)).toBe(true);
    expect((await StandModel.findById(standId))!.lastSeenAt).toBeInstanceOf(Date);
  });

  it("brandul intră doar în camera standului său", async () => {
    const s = await socket(await bearerToken("cartofiseria@demo.brandscope.ro"));
    const join = (id: string) => new Promise<{ ok: boolean }>((resolve) => s.emit("stand:join", id, resolve));
    expect(await join(standId)).toEqual({ ok: true });
    expect(await join(racoareStandId)).toEqual({ ok: false });
    expect(await join(foreignStandId)).toEqual({ ok: true }); // același brand, alt festival: tot standul lui
    expect(await join("nu-e-id")).toEqual({ ok: false });
  });

  it("heatmap și seria de trafic, cu eticheta de estimare", async () => {
    const heat = await request(app).get("/api/festival/live/heatmap").set("Authorization", owner);
    expect(heat.status).toBe(200);
    expect(heat.body.data.label).toMatch(/estimare/i);
    expect(heat.body.data.stands).toHaveLength(8);
    const row = heat.body.data.stands.find((s: { standId: string }) => s.standId === standId);
    expect(row).toMatchObject({ name: "Cartofiseria", brandName: "Cartofiseria", estimate: 50, minutesWithData: 10, online: true, intensity: 1 });
    expect(heat.body.data.stands.some((s: { standId: string }) => s.standId === foreignStandId)).toBe(false);

    const series = await request(app).get("/api/festival/live/traffic").query({ standId, bucket: 5 }).set("Authorization", owner);
    expect(series.status).toBe(200);
    expect(series.body.data.stands).toHaveLength(1);
    const total = series.body.data.total.reduce((s: number, p: { estimate: number }) => s + p.estimate, 0);
    expect(total).toBe(50);
    expect(series.body.data.stands[0].points.every((p: { at: string }) => new Date(p.at).getUTCMinutes() % 5 === 0)).toBe(true);

    const bad = await request(app).get("/api/festival/live/traffic").query({ bucket: 7 }).set("Authorization", owner);
    expect(bad.status).toBe(400);
    const foreign = await request(app).get("/api/festival/live/traffic").query({ standId: foreignStandId }).set("Authorization", owner);
    expect(foreign.status).toBe(404);
  });

  it("drepturi: brandul 403, membrul fără statistici 403 la cifre dar vede contul, alt festival nu vede standul", async () => {
    expect((await request(app).get("/api/festival/dashboard")).status).toBe(401);
    expect((await request(app).get("/api/festival/dashboard").set("Authorization", cartofiseria)).status).toBe(403);
    for (const url of ["/api/festival/dashboard", "/api/festival/live/heatmap", "/api/festival/sponsors", "/api/festival/influencers"]) {
      expect((await request(app).get(url).set("Authorization", member)).status, url).toBe(403);
    }
    expect((await request(app).get("/api/festival/account").set("Authorization", member)).status).toBe(200);
    expect((await request(app).patch("/api/festival/account").set("Authorization", member).send({ costs: 1 })).status).toBe(403);
    expect((await request(app).post(`/api/festival/sponsors/${standId}/reports`).set("Authorization", foreignFestival)).status).toBe(404);
  });

  it("dashboard, sponsori și influenceri", async () => {
    const dash = await request(app).get("/api/festival/dashboard").set("Authorization", owner);
    expect(dash.status).toBe(200);
    expect(dash.body.data).toMatchObject({ sponsors: 8, influencers: 4, stands: 8, festival: { name: "Beach, Please!" } });
    expect(dash.body.data.profit.profit).toBe(dash.body.data.profit.standFees - dash.body.data.profit.costs);
    expect(dash.body.data.traffic.last15min).toBe(50);

    const sponsors = await request(app).get("/api/festival/sponsors").set("Authorization", owner);
    expect(sponsors.body.data).toHaveLength(8);
    expect(sponsors.body.data.find((s: { standId: string }) => s.standId === standId)).toMatchObject({ brandName: "Cartofiseria", traffic24h: expect.any(Number) });

    const influencers = await request(app).get("/api/festival/influencers").set("Authorization", owner);
    expect(influencers.status).toBe(200);
    const iulia = influencers.body.data.find((p: { creatorName: string; brandName: string }) => p.creatorName === "Iulia SCS" && p.brandName === "Cartofiseria");
    expect(iulia).toBeTruthy();
    expect(iulia.stand.id).toBe(standId);
    expect(iulia.trafficEffect).toMatchObject({ beforePerHour: expect.any(Number), afterPerHour: expect.any(Number) });
  });

  it("contul și membrii: doar OWNER modifică, proprietarul nu poate fi modificat", async () => {
    const members = await request(app).get("/api/festival/members").set("Authorization", owner);
    expect(members.body.data).toHaveLength(2);
    const colleague = members.body.data.find((m: { role: string }) => m.role === "MEMBER");
    const boss = members.body.data.find((m: { role: string }) => m.role === "OWNER");
    expect((await request(app).patch(`/api/festival/members/${colleague.id}`).set("Authorization", member).send({ canViewStats: true })).status).toBe(403);
    expect((await request(app).patch(`/api/festival/members/${boss.id}`).set("Authorization", owner).send({ canViewStats: false })).status).toBe(409);
    const otherMembers = await request(app).get("/api/festival/members").set("Authorization", foreignFestival);
    expect((await request(app).patch(`/api/festival/members/${otherMembers.body.data[0].id}`).set("Authorization", owner).send({ canViewStats: true })).status).toBe(404);

    const granted = await request(app).patch(`/api/festival/members/${colleague.id}`).set("Authorization", owner).send({ canViewStats: true });
    expect(granted.body.data.canViewStats).toBe(true);
    expect((await request(app).get("/api/festival/dashboard").set("Authorization", member)).status).toBe(200);
    await request(app).patch(`/api/festival/members/${colleague.id}`).set("Authorization", owner).send({ canViewStats: false });
    expect((await request(app).get("/api/festival/dashboard").set("Authorization", member)).status).toBe(403);

    const updated = await request(app).patch("/api/festival/account").set("Authorization", owner).send({ costs: 2_000_000 });
    expect(updated.body.data.costs).toBe(2_000_000);
    expect((await request(app).patch("/api/festival/account").set("Authorization", owner).send({ costs: 1.5 })).status).toBe(400);
  });

  it("vânzări: PDF bun → PROCESSED, PDF fără format → FAILED, fișier care nu e PDF → 400, stand străin → 404", async () => {
    const good = textPdf(["Cartofiseria", "Data: 10.07.2026", "19:00-20:00 | Cartofi mari | 14 | 350,00 | BEACH20"]);
    // Brandul are acum două standuri (al doilea în alt festival), deci trebuie să aleagă standul.
    const ok = await request(app).post("/api/sponsor/sales").set("Authorization", cartofiseria).field("standId", standId).attach("file", good, "vanzari.pdf");
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
    expect(ok.body.data).toMatchObject({ status: "PROCESSED", source: "MANUAL", standId });
    expect(ok.body.data.totals).toMatchObject({ lines: 1, quantity: 14, amount: 35000, codeUses: 14, codeRevenue: 35000 });

    const broken = textPdf(["Data: 10.07.2026", "19:00 | Cartofi | multe | 10 | -"]);
    const failed = await request(app).post("/api/sponsor/sales").set("Authorization", cartofiseria).field("standId", standId).attach("file", broken, "rau.pdf");
    expect(failed.status).toBe(201);
    expect(failed.body.data.status).toBe("FAILED");
    expect(failed.body.data.error).toContain("Linia 2");

    const notPdf = await request(app).post("/api/sponsor/sales").set("Authorization", cartofiseria).attach("file", Buffer.from("salut"), "x.pdf");
    expect(notPdf.status).toBe(400);
    const foreign = await request(app).post("/api/sponsor/sales").set("Authorization", racoare).field("standId", standId).attach("file", good, "v.pdf");
    expect(foreign.status).toBe(404);

    const list = await request(app).get("/api/sponsor/sales").set("Authorization", cartofiseria);
    expect(list.body.data.map((u: { status: string }) => u.status).sort()).toEqual(expect.arrayContaining(["FAILED", "PROCESSED"]));
    expect((await request(app).get("/api/sponsor/sales").set("Authorization", racoare)).body.data.some((u: { standId: string }) => u.standId === standId)).toBe(false);
  });

  it("raportul de stand: se generează pe loc, festivalul îl citește, alt festival nu; pagina de print e de tip STAND", async () => {
    const created = await request(app).post(`/api/festival/sponsors/${standId}/reports`).set("Authorization", owner);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body.data).toMatchObject({ type: "STAND", status: "READY", standId, pdfUrl: expect.stringContaining("/pdf") });
    const data = created.body.data.data;
    expect(data).toMatchObject({ kind: "STAND", stand: { name: "Cartofiseria" }, brand: { name: "Cartofiseria" }, source: "SIMULATOR" });
    expect(data.traffic.total).toBeGreaterThan(0);
    expect(data.traffic.label).toMatch(/estimare/i);
    expect(data.posts.length).toBeGreaterThan(0);

    const id = created.body.data.id;
    expect((await request(app).get(`/api/festival/reports/${id}`).set("Authorization", owner)).status).toBe(200);
    expect((await request(app).get(`/api/festival/reports/${id}`).set("Authorization", foreignFestival)).status).toBe(404);
    expect((await request(app).get(`/api/festival/reports/${id}`).set("Authorization", member)).status).toBe(403);

    const html = await request(app).get(`/api/print/reports/${id}`).query({ token: signPrintToken(id) });
    expect(html.status).toBe(200);
    expect(html.text).toContain("Raport de stand");
    expect(html.text).toContain("Date simulate");

    // Raportul de campanie din festival e vizibil festivalului, fără linkuri de media.
    const campaignReport = await ReportModel.findOne({ festivalId, type: "CAMPAIGN", status: "READY" });
    const seen = await request(app).get(`/api/festival/reports/${campaignReport!._id}`).set("Authorization", owner);
    expect(seen.status).toBe(200);
    expect(seen.body.data.data.videoUrl).toBeNull();
    expect(JSON.stringify(seen.body.data)).not.toContain("mediaPaths");
  });

  it("raportul de stand fără date dă 409", async () => {
    const brand = await OrganizationModel.create({ type: "BRAND", name: "Brand nou" });
    const empty = await StandModel.create({ festivalId, brandId: brand._id, name: "Stand gol", x: 0.1, y: 0.1, fee: 0, sensorKeyHash: "x" });
    const r = await request(app).post(`/api/festival/sponsors/${empty._id}/reports`).set("Authorization", owner);
    expect(r.status).toBe(409);
  });
});
