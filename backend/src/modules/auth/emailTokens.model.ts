import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";

/** Link de verificare email: 24 h, o singură folosire (se șterge la folosire). Doar hash-ul se salvează. */
const emailTokenSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: "emailTokens", timestamps: { createdAt: true, updatedAt: false } },
);

// MongoDB șterge singur documentul când trece expiresAt.
emailTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
emailTokenSchema.index({ userId: 1 });

export type EmailToken = InferSchemaType<typeof emailTokenSchema>;
export type EmailTokenDocument = HydratedDocument<EmailToken>;
export const EmailTokenModel = model("EmailToken", emailTokenSchema);
