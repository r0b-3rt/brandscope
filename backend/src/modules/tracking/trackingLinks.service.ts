import { createHash } from "node:crypto";
import type { CampaignDocument } from "../campaigns/campaigns.model.js";
import { TrackingLinkModel, type TrackingLink } from "./trackingLinks.model.js";
import { notFound } from "../../core/errors/httpErrors.js";

function redirectTarget(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function trackingFields(link: Pick<TrackingLink, "code" | "clicks" | "discountCode" | "source">) {
  return { code: link.code, path: `/r/${link.code}`, clicks: link.clicks, source: link.source ?? null, discountCode: link.discountCode ?? null };
}

export async function ensureTrackingLink(
  campaign: Pick<CampaignDocument, "_id" | "targetUrl" | "discountCode">,
  creatorId: CampaignDocument["deliverables"][number]["creatorId"],
) {
  const filter = { campaignId: campaign._id, creatorId };
  const existing = await TrackingLinkModel.findOne(filter).sort({ _id: 1 }).lean();
  if (existing) return trackingFields(existing);

  const targetUrl = redirectTarget(campaign.targetUrl);
  if (!targetUrl) return null;
  const code = createHash("sha256").update(`${campaign._id}:${creatorId}`).digest("base64url").slice(0, 20);
  try {
    const link = await TrackingLinkModel.findOneAndUpdate(
      { code, ...filter },
      { $setOnInsert: { code, ...filter, targetUrl, discountCode: campaign.discountCode, clicks: 0, source: "REAL" } },
      { upsert: true, new: true, runValidators: true },
    ).lean();
    return link ? trackingFields(link) : null;
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    const link = await TrackingLinkModel.findOne({ code, ...filter }).lean();
    if (!link) throw error;
    return trackingFields(link);
  }
}

export async function followTrackingLink(code: string, countClick: boolean) {
  const link = await TrackingLinkModel.findOne({ code }).select("targetUrl").lean();
  const target = redirectTarget(link?.targetUrl);
  if (!link || !target) throw notFound("Linkul nu există.");
  if (countClick) {
    const result = await TrackingLinkModel.updateOne({ _id: link._id, targetUrl: link.targetUrl }, { $inc: { clicks: 1 } });
    if (result.matchedCount !== 1) throw notFound("Linkul nu există.");
  }
  return target;
}
