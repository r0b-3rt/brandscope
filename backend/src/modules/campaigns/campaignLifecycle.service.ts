import { randomUUID } from "node:crypto";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { TIMEZONE } from "../../config/constants.js";
import { conflict, notFound, validationError } from "../../core/errors/httpErrors.js";
import {
  sendCampaignInvitationEmail, sendCampaignUpdateEmail, sendInBackground,
} from "../../integrations/email/mailer.js";
import { MembershipModel } from "../organizations/memberships.model.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { SubmissionModel } from "../submissions/submissions.model.js";
import { ensureTrackingLink } from "../tracking/trackingLinks.service.js";
import { UserModel } from "../users/users.model.js";
import { editableFields } from "./campaignForm.js";
import {
  type Campaign, CampaignModel, type CampaignStatus, type Deliverable, type DeliverableStatus,
  REINVITABLE_STATUSES, RESERVING_STATUSES, deliverableStatus,
} from "./campaigns.model.js";
import type { CreateCampaignInput, DeliverableInput, UpdateCampaignInput } from "./campaigns.schema.js";
import { getCampaign } from "./campaigns.service.js";

const HOUR = 60 * 60 * 1000;
/** Cât are influencerul ca să răspundă (dar niciodată după termenul clipurilor). */
export const INVITATION_TTL_HOURS = 72;

type Actor = "BRAND" | "CREATOR" | "SYSTEM";
type Event = Deliverable["history"][number];

const brandView = (brandId: string) => ({ role: "BRAND" as const, organizationId: brandId });
const creatorView = (creatorId: string) => ({ role: "CREATOR" as const, organizationId: creatorId });

function event(type: Event["type"], by: Actor, extra: Partial<Event> = {}): Event {
  return { type, at: new Date(), by, reason: null, fee: null, deadline: null, ...extra } as Event;
}

export function invitationExpiry(deadline: Date, now = new Date()): Date {
  return new Date(Math.min(now.getTime() + INVITATION_TTL_HOURS * HOUR, deadline.getTime()));
}

/** Suma onorariilor care țin bugetul ocupat (ciorne, invitații fără răspuns, acceptări). */
function reservedBudget(deliverables: Pick<Deliverable, "fee" | "status" | "creatorId">[], exceptCreator?: string) {
  return deliverables
    .filter((d) => RESERVING_STATUSES.includes(deliverableStatus(d)) && String(d.creatorId) !== exceptCreator)
    .reduce((sum, d) => sum + d.fee, 0);
}

async function loadOwnCampaign(id: string, brandId: string) {
  const campaign = await CampaignModel.findOne({ _id: id, brandId }).lean();
  if (!campaign) throw notFound("Campania nu există.");
  return campaign;
}

async function assertCreators(creatorIds: string[], path = "deliverables") {
  const unique = [...new Set(creatorIds)];
  const count = await OrganizationModel.countDocuments({ _id: { $in: unique }, type: "CREATOR" });
  if (count !== unique.length) throw validationError([{ path, message: "Unul dintre influencerii selectați nu există." }]);
}

async function assertFestival(festivalId: string | null | undefined) {
  if (festivalId && !(await OrganizationModel.exists({ _id: festivalId, type: "FESTIVAL" }))) {
    throw validationError([{ path: "festivalId", message: "Festivalul selectat nu există." }]);
  }
}

function assertFutureDeadline(deadline: Date, path: string, now = new Date()) {
  if (deadline <= now) throw validationError([{ path, message: "Termenul trebuie să fie în viitor." }]);
}

function draftDeliverable(input: DeliverableInput) {
  return { ...input, status: "DRAFT" as const, invitedAt: null, expiresAt: null, respondedAt: null,
    declineReason: null, completedAt: null, history: [] };
}

function invitedFields(input: Pick<DeliverableInput, "deadline" | "fee">, now: Date) {
  return { status: "INVITED" as const, invitedAt: now, expiresAt: invitationExpiry(input.deadline, now),
    respondedAt: null, declineReason: null, completedAt: null };
}

// ---------- Creare și editare (sponsor) ----------

