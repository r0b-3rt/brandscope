import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import { PLATFORMS } from "../../core/db/enums.js";
import { countValidator, moneyValidator } from "../../core/db/fields.js";

export const REQUIREMENT_TYPES = ["SPOKEN", "VISUAL", "ON_SCREEN_TEXT", "DISCOUNT_CODE", "HASHTAG", "OTHER"] as const;

/**
 * Viața unei campanii:
 * DRAFT (doar sponsorul o vede, se poate edita) → ACTIVE (invitațiile pleacă) → COMPLETED (după `endsAt`),
 * sau CANCELLED (sponsorul o oprește, din DRAFT sau ACTIVE).
 */
export const CAMPAIGN_STATUSES = ["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

/**
 * Viața unei invitații (un livrabil per influencer). Doar brandul face campanii și invită;
 * influencerul doar acceptă sau refuză.
 * - DRAFT: livrabil într-o campanie nepublicată; influencerul nu știe încă de el.
 * - INVITED → ACCEPTED | DECLINED (răspunsul influencerului)
 *           → EXPIRED (n-a răspuns până la `expiresAt`)
 *           → REVOKED (sponsorul a retras invitația sau a anulat campania înainte de răspuns)
 * Clipuri se pot urca doar după ACCEPTED. După DECLINED / EXPIRED / REVOKED sponsorul poate trimite o ofertă nouă.
 */
export const DELIVERABLE_STATUSES = ["DRAFT", "INVITED", "ACCEPTED", "DECLINED", "EXPIRED", "REVOKED"] as const;
export type DeliverableStatus = (typeof DELIVERABLE_STATUSES)[number];

/** Livrabilele în care influencerul e (sau poate deveni) implicat: țin bugetul rezervat. */
export const RESERVING_STATUSES: readonly DeliverableStatus[] = ["DRAFT", "INVITED", "ACCEPTED"];
/** Se poate trimite o ofertă nouă aceluiași influencer. */
export const REINVITABLE_STATUSES: readonly DeliverableStatus[] = ["DECLINED", "EXPIRED", "REVOKED"];

/** Livrabilele salvate înainte de invitații nu au status: erau deja acceptate. */
export function deliverableStatus(deliverable: { status?: DeliverableStatus | null }): DeliverableStatus {
  return deliverable.status ?? "ACCEPTED";
}

export const DELIVERABLE_EVENTS = [
  "INVITED", "REINVITED", "ACCEPTED", "DECLINED", "EXPIRED", "REVOKED", "COMPLETED",
] as const;

/** Istoricul unei invitații (cine a făcut ce și când), pentru afișare și pentru audit. */
const deliverableEventSchema = new Schema(
  {
    type: { type: String, enum: DELIVERABLE_EVENTS, required: true },
    at: { type: Date, required: true },
    by: { type: String, enum: ["BRAND", "CREATOR", "SYSTEM"], required: true },
    reason: { type: String, trim: true, maxlength: 500, default: null },
    /** Pentru INVITED / REINVITED: onorariul și termenul oferite atunci. */
    fee: { type: Number, default: null },
    deadline: { type: Date, default: null },
  },
  { _id: false },
);

const requirementSchema = new Schema(
  {
    /** Id stabil (ex: "r1"), folosit în analiza AI ca să lege rezultatul de cerință. */
    id: { type: String, required: true, trim: true, maxlength: 40 },
    text: { type: String, required: true, trim: true, maxlength: 500 },
    type: { type: String, enum: REQUIREMENT_TYPES, required: true, default: "OTHER" },
  },
  { _id: false },
);

const slotSchema = new Schema(
  {
    platform: { type: String, enum: PLATFORMS, required: true },
    count: { type: Number, required: true, min: 1, validate: countValidator },
  },
  { _id: false },
);

const deliverableSchema = new Schema(
  {
    creatorId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    slots: {
      type: [slotSchema],
      validate: { validator: (v: unknown[]) => v.length > 0, message: "Adaugă cel puțin un loc de video." },
    },
    deadline: { type: Date, required: true },
    /** Onorariul influencerului, în bani. */
    fee: { type: Number, required: true, validate: moneyValidator },
    expectedViews: { type: Number, required: true, min: 1, validate: countValidator },
    // Serviciul setează mereu statusul explicit (DRAFT sau INVITED); implicitul e doar pentru inserări directe.
    status: { type: String, enum: DELIVERABLE_STATUSES, required: true, default: "INVITED" },
    invitedAt: { type: Date, default: null },
    /** Până când poate răspunde influencerul. După, invitația devine EXPIRED. */
    expiresAt: { type: Date, default: null },
    /** Când a acceptat sau a refuzat. */
    respondedAt: { type: Date, default: null },
    declineReason: { type: String, trim: true, maxlength: 500, default: null },
    /**
     * Când au fost postate toate clipurile cerute. Onorariul (`fee`) se socotește câștigat la această dată
     * (pentru „câștiguri în ultimele 30 de zile”).
     */
    completedAt: { type: Date, default: null },
    history: { type: [deliverableEventSchema], default: [] },
  },
  { _id: false },
);

const campaignSchema = new Schema(
  {
    brandId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    festivalId: { type: Schema.Types.ObjectId, ref: "Organization", default: null },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    product: { type: String, required: true, trim: true, maxlength: 200 },
    /** Detalii libere pentru influencer (ton, idei, ce să evite). */
    description: { type: String, trim: true, maxlength: 4000, default: null },
    /** Perioada campaniei (calendarul influencerului). `endsAt` = când se termină campania. */
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    discountCode: { type: String, trim: true, uppercase: true, maxlength: 40, default: null },
    /** Unde duce linkul scurt /r/:code. */
    targetUrl: { type: String, trim: true, maxlength: 2000, default: null },
    /** Bugetul total, în bani. Acoperă onorariile livrabilelor DRAFT / INVITED / ACCEPTED. */
    budget: { type: Number, required: true, validate: moneyValidator },
    /** Cost la 1000 de afișări pentru reclamele plătite, în bani. Ajustabil. */
    cpm: { type: Number, required: true, min: 1, validate: moneyValidator },
    requirements: { type: [requirementSchema], default: [] },
    deliverables: { type: [deliverableSchema], default: [] },
    // Serviciul setează mereu statusul explicit; implicitul păstrează comportamentul inserărilor directe.
    status: { type: String, enum: CAMPAIGN_STATUSES, required: true, default: "ACTIVE" },
    publishedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, trim: true, maxlength: 500, default: null },
  },
  { collection: "campaigns", timestamps: true },
);

