import { randomUUID } from "node:crypto";
import { type FilterQuery, Types } from "mongoose";
import type { DataSource } from "../../core/db/enums.js";
import { DATA_SOURCES } from "../../core/db/enums.js";
import { conflict, notFound, validationError } from "../../core/errors/httpErrors.js";
import { type Pagination, pageMeta, toSkip } from "../../core/utils/pagination.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { ensureTrackingLink, trackingFields } from "../tracking/trackingLinks.service.js";
import { TrackingLinkModel } from "../tracking/trackingLinks.model.js";
import { ReportModel } from "../reports/reports.model.js";
import { type Submission, SPONSOR_VISIBLE_STATUSES, SubmissionModel } from "../submissions/submissions.model.js";
import { type Campaign, CampaignModel, deliverableStatus } from "./campaigns.model.js";
import type { CampaignOptions, CampaignVideo, CreateCampaign, VideoState } from "./campaigns.types.js";

type CampaignRow = Campaign & { _id: Types.ObjectId };
type CampaignScope = { brandId: string } | { "deliverables.creatorId": string };

export function reportSource(data: unknown): DataSource | null {
  const source = (data as { source?: unknown } | null)?.source;
  return DATA_SOURCES.find((value) => value === source) ?? null;
}

function campaignFields(campaign: CampaignRow) {
  return {
    id: String(campaign._id),
    brandId: String(campaign.brandId),
    festivalId: campaign.festivalId ? String(campaign.festivalId) : null,
    title: campaign.title,
    product: campaign.product,
    startsAt: campaign.startsAt ?? null,
    endsAt: campaign.endsAt ?? null,
    discountCode: campaign.discountCode ?? null,
    targetUrl: campaign.targetUrl ?? null,
    requirements: campaign.requirements.map(({ id, type, text }) => ({ id, type, text })),
    status: campaign.status,
    createdAt: campaign.createdAt,
    updatedAt: campaign.updatedAt,
  };
}

export async function latestCampaignVideos(
  campaignIds: Types.ObjectId[],
  filter: FilterQuery<Submission>,
): Promise<CampaignVideo[]> {
  if (campaignIds.length === 0) return [];
  return SubmissionModel.aggregate<CampaignVideo>([
    { $match: { campaignId: { $in: campaignIds }, ...filter } },
    { $addFields: { finalReview: { $in: ["$status", ["APPROVED", "POSTED"]] } } },
    { $sort: { finalReview: -1, version: -1, _id: -1 } },
    { $group: {
      _id: {
        campaignId: "$campaignId",
        creatorId: "$creatorId",
        platform: "$platform",
        slotNumber: { $ifNull: ["$slotNumber", 1] },
      },
      id: { $first: { $toString: "$_id" } },
      version: { $first: "$version" },
      status: { $first: "$status" },
    } },
    { $project: {
      _id: 0,
      id: 1,
      campaignId: "$_id.campaignId",
      creatorId: "$_id.creatorId",
      platform: "$_id.platform",
      slotNumber: "$_id.slotNumber",
      version: 1,
      status: 1,
    } },
    { $sort: { slotNumber: 1 } },
  ]);
}

export async function listCampaigns(scope: CampaignScope, pagination: Pagination) {
  const [campaigns, total] = await Promise.all([
    CampaignModel.find(scope).sort({ createdAt: -1, _id: -1 }).skip(toSkip(pagination)).limit(pagination.limit).lean(),
    CampaignModel.countDocuments(scope),
  ]);
  return { data: await describeCampaigns(campaigns, scope), meta: pageMeta(pagination, total) };
}

export async function getCampaign(id: string, scope: CampaignScope) {
  const campaign = await CampaignModel.findOne({ _id: id, ...scope }).lean();
  if (!campaign) throw notFound("Campania nu există.");
  const visibleCreator = "deliverables.creatorId" in scope ? scope["deliverables.creatorId"] : null;
  await Promise.all(campaign.deliverables
    .filter(({ creatorId }) => !visibleCreator || creatorId.equals(visibleCreator))
    .map(({ creatorId }) => ensureTrackingLink(campaign, creatorId)));
  const [data] = await describeCampaigns([campaign], scope);
  return data!;
}

