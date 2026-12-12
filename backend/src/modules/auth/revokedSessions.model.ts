import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";

/**
 * Sesiuni închise cu „Ieși din cont” înainte să expire. `_id` = id-ul sesiunii (`jti` din JWT).
 * Documentul dispare singur când sesiunea ar fi expirat oricum.
 */
const revokedSessionSchema = new Schema(
  {
    _id: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: "revokedSessions", versionKey: false },
);

revokedSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RevokedSession = InferSchemaType<typeof revokedSessionSchema>;
export type RevokedSessionDocument = HydratedDocument<RevokedSession>;
export const RevokedSessionModel = model("RevokedSession", revokedSessionSchema);
