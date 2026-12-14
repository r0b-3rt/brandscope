import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import { PLATFORMS } from "../../core/db/enums.js";
import { countValidator } from "../../core/db/fields.js";

/**
 * Fluxul unui video:
 * UPLOADED → ANALYZING → ANALYZED (sau ANALYSIS_FAILED) → SENT (la sponsor)
 * → APPROVED sau CHANGES_REQUESTED → POSTED.
 * Altă versiune = document nou cu `version + 1`.
 */
export const SUBMISSION_STATUSES = [
  "UPLOADED",
  "ANALYZING",
  "ANALYZED",
  "ANALYSIS_FAILED",
  "SENT",
  "CHANGES_REQUESTED",
  "APPROVED",
  "POSTED",
] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];
export const REVIEW_LOCK_STATUSES: SubmissionStatus[] = ["SENT", "APPROVED", "POSTED"];
export const SPONSOR_VISIBLE_STATUSES: SubmissionStatus[] = [...REVIEW_LOCK_STATUSES, "CHANGES_REQUESTED"];

/** AI = răspuns nou; SAVED = plasa de siguranță pentru v1/v2; TEMPLATE = șablon când AI-ul a picat; MOCK = date de exemplu (seed). */
export const ANALYSIS_SOURCES = ["AI", "SAVED", "TEMPLATE", "MOCK"] as const;

const requirementResultSchema = new Schema(
  {
    requirementId: { type: String, required: true },
    passed: { type: Boolean, required: true },
    /** Secunda din video (0 … durata), pentru „▶ 0:12”. null când cerința nu e îndeplinită. */
    second: { type: Number, min: 0, default: null },
    evidence: { type: String, maxlength: 1000, default: "" },
    framePath: { type: String, default: null },
  },
  { _id: false },
);

const highlightSchema = new Schema(
  {
    second: { type: Number, required: true, min: 0 },
    text: { type: String, required: true, maxlength: 500 },
  },
  { _id: false },
);

const analysisSchema = new Schema(
  {
    requirements: { type: [requirementResultSchema], default: [] },
    highlights: { type: [highlightSchema], default: [] },
    summary: { type: String, maxlength: 4000, default: "" },
    source: { type: String, enum: ANALYSIS_SOURCES, required: true },
    model: { type: String, default: null },
    analyzedAt: { type: Date, required: true },
    error: { type: String, default: null },
  },
  { _id: false },
);

export const AI_EDIT_STATUSES = ["PROCESSING", "READY", "FAILED"] as const;

/**
 * Editarea cerută de brand în limbaj natural: Claude scrie planul, FFmpeg îl aplică.
 * `path` = ultima versiune editată reușită (rămâne și când o cerere nouă eșuează).
 * Dacă brandul aprobă clipul cu o versiune editată, aceasta e clipul final pe care îl postează influencerul.
 */
const aiEditSchema = new Schema(
  {
    status: { type: String, enum: AI_EDIT_STATUSES, required: true },
    attemptId: { type: String, required: true },
    prompt: { type: String, maxlength: 2000, required: true },
    path: { type: String, default: null },
    durationSec: { type: Number, min: 0, default: null },
    summary: { type: String, maxlength: 2000, default: "" },
    notPossible: { type: [String], default: [] },
    plan: { type: Schema.Types.Mixed, default: null },
    model: { type: String, default: null },
    error: { type: String, maxlength: 1000, default: null },
    history: {
      type: [new Schema({ prompt: String, summary: String, at: Date }, { _id: false })],
      default: [],
    },
    requestedAt: { type: Date, required: true },
    finishedAt: { type: Date, default: null },
  },
  { _id: false },
);

const submissionSchema = new Schema(
  {
    campaignId: { type: Schema.Types.ObjectId, ref: "Campaign", required: true },
    creatorId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    platform: { type: String, enum: PLATFORMS, required: true },
    // Poziția clipului în locurile alocate pe platformă. Clipurile vechi aparțin primului loc.
    slotNumber: { type: Number, required: true, min: 1, default: 1, validate: countValidator },
    version: { type: Number, required: true, min: 1, default: 1 },
    video: {
      type: new Schema(
        {
          path: { type: String, required: true },
          previewPath: { type: String, default: null },
          /** sha256 al fișierului; după el găsim rezultatul salvat dinainte pentru v1/v2. */
          hash: { type: String, required: true },
          durationSec: { type: Number, required: true, min: 0, max: 180 },
        },
        { _id: false },
      ),
      required: true,
    },
    status: { type: String, enum: SUBMISSION_STATUSES, required: true, default: "UPLOADED" },
    analysis: { type: analysisSchema, default: null },
    analysisAttemptId: { type: String, default: null, select: false },
    /** Procent de cerințe trecute (0–10), calculat în cod din analiză. */
    score: { type: Number, min: 0, max: 10, default: null },
    sponsorDecision: {
      type: new Schema(
        {
          decision: { type: String, enum: ["APPROVED", "CHANGES_REQUESTED"], required: true },
          message: { type: String, maxlength: 4000, default: "" },
          at: { type: Date, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
    aiEdit: { type: aiEditSchema, default: null },
    reportsScheduledAt: { type: Date, default: null, select: false },
    /**
     * Doar în modul demo (`DATA_MODE=mock`): scenariul de performanță după care cresc cifrele postării
     * (vezi modules/simulation). Ales la „Am postat”.
     */
    simulation: {
      type: new Schema(
        { scenarioKey: { type: String, required: true }, assignedAt: { type: Date, required: true } },
        { _id: false },
      ),
      default: null,
    },
    postLinks: {
      type: [
        new Schema(
          {
            url: { type: String, required: true, maxlength: 2000 },
            externalId: { type: String, default: null },
            postedAt: { type: Date, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  { collection: "submissions", timestamps: true },
);

submissionSchema.index({ campaignId: 1, creatorId: 1, platform: 1, version: 1 }, { unique: true });
submissionSchema.index(
  { campaignId: 1, creatorId: 1, platform: 1, slotNumber: 1 },
  { unique: true, partialFilterExpression: { status: { $in: REVIEW_LOCK_STATUSES } } },
);
submissionSchema.index({ creatorId: 1, createdAt: -1 });
submissionSchema.index({ "video.hash": 1 });
submissionSchema.index({ status: 1 });
submissionSchema.index({ status: 1, reportsScheduledAt: 1, _id: 1 });

// Secundele din analiză nu pot depăși durata video-ului.
submissionSchema.path("analysis").validate(function (
  this: { video?: { durationSec?: number } },
  analysis: { requirements?: { second?: number | null }[]; highlights?: { second: number }[] } | null,
) {
  if (!analysis) return true;
  const max = this.video?.durationSec ?? Infinity;
  const seconds = [
    ...(analysis.requirements ?? []).map((r) => r.second),
    ...(analysis.highlights ?? []).map((h) => h.second),
  ].filter((s): s is number => typeof s === "number");
  return seconds.every((s) => s >= 0 && s <= max);
}, "Secundele din analiză trebuie să fie între 0 și durata video-ului.");

export type Submission = InferSchemaType<typeof submissionSchema>;
export type SubmissionDocument = HydratedDocument<Submission>;
export const SubmissionModel = model("Submission", submissionSchema);