campaignSchema.index({ brandId: 1, createdAt: -1 });
campaignSchema.index({ festivalId: 1 });
campaignSchema.index({ "deliverables.creatorId": 1, endsAt: 1 });
// Pentru jobul care expiră invitațiile și închide campaniile terminate.
campaignSchema.index({ status: 1, "deliverables.status": 1, "deliverables.expiresAt": 1 });
campaignSchema.index({ status: 1, endsAt: 1 });

campaignSchema.path("endsAt").validate(function (this: { startsAt?: Date | null }, endsAt: Date | null) {
  return !endsAt || !this.startsAt || endsAt >= this.startsAt;
}, "Data de final a campaniei trebuie să fie după data de început.");

campaignSchema.path("requirements").validate((reqs: { id: string }[]) => {
  return new Set(reqs.map((r) => r.id)).size === reqs.length;
}, "Fiecare cerință trebuie să aibă un id unic.");

campaignSchema.path("deliverables").validate((items: { creatorId: unknown }[]) => {
  return new Set(items.map((d) => String(d.creatorId))).size === items.length;
}, "Un influencer apare o singură dată în campanie.");

export type Campaign = InferSchemaType<typeof campaignSchema>;
export type CampaignDocument = HydratedDocument<Campaign>;
export type Deliverable = Campaign["deliverables"][number];
export const CampaignModel = model("Campaign", campaignSchema);
