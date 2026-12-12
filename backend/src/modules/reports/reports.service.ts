import { createHash, randomUUID } from "node:crypto";
import { Types } from "mongoose";
import { env } from "../../config/env.js";
import { redisEnabled } from "../../config/redis.js";
import { badRequest, conflict, notFound, serviceUnavailable } from "../../core/errors/httpErrors.js";
import { type Pagination, pageMeta, toSkip } from "../../core/utils/pagination.js";
import { CampaignModel } from "../campaigns/campaigns.model.js";
import { SubmissionModel } from "../submissions/submissions.model.js";
import { ReportModel, type Report } from "./reports.model.js";
import type { CreateReport } from "./reports.schema.js";
import type { ReportFacts } from "./reports.types.js";

type ReportRecord = Report & { _id: Types.ObjectId };

/** Cifrele principale ale unui raport gata, pentru liste (fără să încarce tot raportul). */
const SUMMARY_FIELDS = "campaignId submissionId milestone simulatedHours status score scheduledFor createdAt error";
const HIGHLIGHT_FIELDS = "data.metrics.views data.engagementRate data.ads.label data.source data.asOf data.simulation";
type Highlights = {
  metrics?: { views?: number | null }; engagementRate?: number | null; ads?: { label?: string | null };
  source?: string | null; asOf?: Date; simulation?: { scenario?: { label?: string } } | null;
};
export const HORIZON_HOURS = { NOW: null, "24H": 24, "7D": 168 } as const;

export function reportSummary(report: ReportRecord) {
  const data = report.status === "READY" ? report.data as Highlights | null : null;
  return {
    id: String(report._id), campaignId: String(report.campaignId),
    submissionId: report.submissionId ? String(report.submissionId) : null,
    milestone: report.milestone, simulatedHours: report.simulatedHours ?? null, status: report.status, score: report.score ?? null,
    scheduledFor: report.scheduledFor ?? null, createdAt: report.createdAt, error: report.error ?? null,
    highlights: data ? {
      views: data.metrics?.views ?? null,
      engagementRate: data.engagementRate ?? null,
      adsLabel: data.ads?.label ?? null,
      source: data.source ?? null,
      asOf: data.asOf ?? null,
      scenario: data.simulation?.scenario?.label ?? null,
    } : null,
  };
}

/**
 * Rapoartele postărilor proprii ale influencerului, într-o campanie în care e invitat.
 * Doar rezumatul și cifrele principale (raportul complet și PDF-ul rămân ale brandului).
 */
export async function listCreatorReports(creatorId: string, campaignId: string) {
  if (!await CampaignModel.exists({ _id: campaignId, "deliverables.creatorId": creatorId, status: { $ne: "DRAFT" } })) {
    throw notFound("Campania nu există.");
  }
  const own = await SubmissionModel.distinct("_id", { campaignId, creatorId });
  const reports = await ReportModel.find({ type: "CAMPAIGN", campaignId, submissionId: { $in: own } })
    .select(`${SUMMARY_FIELDS} ${HIGHLIGHT_FIELDS}`)
    .sort({ createdAt: -1, _id: -1 }).limit(100).lean();
  return reports.map(reportSummary);
}

export async function listReports(brandId: string, campaignId: string, pagination: Pagination) {
  if (!await CampaignModel.exists({ _id: campaignId, brandId })) throw notFound("Campania nu există.");
  const filter = { type: "CAMPAIGN", brandId, campaignId };
  const [results, total] = await Promise.all([
    ReportModel.find(filter).select(`${SUMMARY_FIELDS} ${HIGHLIGHT_FIELDS}`).sort({ createdAt: -1, _id: -1 })
      .skip(toSkip(pagination)).limit(pagination.limit).lean(),
    ReportModel.countDocuments(filter),
  ]);
  return { data: results.map(reportSummary), meta: pageMeta(pagination, total) };
}

export async function createReport(brandId: string, campaignId: string, input: CreateReport) {
  const campaign = await CampaignModel.findOne({ _id: campaignId, brandId }).select("festivalId").lean();
  if (!campaign) throw notFound("Campania nu există.");
  const candidates = await SubmissionModel.find({
    campaignId, status: "POSTED", "postLinks.0": { $exists: true },
    ...(input.submissionId ? { _id: input.submissionId } : {}),
  }).select("_id creatorId").limit(2).lean();
  if (input.submissionId && !candidates.length) throw notFound("Postarea nu există în campanie.");
  if (!candidates.length) throw conflict("Campania nu are încă postări pentru raport.");
  if (candidates.length > 1) throw badRequest("Alege postarea pentru care vrei raportul.");
  const simulatedHours = HORIZON_HOURS[input.horizon ?? "NOW"];
  if (simulatedHours && env.DATA_MODE !== "mock") throw badRequest("Simularea la 24 de ore / 7 zile e disponibilă doar în modul demo.");
  if (!redisEnabled) throw serviceUnavailable("Generarea rapoartelor necesită Redis.");
  const submissionId = candidates[0]!._id;
  const signature = JSON.stringify([brandId, campaignId, submissionId, input.requestId ?? randomUUID(), simulatedHours]);
  const _id = new Types.ObjectId(createHash("sha256").update(signature).digest("hex").slice(0, 24));
  const filter = { _id, brandId, campaignId, submissionId, milestone: "MANUAL" };
  const now = new Date();
  const report = await ReportModel.findOneAndUpdate(filter, {
    $setOnInsert: { ...filter, type: "CAMPAIGN", festivalId: campaign.festivalId, simulatedHours, creatorId: candidates[0]!.creatorId,
      scheduledFor: now, status: "PENDING", createdAt: now, updatedAt: now },
  }, { upsert: true, new: true, timestamps: false, runValidators: true }).catch(async (error: { code?: number }) => {
    if (error.code === 11000) return ReportModel.findOne(filter);
    throw error;
  });
  if (!report) throw conflict("Raportul nu a putut fi creat.");
  return reportSummary(report);
}