/** Campanie nouă: ca ciornă (`publish: false`) sau publicată direct (invitațiile pleacă imediat). */
export async function createCampaign(brandId: string, input: CreateCampaignInput) {
  const { publish, ...fields } = input;
  await Promise.all([assertCreators(fields.deliverables.map((d) => d.creatorId)), assertFestival(fields.festivalId)]);
  const campaign = await CampaignModel.create({
    ...fields,
    brandId,
    status: "DRAFT",
    requirements: fields.requirements.map((r) => ({ ...r, id: r.id ?? randomUUID() })),
    deliverables: fields.deliverables.map(draftDeliverable),
  });
  if (publish) return publishCampaign(String(campaign._id), brandId);
  return getCampaign(String(campaign._id), brandView(brandId));
}

/**
 * Editare. Ciorna se poate schimba complet. După publicare termenii acceptați nu se mai schimbă:
 * se pot doar mări bugetul, prelungi `endsAt` și ajusta CPM-ul. Campaniile încheiate sau anulate nu se editează.
 */
export async function updateCampaign(id: string, brandId: string, input: UpdateCampaignInput) {
  const campaign = await loadOwnCampaign(id, brandId);
  const allowed = editableFields(campaign.status);
  const blocked = Object.keys(input).filter((key) => !allowed.includes(key));
  if (blocked.length) {
    throw validationError(
      blocked.map((path) => ({ path, message: campaign.status === "DRAFT"
        ? "Câmpul nu se poate schimba."
        : "Campania e publicată: câmpul nu se mai poate schimba." })),
      allowed.length ? "Unele câmpuri nu se mai pot schimba în starea actuală a campaniei." : "Campania nu se mai poate edita.",
    );
  }

  const set: Record<string, unknown> = { ...input };
  if (input.festivalId !== undefined) await assertFestival(input.festivalId);
  if (input.deliverables) {
    await assertCreators(input.deliverables.map((d) => d.creatorId));
    set.deliverables = input.deliverables.map(draftDeliverable);
  }
  if (input.requirements) set.requirements = input.requirements.map((r) => ({ ...r, id: r.id ?? randomUUID() }));

  const budget = input.budget ?? campaign.budget;
  const deliverables = (set.deliverables as Deliverable[] | undefined) ?? campaign.deliverables;
  if (reservedBudget(deliverables) > budget) {
    throw validationError([{ path: "budget", message: "Bugetul trebuie să acopere onorariile influencerilor." }]);
  }
  const startsAt = input.startsAt !== undefined ? input.startsAt : campaign.startsAt;
  const endsAt = input.endsAt !== undefined ? input.endsAt : campaign.endsAt;
  if (startsAt && endsAt && endsAt < startsAt) {
    throw validationError([{ path: "endsAt", message: "Campania trebuie să se termine după ce începe." }]);
  }
  if (campaign.status === "ACTIVE") {
    if (input.budget !== undefined && input.budget < campaign.budget) {
      throw validationError([{ path: "budget", message: "Cât campania e activă, bugetul se poate doar mări." }]);
    }
    if (input.endsAt !== undefined && (!input.endsAt || (campaign.endsAt && input.endsAt < campaign.endsAt))) {
      throw validationError([{ path: "endsAt", message: "Cât campania e activă, finalul se poate doar prelungi." }]);
    }
  }

  const updated = await CampaignModel.updateOne(
    { _id: id, brandId, status: campaign.status, updatedAt: campaign.updatedAt },
    { $set: set },
    { runValidators: true },
  );
  if (!updated.modifiedCount && !updated.matchedCount) throw conflict("Campania s-a schimbat între timp. Reîncarcă pagina.");
  return getCampaign(id, brandView(brandId));
}

