import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import { DATA_SOURCES, PLATFORMS } from "../../core/db/enums.js";
import { countValidator } from "../../core/db/fields.js";

/** Contul TikTok/Instagram/YouTube al unui influencer. Tokenurile sunt criptate AES-256-GCM. */
const connectedAccountSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    platform: { type: String, enum: PLATFORMS, required: true },
    externalId: { type: String, required: true },
    handle: { type: String, required: true, trim: true },
    followers: { type: Number, default: null, validate: countValidator },
    accessTokenEnc: { type: String, default: null, select: false },
    refreshTokenEnc: { type: String, default: null, select: false },
    expiresAt: { type: Date, default: null },
    source: { type: String, enum: DATA_SOURCES, required: true, default: "MOCK" },
  },
  { collection: "connectedAccounts", timestamps: true },
);

connectedAccountSchema.index({ organizationId: 1, platform: 1 }, { unique: true });
connectedAccountSchema.index({ platform: 1, followers: -1 });

export type ConnectedAccount = InferSchemaType<typeof connectedAccountSchema>;
export type ConnectedAccountDocument = HydratedDocument<ConnectedAccount>;
export const ConnectedAccountModel = model("ConnectedAccount", connectedAccountSchema);
