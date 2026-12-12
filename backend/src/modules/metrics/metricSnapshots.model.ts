import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import { DATA_SOURCES, PLATFORMS } from "../../core/db/enums.js";
import { countValidator } from "../../core/db/fields.js";

const counter = { type: Number, default: null, validate: countValidator };

/**
 * Cifrele unei postări la un moment dat. `null` = indisponibil
 * (ex: TikTok Display API nu dă salvări). Niciodată inventate.
 */
const metricSnapshotSchema = new Schema(
  {
    submissionId: { type: Schema.Types.ObjectId, ref: "Submission", required: true },
    platform: { type: String, enum: PLATFORMS, required: true },
    capturedAt: { type: Date, required: true },
    views: { type: Number, required: true, validate: countValidator },
    likes: counter,
    comments: counter,
    shares: counter,
    saves: counter,
    sentimentPositive: { type: Number, min: 0, max: 1, default: null },
    source: { type: String, enum: DATA_SOURCES, required: true },
  },
  { collection: "metricSnapshots", timestamps: { createdAt: true, updatedAt: false } },
);

metricSnapshotSchema.index({ submissionId: 1, capturedAt: 1 });

export type MetricSnapshot = InferSchemaType<typeof metricSnapshotSchema>;
export type MetricSnapshotDocument = HydratedDocument<MetricSnapshot>;
export const MetricSnapshotModel = model("MetricSnapshot", metricSnapshotSchema);
