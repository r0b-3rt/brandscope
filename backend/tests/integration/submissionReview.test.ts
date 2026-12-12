import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { signSession } from "../../src/core/utils/jwt.js";
import {
  CampaignModel, MembershipModel, MessageModel, OrganizationModel, SubmissionModel, UserModel,
} from "../../src/models/index.js";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";

const available = await mongoAvailable();
const app = createApp();
const sponsor = "/api/sponsor";
const influencer = "/api/influencer";

async function account(type: "BRAND" | "CREATOR", name: string) {
  const org = await OrganizationModel.create({ type, name });
  const user = await UserModel.create({ email: `${name}@test.ro`, passwordHash: "test", emailVerified: true });
  await MembershipModel.create({ userId: user._id, organizationId: org._id, role: "OWNER" });
  return { id: org._id, authorization: `Bearer ${signSession({ sub: String(user._id), org: String(org._id) })}` };
}

describe.runIf(available)("aprobări, postări și mesaje", () => {
  let brand: Awaited<ReturnType<typeof account>>;
  let foreignBrand: typeof brand;
  let creator: typeof brand;
  let secondCreator: typeof brand;
  let stranger: typeof brand;

  beforeAll(async () => {
    await connectTestDb("review");
    [brand, foreignBrand, creator, secondCreator, stranger] = await Promise.all([
      account("BRAND", "brand-review"),
      account("BRAND", "brand-strain"),
      account("CREATOR", "creator-review"),
      account("CREATOR", "creator-doi"),
      account("CREATOR", "creator-strain"),
    ]);
  });
  afterAll(() => dropTestDb());

  async function campaign(title: string, recipients = [creator.id]) {
    return await CampaignModel.create({
      title, product: "Cartofi", budget: recipients.length * 1000, cpm: 1200, brandId: brand.id,
      requirements: [{ id: "cod", type: "DISCOUNT_CODE", text: "Arată codul FINAL15" }],
      deliverables: recipients.map((creatorId) => ({
        creatorId, slots: [{ platform: "TIKTOK", count: 1 }],
        fee: 1000, expectedViews: 1000, deadline: new Date("2030-07-12T16:00:00Z"), status: "ACCEPTED",
      })),
    });
  }

  async function clip(campaignId: Types.ObjectId, version: number, status = "ANALYZED") {
    return await SubmissionModel.create({
      campaignId, creatorId: creator.id, platform: "TIKTOK", version, status,
      video: { durationSec: 10, hash: "test", path: "videos/test.mp4" },
      analysis: {
        source: status === "ANALYSIS_FAILED" ? "TEMPLATE" : "MOCK", analyzedAt: new Date(),
        requirements: [{ requirementId: "cod", passed: version > 1, second: version > 1 ? 2 : null }],
      },
    });
  }

  function post(path: string, who: typeof brand, body?: object) {
    return request(app).post(path).set("Authorization", who.authorization).send(body ?? {});
  }

  function get(path: string, who: typeof brand) {
    return request(app).get(path).set("Authorization", who.authorization);
  }

  it("trimite v1, cere modificări, aprobă v2 și salvează o singură postare", async () => {
    const ownCampaign = await campaign("Aprobare");
    const v1 = await clip(ownCampaign._id, 1);
    const readSponsor = `${sponsor}/submissions/${v1._id}`;
    const readCreator = `${influencer}/submissions/${v1._id}`;
    expect((await get(readSponsor, brand)).status).toBe(404);
    expect((await post(`${readCreator}/send`, stranger)).status).toBe(404);
    const sent = await post(`${readCreator}/send`, creator);
    expect(sent.body.data.status).toBe("SENT");
    expect((await post(`${readCreator}/send`, creator)).body.data.status).toBe("SENT");

    const detail = await get(readSponsor, brand);
    expect(detail.body.data).toMatchObject({
      status: "SENT", video: { url: `${readSponsor}/video` },
    });
    expect((await get(readSponsor, foreignBrand)).status).toBe(404);
    expect((await post(`${readSponsor}/request-changes`, foreignBrand, { message: "Modifică" })).status).toBe(404);
    expect((await post(`${readSponsor}/request-changes`, brand)).status).toBe(400);
    const changed = await post(`${readSponsor}/request-changes`, brand, { message: "Arată codul FINAL15." });
    expect(changed.body.data).toMatchObject({
      status: "CHANGES_REQUESTED",
      sponsorDecision: { decision: "CHANGES_REQUESTED", message: "Arată codul FINAL15." },
    });
    expect((await post(`${readCreator}/send`, creator)).status).toBe(409);
    expect((await get(readCreator, creator)).body.data.sponsorDecision).toEqual(changed.body.data.sponsorDecision);

    const v2 = await clip(ownCampaign._id, 2);
    const path = `${influencer}/submissions/${v2._id}`;
    const approvedPath = `${sponsor}/submissions/${v2._id}/approve`;
    const url = "https://www.tiktok.com/@creator/video/123456789?utm_source=demo";
    expect((await post(`${path}/posted`, creator, { url })).status).toBe(409);
    expect((await post(`${path}/send`, creator)).body.data.status).toBe("SENT");
    const v3 = await clip(ownCampaign._id, 3);
    expect((await post(`${influencer}/submissions/${v3._id}/send`, creator)).status).toBe(409);
    const approved = await post(approvedPath, brand);
    expect(approved.body.data.status).toBe("APPROVED");
    expect((await post(approvedPath, brand)).body.data.sponsorDecision).toEqual(approved.body.data.sponsorDecision);
    expect((await post(`${path}/posted`, creator, { url: "https://www.instagram.com/reel/abcd/" })).status).toBe(400);
    expect((await post(`${path}/posted`, creator, { url, postedAt: "2099-01-01T10:00:00Z" })).status).toBe(400);
    const [posted, retry] = await Promise.all([
      post(`${path}/posted`, creator, { url }), post(`${path}/posted`, creator, { url }),
    ]);
    expect(posted.body.data).toMatchObject({
      status: "POSTED",
      postLinks: [{ externalId: "123456789", url: "https://www.tiktok.com/@creator/video/123456789" }],
    });
    expect(retry.body.data.postLinks).toEqual(posted.body.data.postLinks);
    const creatorCampaign = await get(`${influencer}/campaigns/${ownCampaign._id}`, creator);
    expect(creatorCampaign.body.data.deliverables[0].slots[0].videos).toMatchObject([
      { id: String(v2._id), status: "POSTED" },
    ]);
  });

  it("scrie o singură decizie la cereri concurente și acceptă un clip pentru revizie manuală", async () => {
    const ownCampaign = await campaign("Decizie unică");
    const manual = await clip(ownCampaign._id, 1, "ANALYSIS_FAILED");
    const creatorPath = `${influencer}/submissions/${manual._id}`;
    const sponsorPath = `${sponsor}/submissions/${manual._id}`;
    expect((await post(`${creatorPath}/send`, creator)).body.data.status).toBe("SENT");
    const [approve, changes] = await Promise.all([
      post(`${sponsorPath}/approve`, brand), post(`${sponsorPath}/request-changes`, brand, { message: "Revizuiește." }),
    ]);
    expect([approve.status, changes.status].sort()).toEqual([200, 409]);
    const stored = await SubmissionModel.findById(manual._id);
    expect(stored?.status).toBe(stored?.sponsorDecision?.decision);
  });

  it("generează ciorne fără trimitere și distribuie un mesaj doar influencerilor alocați", async () => {
    const ownCampaign = await campaign("Mesaje", [creator.id, secondCreator.id]);
    const submission = await clip(ownCampaign._id, 1, "SENT");
    const feedback = await post(`${sponsor}/ai/draft-feedback`, brand, {
      submissionId: String(submission._id), instructions: "Poți folosi un cadru mai luminos.",
    });
    expect(feedback.body.data).toMatchObject({ source: "template", text: expect.stringContaining("FINAL15") });
    expect((await post(`${sponsor}/ai/draft-feedback`, foreignBrand, { submissionId: String(submission._id) })).status).toBe(404);
    const invite = await post(`${sponsor}/ai/draft-invite`, brand, {
      campaignId: String(ownCampaign._id), creatorId: String(secondCreator.id),
    });
    expect(invite.body.data).toMatchObject({ source: "template", text: expect.stringContaining("creator-doi") });
    expect(await MessageModel.countDocuments({ campaignId: ownCampaign._id })).toBe(0);

    const payload = {
      campaignId: String(ownCampaign._id),
      requestId: randomUUID(),
      recipientIds: [String(creator.id), String(secondCreator.id), String(creator.id)],
      text: "Mesajul editat de sponsor.",
      aiDrafted: true,
    };
    expect((await post(`${sponsor}/messages`, brand, {
      ...payload, recipientIds: [...payload.recipientIds, String(stranger.id)],
    })).status).toBe(404);
    expect(await MessageModel.countDocuments({ campaignId: ownCampaign._id })).toBe(0);
    const [first, repeated] = await Promise.all([post(`${sponsor}/messages`, brand, payload), post(`${sponsor}/messages`, brand, payload)]);
    expect(first.status).toBe(201);
    expect(repeated.body.data).toEqual(first.body.data);
    expect(first.body.data).toHaveLength(2);
    expect(await MessageModel.countDocuments({ campaignId: ownCampaign._id })).toBe(2);

    const inbox = await get(`${influencer}/messages?campaignId=${ownCampaign._id}`, creator);
    expect(inbox.body.data).toMatchObject([{ toOrgId: String(creator.id), text: payload.text, aiDrafted: true }]);
    expect((await get(`${influencer}/messages`, stranger)).body.data).toEqual([]);
    expect((await get(`${sponsor}/messages?campaignId=${ownCampaign._id}`, foreignBrand)).status).toBe(404);
    const outbound = await get(`${sponsor}/messages?campaignId=${ownCampaign._id}&limit=1`, brand);
    expect(outbound.body.meta).toMatchObject({ total: 2, pages: 2 });
  });
});
