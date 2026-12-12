import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import { PLATFORMS } from "../../core/db/enums.js";
import { countValidator, moneyValidator } from "../../core/db/fields.js";

export const REQUIREMENT_TYPES = ["SPOKEN", "VISUAL", "ON_SCREEN_TEXT", "DISCOUNT_CODE", "HASHTAG", "OTHER"] as const;
export const CAMPAIGN_STATUSES = ["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"] as const;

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
  },
  { _id: false },
);

const campaignSchema = new Schema(
  {
    brandId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    festivalId: { type: Schema.Types.ObjectId, ref: "Organization", default: null },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    product: { type: String, required: true, trim: true, maxlength: 200 },
    discountCode: { type: String, trim: true, uppercase: true, maxlength: 40, default: null },
    /** Unde duce linkul scurt /r/:code. */
    targetUrl: { type: String, trim: true, maxlength: 2000, default: null },
    /** Bugetul total, în bani. */
    budget: { type: Number, required: true, validate: moneyValidator },
    /** Cost la 1000 de afișări pentru reclamele plătite, în bani. Ajustabil. */
    cpm: { type: Number, required: true, min: 1, validate: moneyValidator },
    requirements: { type: [requirementSchema], default: [] },
    deliverables: { type: [deliverableSchema], default: [] },
    status: { type: String, enum: CAMPAIGN_STATUSES, required: true, default: "ACTIVE" },
  },
  { collection: "campaigns", timestamps: true },
);

campaignSchema.index({ brandId: 1, createdAt: -1 });
campaignSchema.index({ festivalId: 1 });
campaignSchema.index({ "deliverables.creatorId": 1 });

campaignSchema.path("requirements").validate((reqs: { id: string }[]) => {
  return new Set(reqs.map((r) => r.id)).size === reqs.length;
}, "Fiecare cerință trebuie să aibă un id unic.");

campaignSchema.path("deliverables").validate((items: { creatorId: unknown }[]) => {
  return new Set(items.map((d) => String(d.creatorId))).size === items.length;
}, "Un influencer apare o singură dată în campanie.");

export type Campaign = InferSchemaType<typeof campaignSchema>;
export type CampaignDocument = HydratedDocument<Campaign>;
export const CampaignModel = model("Campaign", campaignSchema);
