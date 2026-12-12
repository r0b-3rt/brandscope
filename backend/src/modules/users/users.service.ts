import { Types } from "mongoose";
import { notFound } from "../../core/errors/httpErrors.js";
import { CampaignModel, deliverableStatus } from "../campaigns/campaigns.model.js";
import { influencerCalendar, influencerEarnings, influencerScore } from "./influencerHome.service.js";
import { latestCampaignVideos, reportSource } from "../campaigns/campaigns.service.js";
import type { CampaignVideo, VideoViews } from "../campaigns/campaigns.types.js";
import { ConnectedAccountModel } from "../connected-accounts/connectedAccounts.model.js";
import { MetricSnapshotModel } from "../metrics/metricSnapshots.model.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { ReportModel } from "../reports/reports.model.js";
import type { UpdateInfluencerAccount } from "./users.types.js";

export async function influencerAccount(organizationId: string, email: string, update?: UpdateInfluencerAccount) {
  const scope = { _id: organizationId, type: "CREATOR" };
  const organizationQuery = update
    ? OrganizationModel.findOneAndUpdate(
      scope,
      { $set: { ...update, ...(update.niche === "" ? { niche: null } : {}) } },
      { new: true, runValidators: true },
    )
    : OrganizationModel.findOne(scope);
  const [organization, accounts] = await Promise.all([
    organizationQuery.select("name niche rating").lean(),
    ConnectedAccountModel.find({ organizationId }).select("platform handle followers source").sort({ platform: 1 }).lean(),
  ]);
  if (!organization) throw notFound("Contul de influencer nu există.");

  return {
    id: organizationId,
    email,
    name: organization.name,
    niche: organization.niche ?? null,
    rating: organization.rating ?? null,
    connectedAccounts: accounts.map(({ platform, handle, followers, source }) => ({
      platform, handle, followers: followers ?? null, source,
    })),
  };
}

