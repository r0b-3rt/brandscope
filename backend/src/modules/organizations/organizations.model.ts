import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import { ORGANIZATION_TYPES } from "../../core/db/enums.js";
import { moneyValidator } from "../../core/db/fields.js";

/** FESTIVAL, BRAND (= sponsor) sau CREATOR (= influencer). */
const organizationSchema = new Schema(
  {
    type: { type: String, enum: ORGANIZATION_TYPES, required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    niche: { type: String, trim: true, maxlength: 60, default: null },
    /** Media notelor din rapoarte (0–10). null = „fără notă”. */
    rating: { type: Number, min: 0, max: 10, default: null },
    /** Doar pentru FESTIVAL. */
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    /** Costurile festivalului, în bani (pentru profit = taxe standuri − costuri). */
    costs: { type: Number, default: 0, validate: moneyValidator },
  },
  { collection: "organizations", timestamps: true },
);

organizationSchema.index({ type: 1, niche: 1 });
organizationSchema.index({ type: 1, rating: -1 });

organizationSchema.path("endsAt").validate(function (this: { startsAt?: Date | null }, endsAt: Date | null) {
  return !endsAt || !this.startsAt || endsAt >= this.startsAt;
}, "Data de final trebuie să fie după data de început.");

export type Organization = InferSchemaType<typeof organizationSchema>;
export type OrganizationDocument = HydratedDocument<Organization>;
export const OrganizationModel = model("Organization", organizationSchema);
