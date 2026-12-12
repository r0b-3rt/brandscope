import { Types } from "mongoose";
import { conflict, notFound } from "../../core/errors/httpErrors.js";
import { festivalProfit } from "../../core/utils/metrics.js";
import { CampaignModel, deliverableStatus } from "../campaigns/campaigns.model.js";
import { festivalStands, heatmap, standPostEffect, trafficSources } from "../live/live.service.js";
import { StandModel } from "../live/stands.model.js";
import { latestViews } from "../metrics/latestViews.js";
import { MembershipModel } from "../organizations/memberships.model.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { ReportModel, type Report } from "../reports/reports.model.js";
import { SensorCountModel } from "../sensors/sensorCounts.model.js";
import { SubmissionModel } from "../submissions/submissions.model.js";
import { UserModel } from "../users/users.model.js";

const DAY = 24 * 3_600_000;
type ReportRecord = Report & { _id: Types.ObjectId };

export function festivalReportSummary(report: ReportRecord) {
  return {
    id: String(report._id), type: report.type, milestone: report.milestone, status: report.status, score: report.score ?? null,
    standId: report.standId ? String(report.standId) : null, campaignId: report.campaignId ? String(report.campaignId) : null,
    createdAt: report.createdAt, pdfUrl: `/api/festival/reports/${report._id}/pdf`,
  };
}

export async function festivalDashboard(festivalId: string, now = new Date()) {
  const [festival, stands, campaigns] = await Promise.all([
    OrganizationModel.findOne({ _id: festivalId, type: "FESTIVAL" }).lean(),
    StandModel.find({ festivalId }).select("brandId fee calibration").lean(),
    CampaignModel.find({ festivalId, status: { $ne: "DRAFT" } }).select("brandId deliverables.creatorId deliverables.status").lean(),
  ]);
  if (!festival) throw notFound("Festivalul nu există.");
  const sponsors = new Set([...stands.map((s) => String(s.brandId)), ...campaigns.map((c) => String(c.brandId))]);
  const influencers = new Set(campaigns.flatMap((c) => c.deliverables
    .filter((d) => deliverableStatus(d) === "ACCEPTED").map((d) => String(d.creatorId))));
  const posts = await SubmissionModel.countDocuments({ campaignId: { $in: campaigns.map((c) => c._id) }, status: "POSTED" });
  const fees = stands.map((s) => s.fee);
  const calibration = new Map(stands.map((s) => [String(s._id), s.calibration]));
  const traffic24h = await SensorCountModel.aggregate<{ _id: Types.ObjectId; total: number }>([
    { $match: { standId: { $in: stands.map((s) => s._id) }, minute: { $gte: new Date(now.getTime() - DAY), $lte: now }, source: { $in: trafficSources() } } },
    { $group: { _id: "$standId", total: { $sum: "$count" } } },
  ]);
  const reports = await ReportModel.find({ festivalId, status: "READY" }).select("-data").sort({ createdAt: -1 }).limit(5).lean();
  const live = await heatmap(festivalId, now);
  return {
    festival: { id: festivalId, name: festival.name, startsAt: festival.startsAt ?? null, endsAt: festival.endsAt ?? null },
    sponsors: sponsors.size,
    influencers: influencers.size,
    stands: stands.length,
    posts,
    profit: { standFees: fees.reduce((a, b) => a + b, 0), costs: festival.costs ?? 0, profit: festivalProfit(fees, festival.costs ?? 0) },
    traffic: {
      last24h: Math.round(traffic24h.reduce((s, t) => s + t.total * (calibration.get(String(t._id)) ?? 1), 0)),
      last15min: Math.round(live.stands.reduce((s, r) => s + r.estimate, 0)),
      standsOnline: live.stands.filter((s) => s.online).length,
      label: live.label,
    },
    recentReports: reports.map(festivalReportSummary),
  };
}

export async function festivalSponsors(festivalId: string, now = new Date()) {
  const stands = await festivalStands(festivalId);
  const ids = stands.map((s) => s._id);
  const [traffic, campaigns, reports] = await Promise.all([
    SensorCountModel.aggregate<{ _id: Types.ObjectId; day: number; total: number }>([
      { $match: { standId: { $in: ids }, minute: { $gte: new Date(now.getTime() - DAY), $lte: now }, source: { $in: trafficSources() } } },
      { $group: { _id: "$standId", total: { $sum: "$count" } } },
    ]),
    CampaignModel.find({ festivalId }).select("brandId").lean(),
    ReportModel.find({ festivalId, type: "STAND", status: "READY" }).select("standId createdAt").sort({ createdAt: -1 }).lean(),
  ]);
  const posted = await SubmissionModel.aggregate<{ _id: Types.ObjectId; posts: number }>([
    { $match: { campaignId: { $in: campaigns.map((c) => c._id) }, status: "POSTED" } },
    { $lookup: { from: "campaigns", localField: "campaignId", foreignField: "_id", as: "c" } },
    { $group: { _id: { $first: "$c.brandId" }, posts: { $sum: 1 } } },
  ]);
  const t = new Map(traffic.map((x) => [String(x._id), x.total]));
  const p = new Map(posted.map((x) => [String(x._id), x.posts]));
  const c = new Map<string, number>();
  for (const camp of campaigns) c.set(String(camp.brandId), (c.get(String(camp.brandId)) ?? 0) + 1);
  return stands.map((s) => {
    const last = reports.find((r) => String(r.standId) === String(s._id));
    return {
      standId: String(s._id), standName: s.name, brandId: String(s.brandId), brandName: s.brandName,
      x: s.x, y: s.y, fee: s.fee, calibration: s.calibration, lastSeenAt: s.lastSeenAt ?? null,
      traffic24h: Math.round((t.get(String(s._id)) ?? 0) * s.calibration),
      campaigns: c.get(String(s.brandId)) ?? 0, posts: p.get(String(s.brandId)) ?? 0,
      lastReport: last ? { id: String(last._id), createdAt: last.createdAt } : null,
    };
  });
}

