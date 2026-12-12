import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";

const contactMessageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
  },
  { collection: "contactMessages", timestamps: { createdAt: true, updatedAt: false } },
);

export type ContactMessage = InferSchemaType<typeof contactMessageSchema>;
export type ContactMessageDocument = HydratedDocument<ContactMessage>;
export const ContactMessageModel = model("ContactMessage", contactMessageSchema);