export async function createCampaign(brandId: string, input: CreateCampaign) {
  const creatorIds = input.deliverables.map(({ creatorId }) => creatorId);
  const [creatorCount, festival] = await Promise.all([
    OrganizationModel.countDocuments({ _id: { $in: creatorIds }, type: "CREATOR" }),
    input.festivalId ? OrganizationModel.exists({ _id: input.festivalId, type: "FESTIVAL" }) : null,
  ]);
  if (creatorCount !== creatorIds.length) {
    throw validationError([{ path: "deliverables", message: "Unul dintre influencerii selectați nu există." }]);
  }
  if (input.festivalId && !festival) {
    throw validationError([{ path: "festivalId", message: "Festivalul selectat nu există." }]);
  }

  const now = new Date();
  const lastDeadline = new Date(Math.max(...input.deliverables.map(({ deadline }) => deadline.getTime())));
  const campaign = await CampaignModel.create({
    ...input,
    brandId,
    startsAt: input.startsAt ?? now,
    endsAt: input.endsAt ?? lastDeadline,
    requirements: input.requirements.map((requirement) => ({ ...requirement, id: requirement.id ?? randomUUID() })),
    // Doar brandul face campanii; fiecare influencer primește o invitație pe care o acceptă sau o refuză.
    deliverables: input.deliverables.map((deliverable) => ({ ...deliverable, status: "INVITED", invitedAt: now })),
  });
  await Promise.all(campaign.deliverables.map(({ creatorId }) => ensureTrackingLink(campaign, creatorId)));
  const [data] = await describeCampaigns([campaign.toObject()], { brandId });
  return data!;
}

/**
 * Răspunsul influencerului la invitație. Se poate răspunde o singură dată, doar cât campania e activă.
 * Actualizare atomică: două cereri simultane nu pot schimba răspunsul.
 */
export async function respondToInvitation(
  campaignId: string, creatorId: string, decision: "ACCEPTED" | "DECLINED", reason?: string,
) {
  const result = await CampaignModel.updateOne(
    { _id: campaignId, status: "ACTIVE", deliverables: { $elemMatch: { creatorId, status: "INVITED" } } },
    { $set: {
      "deliverables.$.status": decision,
      "deliverables.$.respondedAt": new Date(),
      "deliverables.$.declineReason": decision === "DECLINED" ? reason || null : null,
    } },
  );
  if (result.modifiedCount === 0) {
    const campaign = await CampaignModel.findOne({ _id: campaignId, "deliverables.creatorId": creatorId })
      .select("status deliverables").lean();
    if (!campaign) throw notFound("Campania nu există.");
    const current = campaign.deliverables.find((item) => String(item.creatorId) === creatorId);
    if (current && deliverableStatus(current) === decision) return getCampaign(campaignId, { "deliverables.creatorId": creatorId });
    if (campaign.status !== "ACTIVE") throw conflict("Campania nu mai este activă.");
    throw conflict("Ai răspuns deja la această invitație.");
  }
  return getCampaign(campaignId, { "deliverables.creatorId": creatorId });
}

export async function updateCampaignCpm(id: string, brandId: string, cpm: number) {
  const campaign = await CampaignModel.findOneAndUpdate(
    { _id: id, brandId },
    { $set: { cpm } },
    { new: true, runValidators: true },
  ).select("cpm").lean();
  if (!campaign) throw notFound("Campania nu există.");
  return { id: String(campaign._id), cpm: campaign.cpm };
}

export async function listCampaignOptions({ type, ...pagination }: CampaignOptions) {
  const filter = { type };
  const [options, total] = await Promise.all([
    OrganizationModel.find(filter).select("name niche").sort({ name: 1, _id: 1 })
      .skip(toSkip(pagination)).limit(pagination.limit).lean(),
    OrganizationModel.countDocuments(filter),
  ]);
  return {
    data: options.map(({ _id, name, niche }) => ({ id: String(_id), type, name, niche: niche ?? null })),
    meta: pageMeta(pagination, total),
  };
}

