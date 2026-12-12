import type { Types } from "mongoose";
import { conflict, notFound } from "../../core/errors/httpErrors.js";
import { bucharestDayStart, bucharestParts } from "../../core/utils/dates.js";
import { CampaignModel } from "../campaigns/campaigns.model.js";
import { TRAFFIC_LABEL, standPostEffect, trafficSources } from "../live/live.service.js";
import { StandModel } from "../live/stands.model.js";
import { latestViews } from "../metrics/latestViews.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { ReportModel } from "../reports/reports.model.js";
import { SalesUploadModel } from "../sales-data/salesUploads.model.js";
import { SensorCountModel } from "../sensors/sensorCounts.model.js";
import { SubmissionModel } from "../submissions/submissions.model.js";

const round1 = (v: number) => Math.round(v * 10) / 10;
const DAY = 24 * 3_600_000;

/** Perioada raportului: zilele festivalului până acum, sau ultimele 7 zile dacă nu sunt setate. */
function reportPeriod(festival: { startsAt?: Date | null; endsAt?: Date | null }, now: Date) {
  const to = festival.endsAt && festival.endsAt < now ? festival.endsAt : now;
  const from = festival.startsAt && festival.startsAt < to ? festival.startsAt : new Date(to.getTime() - 7 * DAY);
  return { from, to };
}

/** Datele înghețate ale raportului de stand: trafic, postările brandului, vânzări. */
export async function buildStandReportData(festivalId: string, standId: string, now = new Date()) {
  const [festival, stand] = await Promise.all([
    OrganizationModel.findOne({ _id: festivalId, type: "FESTIVAL" }).lean(),
    StandModel.findOne({ _id: standId, festivalId }).lean(),
  ]);
  if (!festival || !stand) throw notFound("Standul nu există.");
  const brand = await OrganizationModel.findById(stand.brandId).select("name").lean();
  const { from, to } = reportPeriod(festival, now);

  const hourly = await SensorCountModel.aggregate<{ _id: { at: Date; source: string }; total: number; minutes: number }>([
    { $match: { standId: stand._id, minute: { $gte: from, $lt: to }, source: { $in: trafficSources() } } },
    { $group: { _id: { at: { $dateTrunc: { date: "$minute", unit: "hour" } }, source: "$source" }, total: { $sum: "$count" }, minutes: { $sum: 1 } } },
    { $sort: { "_id.at": 1 } },
  ]);
  // Dacă există și ESP32, și simulator, raportul folosește doar ESP32.
  const source = hourly.some((h) => h._id.source === "ESP32") ? "ESP32" : hourly.length ? "SIMULATOR" : null;
  const hours = hourly.filter((h) => h._id.source === source).map((h) => ({ at: h._id.at, estimate: round1(h.total * stand.calibration), minutes: h.minutes }));
  const perDay = new Map<number, number>();
  for (const h of hours) {
    const day = bucharestDayStart(h.at).getTime();
    perDay.set(day, round1((perDay.get(day) ?? 0) + h.estimate));
  }
  const peak = hours.reduce<(typeof hours)[number] | null>((best, h) => (!best || h.estimate > best.estimate ? h : best), null);
  const total = round1(hours.reduce((s, h) => s + h.estimate, 0));

  // Postările brandului din campaniile acestui festival.
  const campaigns = await CampaignModel.find({ brandId: stand.brandId, festivalId }).select("title discountCode").lean();
  const videos = await SubmissionModel.find({ campaignId: { $in: campaigns.map((c) => c._id) }, status: "POSTED", "postLinks.0": { $exists: true } })
    .select("campaignId creatorId platform postLinks").lean();
  const creators = await OrganizationModel.find({ _id: { $in: videos.map((v) => v.creatorId) } }).select("name").lean();
  const creatorNames = new Map(creators.map((c) => [String(c._id), c.name]));
  const titles = new Map(campaigns.map((c) => [String(c._id), c.title]));
  const posts = await Promise.all(videos.map(async (v) => {
    const post = v.postLinks[0]!;
    const views = await latestViews(v._id, v.platform, now);
    return {
      submissionId: String(v._id), campaignTitle: titles.get(String(v.campaignId)) ?? null,
      creatorName: creatorNames.get(String(v.creatorId)) ?? null, platform: v.platform, url: post.url, postedAt: post.postedAt,
      views: views?.views ?? null, viewsSource: views?.source ?? null,
      trafficEffect: await standPostEffect(stand, post.postedAt, now),
    };
  }));
  posts.sort((a, b) => a.postedAt.getTime() - b.postedAt.getTime());

  const uploads = await SalesUploadModel.find({ standId: stand._id, status: "PROCESSED" }).select("entries source").lean();
  const entries = uploads.flatMap((u) => u.entries.filter((e) => e.from >= from && e.to <= to).map((e) => ({ ...e, source: u.source ?? "MANUAL" })));
  const withCode = entries.filter((e) => e.discountCode);

  return {
    kind: "STAND" as const,
    festival: { name: festival.name },
    stand: { name: stand.name, x: stand.x, y: stand.y, fee: stand.fee, calibration: stand.calibration },
    brand: { name: brand?.name ?? null },
    period: { from, to },
    source,
    traffic: {
      label: TRAFFIC_LABEL,
      total,
      hoursWithData: hours.length,
      averagePerHour: hours.length ? round1(total / hours.length) : null,
      peakHour: peak ? { at: peak.at, estimate: peak.estimate, localHour: bucharestParts(peak.at).hour } : null,
      perDay: [...perDay.entries()].map(([day, estimate]) => ({ day: new Date(day), estimate })),
      hourly: hours.map(({ at, estimate }) => ({ at, estimate })),
    },
    posts,
    sales: entries.length ? {
      source: entries.some((e) => e.source === "MOCK") ? "MOCK" : "MANUAL",
      quantity: entries.reduce((s, e) => s + e.quantity, 0),
      amount: entries.reduce((s, e) => s + e.amount, 0),
      codeUses: withCode.reduce((s, e) => s + e.quantity, 0),
      codeRevenue: withCode.reduce((s, e) => s + e.amount, 0),
    } : null,
    generatedAt: now,
  };
}

/** Raportul se generează pe loc (doar agregări în baza de date) și se îngheață. */
export async function createStandReport(festivalId: string, standId: string, now = new Date()) {
  const stand = await StandModel.findOne({ _id: standId, festivalId }).select("brandId").lean();
  if (!stand) throw notFound("Standul nu există.");
  const data = await buildStandReportData(festivalId, standId, now);
  if (!data.source && !data.posts.length && !data.sales) throw conflict("Standul nu are încă date de trafic, postări sau vânzări.");
  return ReportModel.create({
    type: "STAND", standId: stand._id, festivalId, brandId: stand.brandId as Types.ObjectId,
    milestone: "MANUAL", status: "READY", scheduledFor: now, data,
  });
}