/** DRAFT → ACTIVE: invitațiile pleacă (email la fiecare influencer). Repetarea nu face nimic. */
export async function publishCampaign(id: string, brandId: string) {
  const campaign = await loadOwnCampaign(id, brandId);
  if (campaign.status !== "DRAFT") {
    if (campaign.status === "ACTIVE") return getCampaign(id, brandView(brandId));
    throw conflict("Doar o ciornă se poate publica.");
  }
  const drafts = campaign.deliverables.filter((d) => deliverableStatus(d) === "DRAFT");
  if (!drafts.length) throw validationError([{ path: "deliverables", message: "Alege cel puțin un influencer." }]);
  const now = new Date();
  drafts.forEach((d, index) => assertFutureDeadline(d.deadline, `deliverables.${index}.deadline`, now));
  if (reservedBudget(campaign.deliverables) > campaign.budget) {
    throw validationError([{ path: "budget", message: "Bugetul trebuie să acopere onorariile influencerilor." }]);
  }

  const deliverables = campaign.deliverables.map((d) => deliverableStatus(d) !== "DRAFT" ? d : {
    ...d, ...invitedFields(d, now), history: [...(d.history ?? []), event("INVITED", "BRAND", { fee: d.fee, deadline: d.deadline })],
  });
  const lastDeadline = new Date(Math.max(...deliverables.map((d) => d.deadline.getTime())));
  const result = await CampaignModel.updateOne({ _id: id, brandId, status: "DRAFT" }, { $set: {
    status: "ACTIVE",
    publishedAt: now,
    startsAt: campaign.startsAt ?? now,
    endsAt: campaign.endsAt ?? lastDeadline,
    deliverables,
  } }, { runValidators: true });
  if (result.modifiedCount) {
    for (const d of drafts) notifyInvitation({ ...campaign, deliverables }, String(d.creatorId));
  }
  return getCampaign(id, brandView(brandId));
}

/**
 * Invită un influencer într-o campanie existentă. În ciornă îl adaugă în listă; în campania activă
 * trimite invitația. Dacă influencerul a refuzat, a lăsat invitația să expire sau i-a fost retrasă,
 * primește o ofertă nouă cu termenii trimiși acum.
 */
export async function inviteCreator(id: string, brandId: string, input: DeliverableInput) {
  const campaign = await loadOwnCampaign(id, brandId);
  if (campaign.status !== "DRAFT" && campaign.status !== "ACTIVE") throw conflict("Campania nu mai acceptă invitații.");
  await assertCreators([input.creatorId], "creatorId");
  if (campaign.status === "ACTIVE") assertFutureDeadline(input.deadline, "deadline");
  if (reservedBudget(campaign.deliverables, input.creatorId) + input.fee > campaign.budget) {
    throw validationError([{ path: "fee", message: "Bugetul campaniei nu acoperă acest onorariu. Mărește bugetul." }]);
  }

  const existing = campaign.deliverables.find((d) => String(d.creatorId) === input.creatorId);
  const now = new Date();
  if (existing) {
    const status = deliverableStatus(existing);
    if (!REINVITABLE_STATUSES.includes(status) || campaign.status !== "ACTIVE") {
      throw conflict(status === "ACCEPTED" ? "Influencerul lucrează deja în această campanie."
        : status === "INVITED" ? "Influencerul are deja o invitație fără răspuns."
          : "Influencerul e deja în listă. Schimbă-i termenii din editarea campaniei.");
    }
    const result = await CampaignModel.updateOne(
      { _id: id, brandId, status: "ACTIVE", deliverables: { $elemMatch: { creatorId: input.creatorId, status } } },
      {
        $set: {
          "deliverables.$.slots": input.slots,
          "deliverables.$.deadline": input.deadline,
          "deliverables.$.fee": input.fee,
          "deliverables.$.expectedViews": input.expectedViews,
          ...Object.fromEntries(Object.entries(invitedFields(input, now)).map(([k, v]) => [`deliverables.$.${k}`, v])),
        },
        $push: { "deliverables.$.history": event("REINVITED", "BRAND", { fee: input.fee, deadline: input.deadline }) },
      },
      { runValidators: true },
    );
    if (!result.modifiedCount) throw conflict("Invitația s-a schimbat între timp. Reîncarcă pagina.");
  } else {
    const deliverable = campaign.status === "DRAFT" ? draftDeliverable(input) : {
      ...input, ...invitedFields(input, now),
      history: [event("INVITED", "BRAND", { fee: input.fee, deadline: input.deadline })],
    };
    const result = await CampaignModel.updateOne(
      { _id: id, brandId, status: campaign.status, "deliverables.creatorId": { $ne: input.creatorId } },
      { $push: { deliverables: deliverable } },
      { runValidators: true },
    );
    if (!result.modifiedCount) throw conflict("Campania s-a schimbat între timp. Reîncarcă pagina.");
  }
  if (campaign.status === "ACTIVE") {
    const fresh = await CampaignModel.findById(id).lean();
    if (fresh) notifyInvitation(fresh, input.creatorId);
  }
  return getCampaign(id, brandView(brandId));
}

