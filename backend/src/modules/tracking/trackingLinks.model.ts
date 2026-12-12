import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import { DATA_SOURCES } from "../../core/db/enums.js";
import { countValidator } from "../../core/db/fields.js";

/** Link scurt /r/:code. Redirecționează doar spre targetUrl salvat aici. */
const trackingLinkSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, trim: true, match: /^[A-Za-z0-9_-]{4,32}$/ },
    campaignId: { type: Schema.Types.ObjectId, ref: "Campaign", required: true },
    creatorId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    targetUrl: { type: String, required: true, maxlength: 2000, match: /^https?:\/\// },
    discountCode: { type: String, trim: true, uppercase: true, default: null },
    source: { type: String, enum: DATA_SOURCES, default: "REAL" },
    clicks: { type: Number, required: true, default: 0, validate: countValidator },
  },
  { collection: "trackingLinks", timestamps: true },
);

trackingLinkSchema.index({ campaignId: 1, creatorId: 1 });

export type TrackingLink = InferSchemaType<typeof trackingLinkSchema>;
export type TrackingLinkDocument = HydratedDocument<TrackingLink>;
export const TrackingLinkModel = model("TrackingLink", trackingLinkSchema);