/** Postările din campaniile festivalului, cu vizualizări și traficul la standul brandului înainte/după. */
export async function festivalInfluencers(festivalId: string, now = new Date()) {
  const campaigns = await CampaignModel.find({ festivalId }).select("title brandId").lean();
  const videos = await SubmissionModel.find({ campaignId: { $in: campaigns.map((c) => c._id) }, status: "POSTED", "postLinks.0": { $exists: true } })
    .select("campaignId creatorId platform postLinks").lean();
  const orgIds = [...videos.map((v) => v.creatorId), ...campaigns.map((c) => c.brandId)];
  const [orgs, stands] = await Promise.all([
    OrganizationModel.find({ _id: { $in: orgIds } }).select("name rating niche").lean(),
    StandModel.find({ festivalId }).select("brandId calibration name").lean(),
  ]);
  const org = new Map(orgs.map((o) => [String(o._id), o]));
  const campaignById = new Map(campaigns.map((c) => [String(c._id), c]));
  const rows = await Promise.all(videos.map(async (v) => {
    const campaign = campaignById.get(String(v.campaignId))!;
    const stand = stands.find((s) => s.brandId.equals(campaign.brandId));
    const post = v.postLinks[0]!;
    const views = await latestViews(v._id, v.platform, now);
    const creator = org.get(String(v.creatorId));
    return {
      submissionId: String(v._id), creatorId: String(v.creatorId), creatorName: creator?.name ?? null,
      creatorRating: creator?.rating ?? null, brandName: org.get(String(campaign.brandId))?.name ?? null,
      campaignTitle: campaign.title, platform: v.platform, url: post.url, postedAt: post.postedAt,
      views: views?.views ?? null, viewsSource: views?.source ?? null, viewsAt: views?.capturedAt ?? null,
      stand: stand ? { id: String(stand._id), name: stand.name } : null,
      trafficEffect: stand ? await standPostEffect(stand, post.postedAt, now) : null,
    };
  }));
  return rows.sort((a, b) => b.postedAt.getTime() - a.postedAt.getTime());
}

export async function festivalAccount(festivalId: string) {
  const festival = await OrganizationModel.findOne({ _id: festivalId, type: "FESTIVAL" }).lean();
  if (!festival) throw notFound("Festivalul nu există.");
  return { id: festivalId, name: festival.name, startsAt: festival.startsAt ?? null, endsAt: festival.endsAt ?? null, costs: festival.costs ?? 0 };
}

export async function updateFestivalAccount(festivalId: string, input: { name?: string; startsAt?: Date | null; endsAt?: Date | null; costs?: number }) {
  const festival = await OrganizationModel.findOne({ _id: festivalId, type: "FESTIVAL" });
  if (!festival) throw notFound("Festivalul nu există.");
  festival.set(input);
  await festival.save();
  return festivalAccount(festivalId);
}

export async function festivalMembers(festivalId: string) {
  const members = await MembershipModel.find({ organizationId: festivalId }).sort({ role: -1, createdAt: 1 }).lean();
  const users = await UserModel.find({ _id: { $in: members.map((m) => m.userId) } }).select("email").lean();
  const email = new Map(users.map((u) => [String(u._id), u.email]));
  return members.map((m) => ({ id: String(m._id), email: email.get(String(m.userId)) ?? null, role: m.role, canViewStats: m.canViewStats, createdAt: m.createdAt }));
}

export async function updateFestivalMember(festivalId: string, membershipId: string, canViewStats: boolean) {
  const member = await MembershipModel.findOne({ _id: membershipId, organizationId: festivalId });
  if (!member) throw notFound("Membrul nu există.");
  if (member.role === "OWNER") throw conflict("Proprietarul vede mereu statisticile.");
  member.canViewStats = canViewStats;
  await member.save();
  return (await festivalMembers(festivalId)).find((m) => m.id === membershipId)!;
}

/** Festivalul vede rapoartele de stand și rapoartele de campanie din festivalul lui. */
export async function getFestivalReport(festivalId: string, id: string) {
  const report = await ReportModel.findOne({ _id: id, festivalId }).lean();
  if (!report) throw notFound("Raportul nu există.");
  return report;
}

export function describeFestivalReport(report: ReportRecord) {
  const data = report.status === "READY" ? (report.data as Record<string, unknown> | null) : null;
  if (!data) return { ...festivalReportSummary(report), data: null };
  // Clipurile și cadrele rămân accesibile doar sponsorului; festivalul vede cifrele.
  const { mediaPaths: _media, ...rest } = data as { mediaPaths?: unknown; brief?: { requirements?: Record<string, unknown>[] } };
  const brief = (rest as { brief?: { requirements?: Record<string, unknown>[] } }).brief;
  return {
    ...festivalReportSummary(report),
    data: {
      ...rest,
      ...(brief ? { brief: { ...brief, requirements: brief.requirements?.map(({ framePath: _f, ...r }) => ({ ...r, frameUrl: null })) ?? [] } } : {}),
      videoUrl: null,
    },
  };
}

export function assertOwnStand(festivalId: string, standId: string) {
  return StandModel.exists({ _id: standId, festivalId }).then((exists) => {
    if (!exists) throw notFound("Standul nu există.");
  });
}

