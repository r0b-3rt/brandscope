import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";

const messageSchema = new Schema(
  {
    fromOrgId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    toOrgId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    campaignId: { type: Schema.Types.ObjectId, ref: "Campaign", default: null },
    text: { type: String, required: true, trim: true, maxlength: 4000 },
    /** Mesajul a pornit de la o ciornă AI (editată și trimisă de om). */
    aiDrafted: { type: Boolean, required: true, default: false },
    readAt: { type: Date, default: null },
  },
  { collection: "messages", timestamps: true },
);

messageSchema.index({ toOrgId: 1, createdAt: -1 });
messageSchema.index({ fromOrgId: 1, createdAt: -1 });

export type Message = InferSchemaType<typeof messageSchema>;
export type MessageDocument = HydratedDocument<Message>;
export const MessageModel = model("Message", messageSchema);