/** Retrage o invitație fără răspuns (sau scoate influencerul dintr-o ciornă). Acceptările nu se retrag. */
export async function revokeInvitation(id: string, brandId: string, creatorId: string, reason?: string) {
  const campaign = await loadOwnCampaign(id, brandId);
  const deliverable = campaign.deliverables.find((d) => String(d.creatorId) === creatorId);
  if (!deliverable) throw notFound("Influencerul nu e în această campanie.");
  const status = deliverableStatus(deliverable);
  if (status === "REVOKED") return getCampaign(id, brandView(brandId));

  if (status === "DRAFT") {
    await CampaignModel.updateOne({ _id: id, brandId, status: "DRAFT" }, { $pull: { deliverables: { creatorId } } });
    return getCampaign(id, brandView(brandId));
  }
  if (status !== "INVITED" || campaign.status !== "ACTIVE") {
    throw conflict(status === "ACCEPTED"
      ? "Influencerul a acceptat deja; termenii acceptați nu se mai retrag. Poți anula campania."
      : "Se pot retrage doar invitațiile fără răspuns.");
  }
  const result = await CampaignModel.updateOne(
    { _id: id, brandId, status: "ACTIVE", deliverables: { $elemMatch: { creatorId, status: "INVITED" } } },
    {
      $set: { "deliverables.$.status": "REVOKED", "deliverables.$.respondedAt": null },
      $push: { "deliverables.$.history": event("REVOKED", "BRAND", { reason: reason || null }) },
    },
  );
  if (result.modifiedCount) {
    notifyCreator(campaign, creatorId, {
      heading: "Invitația a fost retrasă",
      message: `Invitația la campania „${campaign.title}” a fost retrasă de brand.${reason ? ` Motiv: ${reason}` : ""}`,
    });
  }
  return getCampaign(id, brandView(brandId));
}

/** Anulează campania (din ciornă sau activă). Invitațiile fără răspuns sunt retrase; clipurile nu se mai pot urca. */
export async function cancelCampaign(id: string, brandId: string, reason?: string) {
  const campaign = await loadOwnCampaign(id, brandId);
  if (campaign.status === "CANCELLED") return getCampaign(id, brandView(brandId));
  if (campaign.status === "COMPLETED") throw conflict("Campania s-a încheiat deja.");
  const now = new Date();
  const deliverables = campaign.deliverables.map((d) => deliverableStatus(d) !== "INVITED" ? d : {
    ...d, status: "REVOKED" as const,
    history: [...(d.history ?? []), event("REVOKED", "BRAND", { reason: "Campania a fost anulată." })],
  });
  const result = await CampaignModel.updateOne(
    { _id: id, brandId, status: campaign.status },
    { $set: { status: "CANCELLED", cancelledAt: now, cancelReason: reason || null, deliverables } },
  );
  if (result.modifiedCount && campaign.status === "ACTIVE") {
    for (const d of campaign.deliverables) {
      if (!["INVITED", "ACCEPTED"].includes(deliverableStatus(d))) continue;
      notifyCreator(campaign, String(d.creatorId), {
        heading: "Campanie anulată",
        message: `Campania „${campaign.title}” a fost anulată de brand.${reason ? ` Motiv: ${reason}` : ""}`,
      });
    }
  }
  return getCampaign(id, brandView(brandId));
}

