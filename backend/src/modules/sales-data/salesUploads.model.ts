import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import { countValidator, moneyValidator } from "../../core/db/fields.js";

export const SALES_UPLOAD_STATUSES = ["PENDING", "PROCESSED", "FAILED"] as const;

const salesEntrySchema = new Schema(
  {
    from: { type: Date, required: true },
    to: { type: Date, required: true },
    product: { type: String, required: true, trim: true, maxlength: 200 },
    quantity: { type: Number, required: true, validate: countValidator },
    /** Suma, în bani. */
    amount: { type: Number, required: true, validate: moneyValidator },
    discountCode: { type: String, trim: true, uppercase: true, default: null },
  },
  { _id: false },
);

/** PDF de vânzări încărcat de sponsor. Format necunoscut → FAILED cu mesaj, fără date ghicite. */
const salesUploadSchema = new Schema(
  {
    brandId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    standId: { type: Schema.Types.ObjectId, ref: "Stand", default: null },
    filePath: { type: String, required: true },
    status: { type: String, enum: SALES_UPLOAD_STATUSES, required: true, default: "PENDING" },
    error: { type: String, default: null },
    source: { type: String, enum: ["MANUAL", "MOCK"], default: "MANUAL" },
    entries: { type: [salesEntrySchema], default: [] },
  },
  { collection: "salesUploads", timestamps: true },
);

salesUploadSchema.index({ brandId: 1, createdAt: -1 });
salesUploadSchema.index({ standId: 1 });

export type SalesUpload = InferSchemaType<typeof salesUploadSchema>;
export type SalesUploadDocument = HydratedDocument<SalesUpload>;
export const SalesUploadModel = model("SalesUpload", salesUploadSchema);
