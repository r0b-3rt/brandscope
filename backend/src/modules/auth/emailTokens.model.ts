import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";

/** Pentru ce e linkul din email. Fiecare are durata lui (vezi auth.service.ts). */
/** ACTIVATE_ACCOUNT = cont creat de BrandScope (festival, admin): utilizatorul își alege singur parola. */
export const EMAIL_TOKEN_PURPOSES = ["VERIFY_EMAIL", "RESET_PASSWORD", "ACTIVATE_ACCOUNT"] as const;
export type EmailTokenPurpose = (typeof EMAIL_TOKEN_PURPOSES)[number];

/** Link trimis pe email: o singură folosire (se șterge la folosire). Doar hash-ul se salvează. */
const emailTokenSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    purpose: { type: String, enum: EMAIL_TOKEN_PURPOSES, required: true, default: "VERIFY_EMAIL" },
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
