import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.js";
import type { OrganizationType } from "../../src/core/db/enums.js";
import { signSession } from "../../src/core/utils/jwt.js";
import { sendCampaignInvitationEmail, sendCampaignUpdateEmail } from "../../src/integrations/email/mailer.js";
import { CampaignModel, MembershipModel, OrganizationModel, UserModel } from "../../src/models/index.js";
import { CAMPAIGN_FORM } from "../../src/modules/campaigns/campaignForm.js";
import { runCampaignSweep } from "../../src/modules/campaigns/campaignLifecycle.service.js";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";

vi.mock("../../src/integrations/email/mailer.js", () => ({
  smtpConfigured: false,
  sendInBackground: (task: Promise<void>) => void task.catch(() => undefined),
  sendCampaignInvitationEmail: vi.fn(async () => undefined),
  sendCampaignUpdateEmail: vi.fn(async () => undefined),
}));

const available = await mongoAvailable();
const app = createApp();
const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

async function account(type: OrganizationType, name: string) {
  const org = await OrganizationModel.create({ type, name });
  const user = await UserModel.create({ email: `${name}@ciclu.ro`, passwordHash: "test", emailVerified: true });
  await MembershipModel.create({ userId: user._id, organizationId: org._id, role: "OWNER" });
  return {
    id: String(org._id), email: user.email,
    authorization: `Bearer ${signSession({ sub: String(user._id), org: String(org._id) })}`,
  };
}
type Account = Awaited<ReturnType<typeof account>>;

const deliverable = (creatorId: string, fee = 10_000) => ({
  creatorId, slots: [{ platform: "TIKTOK", count: 1 }], deadline: inDays(10), fee, expectedViews: 5_000,
});

