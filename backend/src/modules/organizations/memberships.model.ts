import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import { MEMBERSHIP_ROLES } from "../../core/db/enums.js";

const membershipSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    role: { type: String, enum: MEMBERSHIP_ROLES, required: true, default: "MEMBER" },
    /** Pentru festival: colegul poate vedea statisticile. */
    canViewStats: { type: Boolean, required: true, default: true },
  },
  { collection: "memberships", timestamps: true },
);

membershipSchema.index({ userId: 1, organizationId: 1 }, { unique: true });
membershipSchema.index({ organizationId: 1 });

export type Membership = InferSchemaType<typeof membershipSchema>;
export type MembershipDocument = HydratedDocument<Membership>;
export const MembershipModel = model("Membership", membershipSchema);