export async function influencerDashboard(organizationId: string) {
  const creatorId = new Types.ObjectId(organizationId);
  // Ciornele sponsorului nu sunt vizibile influencerului.
  const allCampaigns = await CampaignModel.find({ "deliverables.creatorId": creatorId, status: { $ne: "DRAFT" } })
    .select("title status deliverables brandId startsAt endsAt").lean();
  // Cifrele de lucru (termene, vizualizări, câștiguri totale) țin doar de campaniile acceptate.
  const campaigns = allCampaigns.filter((campaign) => {
    const deliverable = campaign.deliverables.find((item) => item.creatorId.equals(creatorId));
    return deliverable && deliverableStatus(deliverable) === "ACCEPTED";
  });
  const campaignIds = campaigns.map(({ _id }) => _id);
  const videos = await latestCampaignVideos(campaignIds, { creatorId, status: "POSTED" });
  const submissionIds = videos.map(({ id }) => new Types.ObjectId(id));

  const [views, reports] = await Promise.all([
    MetricSnapshotModel.aggregate<VideoViews & { _id: Types.ObjectId }>([
      { $match: { submissionId: { $in: submissionIds } } },
      { $sort: { capturedAt: -1, _id: -1 } },
      { $group: {
        _id: "$submissionId",
        views: { $first: "$views" },
        capturedAt: { $first: "$capturedAt" },
        source: { $first: "$source" },
      } },
    ]),
    ReportModel.find({
      campaignId: { $in: campaignIds },
      submissionId: { $in: submissionIds },
      type: "CAMPAIGN",
      status: "READY",
      score: { $type: "number" },
    }).select("campaignId submissionId score createdAt data.source").lean(),
  ]);
  const viewByVideo = new Map(views.map(({ _id, ...view }) => [String(_id), view]));
  const videosByCampaign = new Map<string, CampaignVideo[]>();
  for (const video of videos) {
    const key = String(video.campaignId);
    const group = videosByCampaign.get(key) ?? [];
    group.push(video);
    videosByCampaign.set(key, group);
  }

  const deadlines = [];
  const eligibleVideos = new Map<string, string>();
  let earned = 0;
  let expectedViews = 0;
  let postedVideos = 0;
  let totalViews = 0;
  let measuredVideos = 0;
  const viewSources = new Set<VideoViews["source"]>();
  let bestVideo: (VideoViews & { submissionId: string; campaignId: string; title: string; platform: CampaignVideo["platform"] }) | null = null;

  for (const campaign of campaigns) {
    const id = String(campaign._id);
    const deliverable = campaign.deliverables.find((item) => item.creatorId.equals(creatorId));
    if (!deliverable) continue;
    const validVideos = (videosByCampaign.get(id) ?? []).filter(({ platform, slotNumber }) =>
      deliverable.slots.some((slot) => slot.platform === platform && slotNumber <= slot.count),
    );
    const plannedSlots = deliverable.slots.reduce((total, slot) => total + slot.count, 0);
    const remainingSlots = plannedSlots - validVideos.length;
    if (plannedSlots > 0 && remainingSlots === 0) earned += deliverable.fee;
    if (campaign.status === "ACTIVE" && remainingSlots > 0) {
      deadlines.push({ campaignId: id, title: campaign.title, deadline: deliverable.deadline, remainingSlots });
    }

    const tracksGoal = campaign.status === "ACTIVE" || campaign.status === "COMPLETED";
    if (tracksGoal) {
      expectedViews += deliverable.expectedViews;
      postedVideos += validVideos.length;
    }
    for (const video of validVideos) {
      eligibleVideos.set(video.id, id);
      const view = viewByVideo.get(video.id);
      if (!view) continue;
      if (tracksGoal) {
        totalViews += view.views;
        measuredVideos++;
        viewSources.add(view.source);
      }
      if (!bestVideo || view.views > bestVideo.views ||
        (view.views === bestVideo.views && video.id < bestVideo.submissionId)) {
        bestVideo = { ...view, submissionId: video.id, campaignId: id, title: campaign.title, platform: video.platform };
      }
    }
  }

  const scoredReports = reports.filter((report) =>
    report.score != null && eligibleVideos.get(String(report.submissionId)) === String(report.campaignId),
  );
  // Istoricul notelor, în ordinea în care au apărut rapoartele (pentru graficul din dashboard).
  const titleByCampaign = new Map(campaigns.map(({ _id, title }) => [String(_id), title]));
  const scoreHistory = scoredReports
    .map((report) => ({
      campaignId: String(report.campaignId),
      title: titleByCampaign.get(String(report.campaignId)) ?? "",
      score: report.score as number,
      at: report.createdAt,
    }))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const averageScore = scoredReports.length
    ? scoredReports.reduce((sum, { score }) => sum + (score ?? 0), 0) / scoredReports.length
    : null;
  const [calendar, score] = await Promise.all([
    influencerCalendar(creatorId, allCampaigns),
    influencerScore(creatorId),
  ]);
  const pendingInvitations = allCampaigns.filter((campaign) => {
    const deliverable = campaign.deliverables.find((item) => item.creatorId.equals(creatorId));
    return campaign.status === "ACTIVE" && deliverable && deliverableStatus(deliverable) === "INVITED" &&
      (!deliverable.expiresAt || deliverable.expiresAt > new Date());
  }).length;
  return {
    // Pagina „Acasă”: calendar, nota cu variația pe 30 de zile, graficul notei, câștigurile pe 30 de zile.
    calendar,
    score,
    earnings: influencerEarnings(creatorId, campaigns),
    pendingInvitations,
    earned,
    averageScore,
    scoreSources: [...new Set(scoredReports.map(({ data }) => reportSource(data)))],
    scoreHistory,
    deadlines: deadlines.sort((a, b) => a.deadline.getTime() - b.deadline.getTime()),
    viewProgress: {
      views: measuredVideos || postedVideos === 0 ? totalViews : null,
      expectedViews,
      ratio: expectedViews > 0 && measuredVideos === postedVideos ? totalViews / expectedViews : null,
      postedVideos,
      measuredVideos,
      sources: [...viewSources],
    },
    bestVideo,
  };
}