describe.runIf(available)("viața unei campanii", () => {
  let brand: Account;
  let iulia: Account;
  let maria: Account;
  let tudor: Account;
  const as = (who: Account) => ({
    get: (path: string) => request(app).get(path).set("Authorization", who.authorization),
    post: (path: string, body: object = {}) => request(app).post(path).set("Authorization", who.authorization).send(body),
    patch: (path: string, body: object) => request(app).patch(path).set("Authorization", who.authorization).send(body),
    delete: (path: string, body: object = {}) => request(app).delete(path).set("Authorization", who.authorization).send(body),
  });

  beforeAll(async () => {
    await connectTestDb("campaign-lifecycle");
    [brand, iulia, maria, tudor] = await Promise.all([
      account("BRAND", "brand"), account("CREATOR", "iulia"), account("CREATOR", "maria"), account("CREATOR", "tudor"),
    ]);
  });
  afterAll(() => dropTestDb());
  beforeEach(() => vi.clearAllMocks());

  const body = (title: string, extra: object = {}) => ({
    title, product: "Cartofi", budget: 30_000, cpm: 2_500, discountCode: "test10",
    description: "Ton vesel, fără înjurături.", requirements: [{ text: "Arată codul", type: "DISCOUNT_CODE" }],
    deliverables: [deliverable(iulia.id), deliverable(maria.id)], ...extra,
  });

  it("formularul: aceleași id-uri pentru sponsor, influencer, cereri și răspunsuri", async () => {
    const forBrand = await as(brand).get("/api/sponsor/campaigns/form");
    const forCreator = await as(iulia).get("/api/influencer/campaigns/form");
    expect(forBrand.status).toBe(200);
    expect(forCreator.body).toEqual(forBrand.body);
    const ids = CAMPAIGN_FORM.sections.flatMap((s) => s.fields.map((f) => f.id));
    expect(ids).toEqual(["title", "product", "description", "festivalId", "startsAt", "endsAt", "discountCode",
      "targetUrl", "budget", "cpm", "requirements", "deliverables"]);

    const created = await as(brand).post("/api/sponsor/campaigns", body("Formular", { publish: false }));
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    for (const id of ids) expect(created.body.data).toHaveProperty(id);
    const deliverableIds = CAMPAIGN_FORM.sections.at(-1)!.fields[0]!.itemFields!.map((f) => f.id);
    for (const id of deliverableIds) expect(created.body.data.deliverables[0]).toHaveProperty(id);
    // Eroarea arată spre câmpul din formular.
    const bad = await as(brand).post("/api/sponsor/campaigns", body("Greșită", {
      deliverables: [{ ...deliverable(iulia.id), fee: 1.5 }],
    }));
    expect(bad.body.error.details[0].path).toBe("deliverables.0.fee");
  });

  it("ciorna: invizibilă pentru influenceri, editabilă complet, apoi publicată cu invitații pe email", async () => {
    const created = await as(brand).post("/api/sponsor/campaigns", body("Ciornă", { publish: false }));
    const id = created.body.data.id;
    expect(created.body.data).toMatchObject({
      status: "DRAFT", publishedAt: null,
      permissions: { actions: ["EDIT", "PUBLISH", "INVITE", "CANCEL"], editableFields: expect.arrayContaining(["title", "deliverables"]) },
    });
    expect(created.body.data.deliverables.map((d: { status: string }) => d.status)).toEqual(["DRAFT", "DRAFT"]);
    expect(sendCampaignInvitationEmail).not.toHaveBeenCalled();
    expect((await as(iulia).get(`/api/influencer/campaigns/${id}`)).status).toBe(404);
    expect((await as(iulia).get("/api/influencer/campaigns")).body.data.map((c: { id: string }) => c.id)).not.toContain(id);

    // Editare completă cât e ciornă: titlu nou, Tudor în loc de Maria.
    const edited = await as(brand).patch(`/api/sponsor/campaigns/${id}`, {
      title: "Ciornă editată", deliverables: [deliverable(iulia.id), deliverable(tudor.id)],
    });
    expect(edited.status, JSON.stringify(edited.body)).toBe(200);
    expect(edited.body.data.deliverables.map((d: { creatorId: string }) => d.creatorId)).toEqual([iulia.id, tudor.id]);
    // Invitare și scoatere din ciornă.
    expect((await as(brand).post(`/api/sponsor/campaigns/${id}/invitations`, deliverable(maria.id))).status).toBe(201);
    const removed = await as(brand).delete(`/api/sponsor/campaigns/${id}/invitations/${maria.id}`);
    expect(removed.body.data.deliverables).toHaveLength(2);

    const published = await as(brand).post(`/api/sponsor/campaigns/${id}/publish`);
    expect(published.status).toBe(200);
    expect(published.body.data).toMatchObject({ status: "ACTIVE", publishedAt: expect.any(String) });
    for (const d of published.body.data.deliverables) {
      expect(d).toMatchObject({ status: "INVITED", invitedAt: expect.any(String), actions: ["REVOKE"] });
      expect(new Date(d.expiresAt) <= new Date(d.deadline)).toBe(true);
      expect(d.history).toEqual([expect.objectContaining({ type: "INVITED", by: "BRAND", fee: 10_000 })]);
    }
    await vi.waitFor(() => expect(sendCampaignInvitationEmail).toHaveBeenCalledTimes(2));
    expect(vi.mocked(sendCampaignInvitationEmail).mock.calls.map(([to]) => to).sort()).toEqual([iulia.email, tudor.email].sort());
    // Publicarea repetată nu trimite din nou.
    expect((await as(brand).post(`/api/sponsor/campaigns/${id}/publish`)).status).toBe(200);
    expect(sendCampaignInvitationEmail).toHaveBeenCalledTimes(2);

    // Influencerul vede aceleași chei, cu acțiunile lui.
    const seen = await as(iulia).get(`/api/influencer/campaigns/${id}`);
    expect(Object.keys(seen.body.data)).toEqual(Object.keys(published.body.data));
    expect(Object.keys(seen.body.data.deliverables[0])).toEqual(Object.keys(published.body.data.deliverables[0]));
    expect(seen.body.data).toMatchObject({
      title: "Ciornă editată", description: "Ton vesel, fără înjurături.", discountCode: "TEST10",
      budget: null, cpm: null, permissions: { actions: [], editableFields: [] },
      deliverables: [{ creatorId: iulia.id, fee: 10_000, actions: ["ACCEPT", "DECLINE"] }],
    });
  });

  it("după publicare termenii nu se schimbă: doar bugetul crește, finalul se prelungește, CPM-ul se ajustează", async () => {
    const created = await as(brand).post("/api/sponsor/campaigns", body("Activă", { endsAt: inDays(20) }));
    const id = created.body.data.id;
    const title = await as(brand).patch(`/api/sponsor/campaigns/${id}`, { title: "Alt titlu" });
    expect(title.status).toBe(400);
    expect(title.body.error.details).toEqual([expect.objectContaining({ path: "title" })]);
    expect((await as(brand).patch(`/api/sponsor/campaigns/${id}`, { budget: 10_000 })).body.error.details[0].path).toBe("budget");
    expect((await as(brand).patch(`/api/sponsor/campaigns/${id}`, { endsAt: inDays(15) })).body.error.details[0].path).toBe("endsAt");
    const ok = await as(brand).patch(`/api/sponsor/campaigns/${id}`, { budget: 50_000, endsAt: inDays(25), cpm: 3_000 });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.data).toMatchObject({ budget: 50_000, cpm: 3_000, summary: { reservedBudget: 20_000, remainingBudget: 30_000 } });
  });

  it("invitații: buget acoperit, refuz cu email la brand, ofertă nouă, acceptare cu link scurt", async () => {
    const created = await as(brand).post("/api/sponsor/campaigns", body("Invitații", { budget: 20_000 }));
    const id = created.body.data.id;
    const path = `/api/sponsor/campaigns/${id}`;

    // Bugetul e ocupat de cele două invitații.
    const noBudget = await as(brand).post(`${path}/invitations`, deliverable(tudor.id));
    expect(noBudget.status).toBe(400);
    expect(noBudget.body.error.details[0].path).toBe("fee");
    expect((await as(brand).post(`${path}/invitations`, deliverable(iulia.id))).status).toBe(409);

    // Maria refuză → brandul primește email → bugetul se eliberează → oferta nouă pentru Maria.
    const declined = await as(maria).post(`/api/influencer/campaigns/${id}/decline`, { reason: "Nu am timp." });
    expect(declined.body.data.deliverables[0]).toMatchObject({ status: "DECLINED", declineReason: "Nu am timp.", actions: [] });
    await vi.waitFor(() => expect(sendCampaignUpdateEmail).toHaveBeenCalledWith(brand.email, expect.objectContaining({
      heading: "maria a refuzat invitația",
    })));
    const reinvited = await as(brand).post(`${path}/invitations`, deliverable(maria.id, 9_000));
    expect(reinvited.status, JSON.stringify(reinvited.body)).toBe(201);
    const mariaOffer = reinvited.body.data.deliverables.find((d: { creatorId: string }) => d.creatorId === maria.id);
    expect(mariaOffer).toMatchObject({ status: "INVITED", fee: 9_000, declineReason: null });
    expect(mariaOffer.history.map((e: { type: string }) => e.type)).toEqual(["INVITED", "DECLINED", "REINVITED"]);

    const accepted = await as(iulia).post(`/api/influencer/campaigns/${id}/accept`);
    expect(accepted.body.data.deliverables[0]).toMatchObject({ status: "ACCEPTED", actions: ["UPLOAD"], trackingLink: expect.any(Object) });
    // Acceptarea nu se retrage; nici nu se poate schimba în refuz.
    expect((await as(brand).delete(`${path}/invitations/${iulia.id}`)).status).toBe(409);
    expect((await as(iulia).post(`/api/influencer/campaigns/${id}/decline`)).status).toBe(409);

    // Retragerea unei invitații fără răspuns.
    const revoked = await as(brand).delete(`${path}/invitations/${maria.id}`, { reason: "Am ales pe altcineva." });
    expect(revoked.body.data.deliverables.find((d: { creatorId: string }) => d.creatorId === maria.id))
      .toMatchObject({ status: "REVOKED", actions: ["REINVITE"] });
    const late = await as(maria).post(`/api/influencer/campaigns/${id}/accept`);
    expect(late.status).toBe(409);
    expect(late.body.error.message).toBe("Invitația a fost retrasă.");

    const dashboard = (await as(brand).get("/api/sponsor/dashboard")).body.data;
    expect(dashboard.influencerCount).toBe(1);
  });

  it("expirare: invitația fără răspuns expiră, iar campania se încheie la endsAt", async () => {
    const created = await as(brand).post("/api/sponsor/campaigns", body("Expiră", { endsAt: inDays(12) }));
    const id = created.body.data.id;
    await CampaignModel.updateOne({ _id: id }, { $set: { "deliverables.0.expiresAt": new Date(Date.now() - 1000) } });

    const late = await as(iulia).post(`/api/influencer/campaigns/${id}/accept`);
    expect(late.status).toBe(409);
    expect(late.body.error.message).toBe("Invitația a expirat.");
    const after = (await as(brand).get(`/api/sponsor/campaigns/${id}`)).body.data;
    expect(after.deliverables[0]).toMatchObject({ status: "EXPIRED", actions: ["REINVITE"] });
    expect(after.deliverables[0].history.at(-1)).toMatchObject({ type: "EXPIRED", by: "SYSTEM" });
    expect(after.deliverables[1].status).toBe("INVITED");

    // Jobul: după endsAt campania se încheie, iar invitația rămasă expiră.
    const result = await runCampaignSweep(new Date(Date.now() + 13 * DAY));
    expect(result.completed).toBeGreaterThanOrEqual(1);
    const ended = (await as(brand).get(`/api/sponsor/campaigns/${id}`)).body.data;
    expect(ended).toMatchObject({ status: "COMPLETED", completedAt: expect.any(String), permissions: { actions: [] } });
    expect(ended.deliverables.map((d: { status: string }) => d.status)).toEqual(["EXPIRED", "EXPIRED"]);
  });

  it("anulare: invitațiile se retrag, influencerii primesc email, campania nu se mai editează", async () => {
    const created = await as(brand).post("/api/sponsor/campaigns", body("Anulată"));
    const id = created.body.data.id;
    await as(iulia).post(`/api/influencer/campaigns/${id}/accept`);
    vi.clearAllMocks();

    const cancelled = await as(brand).post(`/api/sponsor/campaigns/${id}/cancel`, { reason: "Buget tăiat." });
    expect(cancelled.body.data).toMatchObject({ status: "CANCELLED", cancelReason: "Buget tăiat.", permissions: { actions: [] } });
    expect(cancelled.body.data.deliverables.map((d: { status: string }) => d.status)).toEqual(["ACCEPTED", "REVOKED"]);
    await vi.waitFor(() => expect(sendCampaignUpdateEmail).toHaveBeenCalledTimes(2));
    expect((await as(brand).post(`/api/sponsor/campaigns/${id}/cancel`)).status).toBe(200);
    expect((await as(brand).patch(`/api/sponsor/campaigns/${id}`, { budget: 99_000 })).status).toBe(400);
    expect((await as(brand).post(`/api/sponsor/campaigns/${id}/invitations`, deliverable(tudor.id))).status).toBe(409);
    expect((await as(maria).post(`/api/influencer/campaigns/${id}/accept`)).status).toBe(409);
  });

  it("influencerul își filtrează campaniile după răspuns", async () => {
    const pending = await as(tudor).get("/api/influencer/campaigns?invitation=INVITED");
    expect(pending.status).toBe(200);
    for (const campaign of pending.body.data) expect(campaign.deliverables[0].status).toBe("INVITED");
    const accepted = await as(iulia).get("/api/influencer/campaigns?invitation=ACCEPTED");
    expect(accepted.body.data.length).toBeGreaterThan(0);
    for (const campaign of accepted.body.data) expect(campaign.deliverables[0].status).toBe("ACCEPTED");
  });
});
