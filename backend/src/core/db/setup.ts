import mongoose from "mongoose";

/**
 * Setări globale Mongoose. Importat de `config/database.ts` și `models/index.ts`,
 * ca să fie aplicate oriunde se folosesc modelele (server, scripturi, teste).
 */
mongoose.set("strictQuery", true);

const SECRET_FIELDS = ["passwordHash", "sensorKeyHash", "accessTokenEnc", "refreshTokenEnc"];

// În API trimitem `id` în loc de `_id`, fără `__v` și fără câmpuri secrete.
mongoose.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_doc: unknown, ret: Record<string, unknown>) => {
    delete ret._id;
    for (const field of SECRET_FIELDS) delete ret[field];
    return ret;
  },
});