// ---------- Răspunsul influencerului ----------

/**
 * Acceptă sau refuză invitația, o singură dată, cât campania e activă și invitația n-a expirat.
 * Actualizare atomică: două cereri simultane nu pot da două răspunsuri.
 */
export async function respondToInvitation(
  campaignId: string, creatorId: string, decision: "ACCEPTED" | "DECLINED", reason?: string,
) {
  const now = new Date();
  const result = await CampaignModel.updateOne(
    {
      _id: campaignId, status: "ACTIVE",
      deliverables: { $elemMatch: {
        creatorId, status: "INVITED", $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      } },
    },
    {
      $set: {
        "deliverables.$.status": decision,
        "deliverables.$.respondedAt": now,
        "deliverables.$.declineReason": decision === "DECLINED" ? reason || null : null,
      },
      $push: { "deliverables.$.history": event(decision, "CREATOR", { reason: decision === "DECLINED" ? reason || null : null }) },
    },
  );

  const campaign = await CampaignModel.findOne({
    _id: campaignId, status: { $ne: "DRAFT" }, "deliverables.creatorId": creatorId,
  }).lean();
  if (!campaign) throw notFound("Campania nu există.");
  const current = campaign.deliverables.find((d) => String(d.creatorId) === creatorId)!;
  const status = deliverableStatus(current);

  if (!result.modifiedCount) {
    if (status === decision) return getCampaign(campaignId, creatorView(creatorId));
    if (status === "INVITED" && current.expiresAt && current.expiresAt <= now) {
      await expireInvitations(now, campaignId);
      throw conflict("Invitația a expirat.");
    }
    if (campaign.status !== "ACTIVE") throw conflict("Campania nu mai este activă.");
    throw conflict(status === "REVOKED" ? "Invitația a fost retrasă." : status === "EXPIRED"
      ? "Invitația a expirat." : "Ai răspuns deja la această invitație.");
  }

  if (decision === "ACCEPTED") await ensureTrackingLink(campaign, current.creatorId);
  const creator = await OrganizationModel.findById(creatorId).select("name").lean();
  notifyBrand(campaign, {
    heading: `${creator?.name ?? "Influencerul"} a ${decision === "ACCEPTED" ? "acceptat" : "refuzat"} invitația`,
    message: decision === "ACCEPTED"
      ? `${creator?.name ?? "Influencerul"} a acceptat campania „${campaign.title}”. Poate începe să urce clipuri.`
      : `${creator?.name ?? "Influencerul"} a refuzat campania „${campaign.title}”.${reason ? ` Motiv: ${reason}` : ""} Poți invita pe altcineva.`,
  });
  return getCampaign(campaignId, creatorView(creatorId));
}

// ---------- Jobul de fundal ----------

/** INVITED cu `expiresAt` trecut → EXPIRED. Opțional doar pentru o campanie. */
export async function expireInvitations(now = new Date(), campaignId?: string): Promise<number> {
  const result = await CampaignModel.updateMany(
    { ...(campaignId ? { _id: campaignId } : {}), status: { $in: ["ACTIVE", "COMPLETED"] },
      deliverables: { $elemMatch: { status: "INVITED", expiresAt: { $lte: now } } } },
    {
      $set: { "deliverables.$[late].status": "EXPIRED" },
      $push: { "deliverables.$[late].history": { type: "EXPIRED", at: now, by: "SYSTEM", reason: null, fee: null, deadline: null } },
    },
    { arrayFilters: [{ "late.status": "INVITED", "late.expiresAt": { $lte: now } }] },
  );
  return result.modifiedCount;
}

