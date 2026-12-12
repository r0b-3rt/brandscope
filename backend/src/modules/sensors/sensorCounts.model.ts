import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import { SENSOR_SOURCES } from "../../core/db/enums.js";
import { countValidator, truncateToMinute } from "../../core/db/fields.js";

/** Estimare de trafic pe minut, per stand. Serverul primește doar numere, niciodată adrese MAC. */
const sensorCountSchema = new Schema(
  {
    standId: { type: Schema.Types.ObjectId, ref: "Stand", required: true },
    /** Începutul minutului, UTC (secundele sunt tăiate automat). */
    minute: { type: Date, required: true, set: truncateToMinute },
    count: { type: Number, required: true, validate: countValidator },
    source: { type: String, enum: SENSOR_SOURCES, required: true },
  },
  { collection: "sensorCounts", timestamps: false, versionKey: false },
);

// Aceeași minută se numără o singură dată.
sensorCountSchema.index({ standId: 1, minute: 1, source: 1 }, { unique: true });
sensorCountSchema.index({ minute: 1 });

export type SensorCount = InferSchemaType<typeof sensorCountSchema>;
export type SensorCountDocument = HydratedDocument<SensorCount>;
export const SensorCountModel = model("SensorCount", sensorCountSchema);
