import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import { moneyValidator } from "../../core/db/fields.js";

/** Standul unui sponsor la festival. x, y sunt poziția pe hartă (0–1). */
const standSchema = new Schema(
  {
    festivalId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    brandId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    x: { type: Number, required: true, min: 0, max: 1 },
    y: { type: Number, required: true, min: 0, max: 1 },
    /** Taxa standului, în bani. */
    fee: { type: Number, required: true, default: 0, validate: moneyValidator },
    /** bcrypt al cheii trimise de ESP32 în X-Sensor-Key. */
    sensorKeyHash: { type: String, default: null, select: false },
    /** Factor din numărătoare manuală: estimare = semnale × calibration. */
    calibration: { type: Number, required: true, default: 1, min: 0.01, max: 100 },
    lastSeenAt: { type: Date, default: null },
  },
  { collection: "stands", timestamps: true },
);

standSchema.index({ festivalId: 1 });
standSchema.index({ brandId: 1 });

export type Stand = InferSchemaType<typeof standSchema>;
export type StandDocument = HydratedDocument<Stand>;
export const StandModel = model("Stand", standSchema);