export async function sponsorDashboard(brandId: string) {
  const scope = { brandId };
  const [campaigns, activeCampaigns, creatorIds, campaignIds] = await Promise.all([
    CampaignModel.countDocuments(scope),
    CampaignModel.countDocuments({ ...scope, status: "ACTIVE" }),
    CampaignModel.distinct("deliverables.creatorId", scope),
    CampaignModel.distinct("_id", scope),
  ]);
  const [postedVideos, recentReports] = await Promise.all([
    SubmissionModel.countDocuments({ campaignId: { $in: campaignIds }, status: "POSTED" }),
    ReportModel.find({ brandId, campaignId: { $in: campaignIds }, type: "CAMPAIGN", status: "READY" })
      .select("campaignId milestone score createdAt data.source")
      .sort({ createdAt: -1, _id: -1 }).limit(5).lean(),
  ]);
  return {
    campaigns,
    activeCampaigns,
    influencerCount: creatorIds.length,
    postedVideos,
    recentReports: recentReports.map((report) => ({
      id: String(report._id),
      campaignId: String(report.campaignId),
      milestone: report.milestone,
      score: report.score ?? null,
      createdAt: report.createdAt,
      source: reportSource(report.data),
    })),
  };
}

async function describeCampaigns(campaigns: CampaignRow[], scope: CampaignScope) {
  if (campaigns.length === 0) return [];
  const sponsor = "brandId" in scope;
  const creatorId = sponsor ? null : scope["deliverables.creatorId"];
  const filter = creatorId ? { creatorId: new Types.ObjectId(creatorId) } : { status: { $in: SPONSOR_VISIBLE_STATUSES } };
  const campaignIds = campaigns.map(({ _id }) => _id);
  const organizationIds = campaigns.flatMap((campaign) => [
    campaign.brandId,
    ...campaign.deliverables.filter((d) => !creatorId || String(d.creatorId) === creatorId).map((d) => d.creatorId),
  ]);
  const [videos, organizations, tracking] = await Promise.all([
    latestCampaignVideos(campaignIds, filter),
    OrganizationModel.find({ _id: { $in: organizationIds } }).select("name").lean(),
    TrackingLinkModel.find({ campaignId: { $in: campaignIds }, ...(creatorId ? { creatorId } : {}) })
      .sort({ _id: -1 }).lean(),
  ]);
  const postedIds = videos.filter(({ status }) => status === "POSTED").map(({ id }) => id);
  const reports = postedIds.length ? await ReportModel.find({
    campaignId: { $in: campaignIds },
    submissionId: { $in: postedIds },
    type: "CAMPAIGN",
    status: "READY",
  }).select("campaignId submissionId").lean() : [];
  const reportKeys = new Set(reports.map((report) => `${report.campaignId}:${report.submissionId}`));
  const links = new Map(tracking.map((link) => [`${link.campaignId}:${link.creatorId}`, trackingFields(link)]));
  const names = new Map(organizations.map(({ _id, name }) => [String(_id), name]));
  const videosByCreator = new Map<string, CampaignVideo[]>();
  for (const video of videos) {
    const key = `${video.campaignId}:${video.creatorId}`;
    const group = videosByCreator.get(key) ?? [];
    group.push(video);
    videosByCreator.set(key, group);
  }

  return campaigns.map((campaign) => {
    const fields = campaignFields(campaign);
    const deliverables = campaign.deliverables
      .filter((deliverable) => !creatorId || String(deliverable.creatorId) === creatorId)
      .map((deliverable) => {
        const creator = String(deliverable.creatorId);
        const creatorVideos = videosByCreator.get(`${fields.id}:${creator}`) ?? [];
        return {
          creatorId: creator,
          creatorName: names.get(creator) ?? null,
          deadline: deliverable.deadline,
          fee: deliverable.fee,
          expectedViews: deliverable.expectedViews,
          status: deliverableStatus(deliverable),
          invitedAt: deliverable.invitedAt ?? null,
          respondedAt: deliverable.respondedAt ?? null,
          declineReason: deliverable.declineReason ?? null,
          completedAt: deliverable.completedAt ?? null,
          trackingLink: links.get(`${fields.id}:${creator}`) ?? null,
          slots: deliverable.slots.map(({ platform, count }) => {
            const slotVideos = creatorVideos.filter((video) => video.platform === platform && video.slotNumber <= count);
            return {
              platform,
              count,
              notStartedCount: count - slotVideos.length,
              videos: slotVideos.map(({ id, slotNumber, version, status }) => {
                let state: VideoState = status;
                if (sponsor && status === "SENT") state = "TO_APPROVE";
                if (status === "POSTED" && reportKeys.has(`${fields.id}:${id}`)) state = "REPORT_READY";
                return { id, slotNumber, version, status, state };
              }),
            };
          }),
        };
      });
    const data = { ...fields, brandName: names.get(fields.brandId) ?? null, deliverables };
    return sponsor ? { ...data, budget: campaign.budget, cpm: campaign.cpm } : data;
  });
}