export async function getSponsorReport(brandId: string, id: string) {
  const report = await ReportModel.findOne({ _id: id, brandId, type: "CAMPAIGN" }).lean();
  if (!report) throw notFound("Raportul nu există.");
  return report;
}

type StoredData = Partial<Omit<ReportFacts, "brief">> & {
  brief?: Partial<ReportFacts["brief"]>;
};

/** Raportul complet al unei postări proprii, pentru influencer (aceleași cifre ca la brand, fără PDF). */
export async function getCreatorReport(creatorId: string, id: string) {
  const report = await ReportModel.findOne({ _id: id, type: "CAMPAIGN", creatorId }).lean()
    ?? await ReportModel.findOne({
      _id: id, type: "CAMPAIGN", creatorId: null,
      submissionId: { $in: await SubmissionModel.distinct("_id", { creatorId }) },
    }).lean();
  if (!report) throw notFound("Raportul nu există.");
  return report;
}

export function describeReport(report: ReportRecord, audience: "sponsor" | "influencer" = "sponsor") {
  const summary = reportSummary(report);
  const stored = report.status === "READY" ? report.data as StoredData | null : null;
  if (!stored) return { ...summary, data: null };
  const { mediaPaths, brief, ...data } = stored;
  // Influencerul vede media prin rutele propriei postări.
  const base = audience === "sponsor" ? `/api/sponsor/reports/${report._id}` : `/api/influencer/submissions/${report.submissionId}`;
  return {
    ...summary,
    data: {
      ...data,
      brief: brief ? {
        ...brief,
        requirements: brief.requirements?.map(({ framePath, ...requirement }) => ({
          ...requirement, frameUrl: framePath ? `${base}/frames/${encodeURIComponent(requirement.id)}` : null,
        })) ?? [],
      } : null,
      videoUrl: mediaPaths?.video ? `${base}/video` : null,
    },
    pdfUrl: audience === "sponsor" ? `${base}/pdf` : null,
  };
}

export function reportMediaPath(report: ReportRecord, requirementId?: string) {
  const data = report.status === "READY" ? report.data as StoredData | null : null;
  const path = requirementId
    ? data?.brief?.requirements?.find(({ id }) => id === requirementId)?.framePath
    : data?.mediaPaths?.video;
  if (!path) throw notFound("Fișierul raportului nu există.");
  return path;
}

/** Raport gata, căutat fără organizație (doar pentru pagina de print, după verificarea tokenului). */
export async function getReportForPrint(id: string) {
  const report = await ReportModel.findOne({ _id: id, status: "READY" }).lean();
  if (!report) throw notFound("Raportul nu există.");
  return report;
}

type HistoryData = {
  campaign?: { title?: string };
  creator?: { name?: string };
  platform?: string;
  postedAt?: Date;
  source?: string;
  metrics?: { views?: number | null };
  ads?: { label?: string | null };
};

/** Istoricul sponsorului: toate rapoartele gata, din toate campaniile, cele mai noi primele. */
export async function listHistory(brandId: string, pagination: Pagination, campaignId?: string) {
  const filter = { type: "CAMPAIGN", brandId, status: "READY", ...(campaignId ? { campaignId } : {}) };
  const [results, total] = await Promise.all([
    ReportModel.find(filter)
      .select("campaignId submissionId milestone status error score scheduledFor createdAt pdfPath data.campaign data.creator data.platform data.postedAt data.source data.metrics.views data.ads.label")
      .sort({ createdAt: -1, _id: -1 })
      .skip(toSkip(pagination))
      .limit(pagination.limit)
      .lean(),
    ReportModel.countDocuments(filter),
  ]);
  return {
    data: results.map((report) => {
      const d = (report.data ?? {}) as HistoryData;
      return {
        ...reportSummary(report),
        campaignTitle: d.campaign?.title ?? null,
        creatorName: d.creator?.name ?? null,
        platform: d.platform ?? null,
        postedAt: d.postedAt ?? null,
        views: d.metrics?.views ?? null,
        adsLabel: d.ads?.label ?? null,
        source: d.source ?? null,
        pdfUrl: `/api/sponsor/reports/${report._id}/pdf`,
        pdfReady: Boolean(report.pdfPath),
      };
    }),
    meta: pageMeta(pagination, total),
  };
}
