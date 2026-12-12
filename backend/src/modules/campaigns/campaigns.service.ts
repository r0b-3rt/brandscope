import { type FilterQuery, Types } from "mongoose";
import type { DataSource } from "../../core/db/enums.js";
import { DATA_SOURCES } from "../../core/db/enums.js";
import { notFound } from "../../core/errors/httpErrors.js";
import { type Pagination, pageMeta, toSkip } from "../../core/utils/pagination.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { ensureTrackingLink, trackingFields } from "../tracking/trackingLinks.service.js";
import { TrackingLinkModel } from "../tracking/trackingLinks.model.js";
import { ReportModel } from "../reports/reports.model.js";
import { type Submission, SPONSOR_VISIBLE_STATUSES, SubmissionModel } from "../submissions/submissions.model.js";
import { BRAND_ONLY_FIELDS, editableFields } from "./campaignForm.js";
import {
  type Campaign, CampaignModel, type Deliverable, type DeliverableStatus, DELIVERABLE_STATUSES, deliverableStatus,
} from "./campaigns.model.js";
import type { CampaignList } from "./campaigns.schema.js";
import type { CampaignOptions, CampaignVideo, VideoState } from "./campaigns.types.js";

type CampaignRow = Campaign & { _id: Types.ObjectId };

/** Cine se uită la campanie. Sponsorul vede tot; influencerul doar propriul livrabil și nimic din ciorne. */
export interface CampaignViewer {
  role: "BRAND" | "CREATOR";
  organizationId: string;
}

export type CampaignAction = "EDIT" | "PUBLISH" | "INVITE" | "CANCEL";
export type DeliverableAction = "REMOVE" | "REVOKE" | "REINVITE" | "ACCEPT" | "DECLINE" | "UPLOAD";

export function reportSource(data: unknown): DataSource | null {
  const source = (data as { source?: unknown } | null)?.source;
  return DATA_SOURCES.find((value) => value === source) ?? null;
}

/** Filtrul MongoDB pentru campaniile pe care le poate vedea cineva. */
export function viewerFilter(viewer: CampaignViewer): FilterQuery<Campaign> {
  return viewer.role === "BRAND"
    ? { brandId: viewer.organizationId }
    : { "deliverables.creatorId": viewer.organizationId, status: { $ne: "DRAFT" } };
}

function campaignActions(campaign: CampaignRow, viewer: CampaignViewer): CampaignAction[] {
  if (viewer.role !== "BRAND") return [];
  if (campaign.status === "DRAFT") return ["EDIT", "PUBLISH", "INVITE", "CANCEL"];
  if (campaign.status === "ACTIVE") return ["EDIT", "INVITE", "CANCEL"];
  return [];
}

