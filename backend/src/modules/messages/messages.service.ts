import { createHash, randomUUID } from "node:crypto";
import { Types } from "mongoose";
import type { AuthContext } from "../../core/types/express.js";
import { notFound } from "../../core/errors/httpErrors.js";
import { pageMeta, toSkip } from "../../core/utils/pagination.js";
import { CampaignModel } from "../campaigns/campaigns.model.js";
import { type Message, MessageModel } from "./messages.model.js";
import type { ListMessages, SendMessage } from "./messages.schema.js";

function serializeMessage(message: Message & { _id: Types.ObjectId }) {
  return {
    id: String(message._id),
    fromOrgId: String(message.fromOrgId),
    toOrgId: String(message.toOrgId),
    campaignId: message.campaignId ? String(message.campaignId) : null,
    text: message.text,
    aiDrafted: message.aiDrafted,
    readAt: message.readAt ?? null,
    createdAt: message.createdAt,
  };
}

export async function listMessages(auth: AuthContext, { campaignId, ...pagination }: ListMessages) {
  const orgId = auth.organizationId;
  const direction = auth.organizationType === "BRAND" ? { fromOrgId: orgId } : { toOrgId: orgId };
  if (campaignId) {
    const scope = auth.organizationType === "BRAND" ? { brandId: orgId } : { "deliverables.creatorId": orgId };
    if (!await CampaignModel.exists({ _id: campaignId, ...scope })) throw notFound("Campania nu există.");
  }
  const filter = campaignId ? { ...direction, campaignId } : direction;
  const [messages, total] = await Promise.all([
    MessageModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(toSkip(pagination)).limit(pagination.limit).lean(),
    MessageModel.countDocuments(filter),
  ]);
  return { data: messages.map(serializeMessage), meta: pageMeta(pagination, total) };
}

export async function sendMessages(brandId: string, input: SendMessage) {
  const campaign = await CampaignModel.findOne({ _id: input.campaignId, brandId }).select("deliverables.creatorId").lean();
  if (!campaign) throw notFound("Campania nu există.");
  const assigned = new Set(campaign.deliverables.map(({ creatorId }) => String(creatorId)));
  const recipients = [...new Set(input.recipientIds)].sort();
  if (recipients.some((id) => !assigned.has(id))) {
    throw notFound("Un destinatar nu este alocat campaniei.");
  }

  // Același ID de cerere și același conținut refac doar livrările lipsă la o reîncercare.
  const signature = JSON.stringify([brandId, input.campaignId, input.requestId ?? randomUUID(), recipients, input.text, input.aiDrafted]);
  const deliveries = recipients.map((recipient) => ({
    _id: new Types.ObjectId(createHash("sha256").update(signature).update(recipient).digest("hex").slice(0, 24)),
    fromOrgId: new Types.ObjectId(brandId),
    toOrgId: new Types.ObjectId(recipient),
    campaignId: campaign._id,
    text: input.text,
    aiDrafted: input.aiDrafted,
  }));
  const now = new Date();
  try {
    await MessageModel.bulkWrite(deliveries.map(({ _id, ...message }) => ({
      updateOne: {
        filter: { _id },
        update: { $setOnInsert: { ...message, createdAt: now, updatedAt: now, readAt: null } },
        upsert: true,
        timestamps: false,
      },
    })), { ordered: false });
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
  }

  const rows = await MessageModel.find({ _id: { $in: deliveries.map(({ _id }) => _id) }, fromOrgId: brandId }).lean();
  if (rows.length !== deliveries.length) throw new Error("Mesajele nu au fost salvate integral.");
  const byId = new Map(rows.map((row) => [String(row._id), row]));
  return deliveries.map(({ _id }) => serializeMessage(byId.get(String(_id))!));
}
