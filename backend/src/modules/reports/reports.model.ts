import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";

export const REPORT_TYPES = ["CAMPAIGN", "STAND"] as const;
export const REPORT_MILESTONES = ["24H", "7D", "MANUAL"] as const;
export const REPORT_STATUSES = ["PENDING", "GENERATING", "READY", "FAILED"] as const;

/**
 * Raportul îngheață cifrele în `data` la generare; pagina interactivă și PDF-ul folosesc aceleași date.
 * `brandId` și `festivalId` sunt copiate aici ca verificarea accesului să fie o singură interogare.
 */
const reportSchema = new Schema(
  {
    type: { type: String, enum: REPORT_TYPES, required: true },
    campaignId: {
      type: Schema.Types.ObjectId,
      ref: "Campaign",
      default: null,
      required: [function (this: { type?: string }) { return this.type === "CAMPAIGN"; }, "Raportul de campanie cere campaignId."],
    },
    submissionId: { type: Schema.Types.ObjectId, ref: "Submission", default: null },
    standId: {
      type: Schema.Types.ObjectId,
      ref: "Stand",
      default: null,
      required: [function (this: { type?: string }) { return this.type === "STAND"; }, "Raportul de stand cere standId."],
    },
    brandId: { type: Schema.Types.ObjectId, ref: "Organization", default: null },
    festivalId: { type: Schema.Types.ObjectId, ref: "Organization", default: null },
    /** Influencerul postării (doar CAMPAIGN). Pentru nota influencerului și graficul ei în timp. */
    creatorId: { type: Schema.Types.ObjectId, ref: "Organization", default: null },
    milestone: { type: String, enum: REPORT_MILESTONES, required: true, default: "MANUAL" },
    scheduledFor: { type: Date, default: null },
    /**
     * Doar în modul demo: raportul arată postarea la `postare + simulatedHours` ore (ex. 24 sau 168),
     * cu cifrele scenariului ei, fără să aștepte timpul real.
     */
    simulatedHours: { type: Number, min: 1, max: 720, default: null },
    generationToken: { type: String, select: false, default: null },
    data: { type: Schema.Types.Mixed, default: null },
    /** Nota 0–10 calculată în cod (core/utils/metrics.ts). */
    score: { type: Number, min: 0, max: 10, default: null },
    pdfPath: { type: String, default: null },
    status: { type: String, enum: REPORT_STATUSES, required: true, default: "PENDING" },
    error: { type: String, default: null },
  },
  { collection: "reports", timestamps: true },
);

reportSchema.index({ brandId: 1, createdAt: -1 });
reportSchema.index({ festivalId: 1, createdAt: -1 });
reportSchema.index({ campaignId: 1, createdAt: -1 });
reportSchema.index({ creatorId: 1, status: 1, createdAt: 1 });
reportSchema.index({ type: 1, status: 1, scheduledFor: 1 });
reportSchema.index({ standId: 1, createdAt: -1 });
// Un singur raport automat (24H/7D) per postare.
reportSchema.index(
  { submissionId: 1, milestone: 1 },
  { unique: true, partialFilterExpression: { milestone: { $in: ["24H", "7D"] } } },
);

export type Report = InferSchemaType<typeof reportSchema>;
export type ReportDocument = HydratedDocument<Report>;
export const ReportModel = model("Report", reportSchema);