function deliverableActions(campaign: CampaignRow, deliverable: Deliverable, viewer: CampaignViewer, now: Date): DeliverableAction[] {
  const status = deliverableStatus(deliverable);
  const active = campaign.status === "ACTIVE";
  if (viewer.role === "BRAND") {
    if (status === "DRAFT" && campaign.status === "DRAFT") return ["REMOVE"];
    if (status === "INVITED" && active) return ["REVOKE"];
    if (["DECLINED", "EXPIRED", "REVOKED"].includes(status) && active) return ["REINVITE"];
    return [];
  }
  if (status === "INVITED" && active && (!deliverable.expiresAt || deliverable.expiresAt > now)) return ["ACCEPT", "DECLINE"];
  if (status === "ACCEPTED" && active) return ["UPLOAD"];
  return [];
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

export async function listCampaigns(viewer: CampaignViewer, query: Pagination & Pick<CampaignList, "status" | "invitation">) {
  const filter: FilterQuery<Campaign> = { ...viewerFilter(viewer) };
  if (query.status) filter.status = viewer.role === "CREATOR" && query.status === "DRAFT" ? "__none__" : query.status;
  if (query.invitation && viewer.role === "CREATOR") {
    // Livrabilele vechi fără status sunt acceptate.
    const statuses: (DeliverableStatus | null)[] = query.invitation === "ACCEPTED" ? ["ACCEPTED", null] : [query.invitation];
    filter.deliverables = { $elemMatch: { creatorId: viewer.organizationId, status: { $in: statuses } } };
  }
  const [campaigns, total] = await Promise.all([
    CampaignModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(toSkip(query)).limit(query.limit).lean(),
    CampaignModel.countDocuments(filter),
  ]);
  return { data: await describeCampaigns(campaigns, viewer), meta: pageMeta(query, total) };
}

export async function getCampaign(id: string, viewer: CampaignViewer) {
  const campaign = await CampaignModel.findOne({ _id: id, ...viewerFilter(viewer) }).lean();
  if (!campaign) throw notFound("Campania nu există.");
  // Linkul scurt există doar pentru influencerii care lucrează în campanie.
  await Promise.all(campaign.deliverables
    .filter((d) => deliverableStatus(d) === "ACCEPTED")
    .filter(({ creatorId }) => viewer.role === "BRAND" || creatorId.equals(viewer.organizationId))
    .map(({ creatorId }) => ensureTrackingLink(campaign, creatorId)));
  const [data] = await describeCampaigns([campaign], viewer);
  return data!;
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
  const [all, campaignIds] = await Promise.all([
    CampaignModel.find(scope).select("status deliverables.creatorId deliverables.status").lean(),
    CampaignModel.distinct("_id", scope),
  ]);
  const accepted = new Set<string>();
  let pendingInvitations = 0;
  for (const campaign of all) {
    for (const deliverable of campaign.deliverables) {
      const status = deliverableStatus(deliverable);
      if (status === "ACCEPTED") accepted.add(String(deliverable.creatorId));
      if (status === "INVITED" && campaign.status === "ACTIVE") pendingInvitations++;
    }
  }
  const [postedVideos, recentReports] = await Promise.all([
    SubmissionModel.countDocuments({ campaignId: { $in: campaignIds }, status: "POSTED" }),
    ReportModel.find({ brandId, campaignId: { $in: campaignIds }, type: "CAMPAIGN", status: "READY" })
      .select("campaignId milestone score createdAt data.source")
      .sort({ createdAt: -1, _id: -1 }).limit(5).lean(),
  ]);
  return {
    campaigns: all.length,
    draftCampaigns: all.filter((c) => c.status === "DRAFT").length,
    activeCampaigns: all.filter((c) => c.status === "ACTIVE").length,
    /** Influenceri care au acceptat cel puțin o campanie. */
    influencerCount: accepted.size,
    pendingInvitations,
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

/**
 * Același format pentru sponsor și influencer: aceleași chei, în aceeași ordine, cu id-urile din formular.
 * Influencerul primește `null` la câmpurile doar pentru brand (`budget`, `cpm`, `summary`) și doar livrabilul lui.
 */
async function describeCampaigns(campaigns: CampaignRow[], viewer: CampaignViewer) {
  if (campaigns.length === 0) return [];
  const sponsor = viewer.role === "BRAND";
  const creatorId = sponsor ? null : viewer.organizationId;
  const filter = creatorId ? { creatorId: new Types.ObjectId(creatorId) } : { status: { $in: SPONSOR_VISIBLE_STATUSES } };
  const campaignIds = campaigns.map(({ _id }) => _id);
  const visible = (campaign: CampaignRow) =>
    campaign.deliverables.filter((d) => !creatorId || String(d.creatorId) === creatorId);
  const organizationIds = campaigns.flatMap((campaign) => [
    campaign.brandId,
    ...(campaign.festivalId ? [campaign.festivalId] : []),
    ...visible(campaign).map((d) => d.creatorId),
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
  const now = new Date();

  return campaigns.map((campaign) => {
    const id = String(campaign._id);
    const statuses = campaign.deliverables.map(deliverableStatus);
    const count = (status: DeliverableStatus) => statuses.filter((s) => s === status).length;
    const reserved = campaign.deliverables
      .filter((d) => ["DRAFT", "INVITED", "ACCEPTED"].includes(deliverableStatus(d)))
      .reduce((sum, d) => sum + d.fee, 0);

    const deliverables = visible(campaign).map((deliverable) => {
      const creator = String(deliverable.creatorId);
      const creatorVideos = videosByCreator.get(`${id}:${creator}`) ?? [];
      return {
        // Câmpurile din formular (`deliverables[]`), în ordinea lor.
        creatorId: creator,
        slots: deliverable.slots.map(({ platform, count: slotCount }) => {
          const slotVideos = creatorVideos.filter((video) => video.platform === platform && video.slotNumber <= slotCount);
          return {
            platform,
            count: slotCount,
            notStartedCount: slotCount - slotVideos.length,
            videos: slotVideos.map(({ id: videoId, slotNumber, version, status }) => {
              let state: VideoState = status;
              if (sponsor && status === "SENT") state = "TO_APPROVE";
              if (status === "POSTED" && reportKeys.has(`${id}:${videoId}`)) state = "REPORT_READY";
              return { id: videoId, slotNumber, version, status, state };
            }),
          };
        }),
        deadline: deliverable.deadline,
        fee: deliverable.fee,
        expectedViews: deliverable.expectedViews,
        // Starea invitației.
        creatorName: names.get(creator) ?? null,
        status: deliverableStatus(deliverable),
        invitedAt: deliverable.invitedAt ?? null,
        expiresAt: deliverable.expiresAt ?? null,
        respondedAt: deliverable.respondedAt ?? null,
        declineReason: deliverable.declineReason ?? null,
        completedAt: deliverable.completedAt ?? null,
        history: (deliverable.history ?? []).map(({ type, at, by, reason, fee, deadline }) => ({
          type, at, by, reason: reason ?? null, fee: fee ?? null, deadline: deadline ?? null,
        })),
        trackingLink: links.get(`${id}:${creator}`) ?? null,
        actions: deliverableActions(campaign, deliverable, viewer, now),
      };
    });

    const data = {
      id,
      status: campaign.status,
      brandId: String(campaign.brandId),
      brandName: names.get(String(campaign.brandId)) ?? null,
      // Câmpurile din formular, în ordinea secțiunilor.
      title: campaign.title,
      product: campaign.product,
      description: campaign.description ?? null,
      festivalId: campaign.festivalId ? String(campaign.festivalId) : null,
      festivalName: campaign.festivalId ? names.get(String(campaign.festivalId)) ?? null : null,
      startsAt: campaign.startsAt ?? null,
      endsAt: campaign.endsAt ?? null,
      discountCode: campaign.discountCode ?? null,
      targetUrl: campaign.targetUrl ?? null,
      budget: campaign.budget as number | null,
      cpm: campaign.cpm as number | null,
      requirements: campaign.requirements.map(({ id: requirementId, type, text }) => ({ id: requirementId, type, text })),
      deliverables,
      // Starea campaniei.
      summary: {
        reservedBudget: reserved as number | null,
        remainingBudget: (campaign.budget - reserved) as number | null,
        ...Object.fromEntries(DELIVERABLE_STATUSES.map((status) => [status.toLowerCase(), count(status)])),
      } as Record<string, number | null>,
      publishedAt: campaign.publishedAt ?? null,
      completedAt: campaign.completedAt ?? null,
      cancelledAt: campaign.cancelledAt ?? null,
      cancelReason: campaign.cancelReason ?? null,
      createdAt: campaign.createdAt,
      updatedAt: campaign.updatedAt,
      permissions: {
        actions: campaignActions(campaign, viewer),
        editableFields: sponsor ? editableFields(campaign.status) : [],
      },
    };
    if (!sponsor) {
      // Aceleași chei, dar fără informațiile comerciale ale brandului.
      for (const field of BRAND_ONLY_FIELDS) (data as Record<string, unknown>)[field] = null;
      data.summary = Object.fromEntries(Object.keys(data.summary).map((key) => [key, null]));
    }
    return data;
  });
}