/** Campaniile active cu `endsAt` trecut → COMPLETED; invitațiile rămase fără răspuns expiră. */
export async function completeEndedCampaigns(now = new Date()): Promise<number> {
  const ended = await CampaignModel.find({ status: "ACTIVE", endsAt: { $lte: now } }).select("_id").lean();
  let completed = 0;
  for (const { _id } of ended) {
    const result = await CampaignModel.updateOne(
      { _id, status: "ACTIVE", endsAt: { $lte: now } },
      {
        $set: { status: "COMPLETED", completedAt: now, "deliverables.$[open].status": "EXPIRED" },
        $push: { "deliverables.$[open].history": { type: "EXPIRED", at: now, by: "SYSTEM", reason: "Campania s-a încheiat.", fee: null, deadline: null } },
      },
      { arrayFilters: [{ "open.status": "INVITED" }] },
    );
    completed += result.modifiedCount;
  }
  return completed;
}

export async function runCampaignSweep(now = new Date()) {
  const expired = await expireInvitations(now);
  const completed = await completeEndedCampaigns(now);
  if (expired || completed) logger.info({ expired, completed }, "Campanii actualizate automat");
  return { expired, completed };
}

/** Pornește verificarea periodică (implicit la fiecare minut). Nu are nevoie de Redis. */
export function startCampaignLifecycle(intervalMs = 60_000) {
  let running = false;
  const tick = () => {
    if (running) return;
    running = true;
    runCampaignSweep().catch((err: Error) => logger.warn({ err: err.message }, "Verificarea campaniilor a eșuat"))
      .finally(() => { running = false; });
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  tick();
  return { close: () => clearInterval(timer) };
}

// ---------- Notificări pe email ----------

const lei = (bani: number) =>
  `${(bani / 100).toLocaleString("ro-RO", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} lei`;
const dateLabel = (date: Date) => new Intl.DateTimeFormat("ro-RO", {
  timeZone: TIMEZONE, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
}).format(date);

/** Emailurile confirmate ale membrilor unei organizații. */
async function organizationEmails(organizationId: unknown): Promise<string[]> {
  const memberships = await MembershipModel.find({ organizationId }).select("userId").lean();
  const users = await UserModel.find({ _id: { $in: memberships.map((m) => m.userId) }, emailVerified: true })
    .select("email").lean();
  return users.map((u) => u.email);
}

function notifyInvitation(campaign: Pick<Campaign, "title" | "product" | "brandId" | "deliverables"> & { _id: unknown }, creatorId: string) {
  sendInBackground((async () => {
    const deliverable = campaign.deliverables.find((d) => String(d.creatorId) === creatorId);
    if (!deliverable?.expiresAt) return;
    const [brand, creator, emails] = await Promise.all([
      OrganizationModel.findById(campaign.brandId).select("name").lean(),
      OrganizationModel.findById(creatorId).select("name").lean(),
      organizationEmails(creatorId),
    ]);
    for (const to of emails) {
      await sendCampaignInvitationEmail(to, {
        creatorName: creator?.name ?? "",
        brandName: brand?.name ?? "Un brand",
        title: campaign.title,
        product: campaign.product,
        fee: lei(deliverable.fee),
        deadline: dateLabel(deliverable.deadline),
        expiresAt: dateLabel(deliverable.expiresAt),
        link: `${env.CLIENT_URL}/influencer/campaigns/${String(campaign._id)}`,
      });
    }
  })(), "campaign-invitation");
}

function notifyCreator(campaign: { _id: unknown }, creatorId: string, mail: { heading: string; message: string }) {
  sendInBackground((async () => {
    for (const to of await organizationEmails(creatorId)) {
      await sendCampaignUpdateEmail(to, {
        ...mail, link: `${env.CLIENT_URL}/influencer/campaigns/${String(campaign._id)}`, linkLabel: "Vezi campania",
      });
    }
  })(), "campaign-creator-update");
}

function notifyBrand(campaign: { _id: unknown; brandId: unknown }, mail: { heading: string; message: string }) {
  sendInBackground((async () => {
    for (const to of await organizationEmails(campaign.brandId)) {
      await sendCampaignUpdateEmail(to, {
        ...mail, link: `${env.CLIENT_URL}/sponsor/campaigns/${String(campaign._id)}`, linkLabel: "Vezi campania",
      });
    }
  })(), "campaign-brand-update");
}

/** Pentru teste. */
export const _internal = { reservedBudget, SubmissionModel };
export type { CampaignStatus, DeliverableStatus };
