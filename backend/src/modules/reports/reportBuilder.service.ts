import { basename } from "node:path";
import { z } from "zod";
import { env } from "../../config/env.js";
import { notFound } from "../../core/errors/httpErrors.js";
import {
  adViewsEquivalent, adsComparisonRatio, COMPONENT_LABELS, computeScore, engagementRate,
  formatMultiplier, trafficEffect, viewsProgress,
} from "../../core/utils/metrics.js";
import { generateGroundedText } from "../../integrations/ai/llm.client.js";
import { CampaignModel, deliverableStatus } from "../campaigns/campaigns.model.js";
import { StandModel } from "../live/stands.model.js";
import { MetricSnapshotModel, type MetricSnapshot } from "../metrics/metricSnapshots.model.js";
import { collectMockSnapshots, snapshotSources } from "../metrics/metricSnapshots.service.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { SalesUploadModel } from "../sales-data/salesUploads.model.js";
import { SensorCountModel } from "../sensors/sensorCounts.model.js";
import { SubmissionModel } from "../submissions/submissions.model.js";
import { TrackingLinkModel } from "../tracking/trackingLinks.model.js";
import type { ReportDocument } from "./reports.model.js";
import type { ReportFacts, ReportSnapshot } from "./reports.types.js";

const HOUR = 60 * 60 * 1000;
const text = z.string().trim().min(1).max(600);
const narrativeSchema = z.object({
  summary: text,
  strengths: z.array(text).max(4),
  improvements: z.array(text).max(4),
  recommendation: text,
});

export function calculateReport(facts: ReportFacts) {
  const { snapshot, brief, adsBudget, cpm, expectedViews } = facts;
  const metrics = {
    views: snapshot?.views ?? null, likes: snapshot?.likes ?? null, comments: snapshot?.comments ?? null,
    shares: snapshot?.shares ?? null, saves: snapshot?.saves ?? null,
  };
  const unavailable = Object.entries(metrics).filter(([, value]) => value === null).map(([field]) => field);
  const sentimentPositive = snapshot && snapshot.source !== "REAL" ? snapshot.sentimentPositive ?? null : null;
  const rate = engagementRate(metrics.views, metrics);
  const ratio = adsComparisonRatio(metrics.views, adsBudget, cpm);
  const score = computeScore({
    ...metrics, expectedViews, cost: adsBudget, cpm, sentimentPositive,
    requirementsPassed: brief.passed, requirementsTotal: brief.total,
  });

  return {
    ...facts,
    source: snapshot?.source ?? (brief.source === "MOCK" ? "MOCK" as const : null),
    capturedAt: snapshot?.capturedAt ?? null,
    metrics,
    unavailable,
    engagementRate: rate,
    viewsProgress: metrics.views === null ? null : viewsProgress(metrics.views, expectedViews),
    sentiment: sentimentPositive === null ? null : { positive: sentimentPositive, source: snapshot!.source },
    ads: { adViews: adViewsEquivalent(adsBudget, cpm), ratio, label: ratio === null ? null : formatMultiplier(ratio) },
    score,
  };
}

export function templateNarrative(facts: ReturnType<typeof calculateReport>) {
  const { metrics, brief, ads, score } = facts;
  return {
    source: "template" as const,
    summary: metrics.views === null
      ? "Vizualizările nu erau disponibile la momentul raportului."
      : `Postarea a înregistrat ${metrics.views} vizualizări${ads.label ? `, adică ${ads.label} echivalentul reclamelor plătite` : ""}.`,
    strengths: brief.passed && brief.total ? [`Clipul a îndeplinit ${brief.passed} din ${brief.total} cerințe verificate.`] : [],
    improvements: score.missing.map((key) => `Componentă indisponibilă pentru notă · ${COMPONENT_LABELS[key]}.`),
    recommendation: metrics.views === null
      ? "Generează un raport nou după ce sunt disponibile cifrele postării."
      : "Compară rezultatul cu obiectivul de vizualizări și verifică cerințele din checklist înaintea următoarei colaborări.",
  };
}

async function generateNarrative(facts: ReturnType<typeof calculateReport>) {
  const { metrics, expectedViews, engagementRate, ads, score, brief, sentiment, tracking, sales } = facts;
  const result = await generateGroundedText(narrativeSchema, [
    "Scrie în română rezumatul, ce a mers, ce poate fi îmbunătățit și o recomandare pentru raportul sponsorului.",
    "Folosește exclusiv valorile primite. Nu inventa cifre și nu atribui creșteri de trafic sau vânzări clipului.",
    "Valorile null sunt indisponibile. Menționează componentele lipsă dacă scrii despre notă.",
  ].join(" "), {
    metrics, expectedViews, engagementRate,
    ads: { ...ads, equivalentRounded: ads.adViews === null ? null : Math.round(ads.adViews) },
    score: score.score, scaleMax: 10, missing: score.missing.map((key) => COMPONENT_LABELS[key]),
    brief: { passed: brief.passed, total: brief.total },
    sentimentPercent: sentiment ? Math.round(sentiment.positive * 100) : null,
    clicks: tracking?.clicks ?? null, codeUses: sales?.codeUses ?? null, source: facts.source,
  }, (narrative) => [narrative.summary, ...narrative.strengths, ...narrative.improvements, narrative.recommendation]);
  return result ? { ...result, source: "ai" as const } : templateNarrative(facts);
}

export async function buildCampaignReport(report: ReportDocument) {
  const video = await SubmissionModel.findOne({
    _id: report.submissionId, campaignId: report.campaignId, status: "POSTED",
  }).lean();
  const post = video?.postLinks[0];
  if (!video || !post) throw notFound("Postarea lipsește.");
  const campaign = await CampaignModel.findById(video.campaignId).lean();
  const deliverable = campaign?.deliverables.find(({ creatorId }) => creatorId.equals(video.creatorId));
  if (!campaign || !deliverable || !campaign.brandId.equals(report.brandId)) throw notFound("Campania lipsește.");

  const asOf = report.scheduledFor ?? report.createdAt;
  const generatedAt = new Date();
  await collectMockSnapshots(video, deliverable.expectedViews, asOf);
  const snapshotFilter = { submissionId: video._id, platform: video.platform, capturedAt: { $gte: post.postedAt, $lte: asOf } };
  const [snapshot, creator, tracking, stand] = await Promise.all([
    latestReportSnapshot(snapshotFilter),
    OrganizationModel.findById(video.creatorId).select("name").lean(),
    TrackingLinkModel.findOne({ campaignId: campaign._id, creatorId: video.creatorId }).sort({ _id: 1 }).lean(),
    campaign.festivalId ? StandModel.findOne({ brandId: campaign.brandId, festivalId: campaign.festivalId }).sort({ _id: 1 }).lean() : null,
  ]);
  const [snapshots, sales, impact] = await Promise.all([
    snapshot ? MetricSnapshotModel.find({ ...snapshotFilter, source: snapshot.source })
      .select("capturedAt views source").sort({ capturedAt: -1, _id: -1 }).limit(400).lean() : [],
    campaign.discountCode && (!campaign.festivalId || stand)
      ? reportSales(campaign.brandId, stand?._id ?? null, campaign.discountCode, post.postedAt, asOf) : null,
    stand ? reportTraffic(stand._id, post.postedAt, asOf, stand.calibration) : null,
  ]);
  const results = new Map(video.analysis?.requirements.map((item) => [item.requirementId, item]));
  const requirements = campaign.requirements.map(({ id, text }) => {
    const item = results.get(id);
    return { id, text, passed: item?.passed ?? null, second: item?.second ?? null,
      evidence: item?.evidence ?? null, framePath: item?.framePath ?? null };
  });
  const trackingSource = tracking?.source ?? (video.analysis?.source === "MOCK" ? "MOCK" : "REAL");
  const facts = calculateReport({
    campaign: { title: campaign.title, product: campaign.product },
    creator: { name: creator?.name ?? "Influencer" },
    asOf, generatedAt, platform: video.platform, postedAt: post.postedAt, postUrl: post.url,
    snapshot: snapshot ? snapshotFields(snapshot) : null,
    history: snapshots.reverse().map(({ source, capturedAt, views }) => ({ source, capturedAt, views })),
    expectedViews: deliverable.expectedViews, fee: deliverable.fee,
    adsBudget: campaign.deliverables.filter((d) => deliverableStatus(d) === "ACCEPTED").length > 1
      ? deliverable.fee : campaign.budget, cpm: campaign.cpm,
    brief: {
      summary: video.analysis?.summary ?? null, source: video.analysis?.source ?? null,
      passed: requirements.length && requirements.every(({ passed }) => passed !== null)
        ? requirements.filter(({ passed }) => passed).length : null,
      total: requirements.length, requirements,
    },
    tracking: tracking && (trackingSource !== "MOCK" || env.DATA_MODE === "mock") ? {
      code: tracking.code, clicks: tracking.clicks, observedAt: generatedAt,
      discountCode: tracking.discountCode ?? null,
      source: trackingSource,
    } : null,
    sales, trafficEffect: impact,
    mediaPaths: { video: video.video.previewPath ?? video.video.path },
  });
  return { ...facts, narrative: await generateNarrative(facts) };
}

async function latestReportSnapshot(filter: Pick<MetricSnapshot, "submissionId" | "platform"> & {
  capturedAt: { $gte: Date; $lte: Date };
}) {
  const available = snapshotSources();
  const measured = await MetricSnapshotModel.findOne({ ...filter, source: { $in: available.filter((source) => source !== "MOCK") } })
    .sort({ capturedAt: -1, _id: -1 }).lean();
  if (measured || !available.includes("MOCK")) return measured;
  return MetricSnapshotModel.findOne({ ...filter, source: "MOCK" }).sort({ capturedAt: -1, _id: -1 }).lean();
}

function snapshotFields(snapshot: MetricSnapshot): ReportSnapshot {
  const { capturedAt, source, views, likes, comments, shares, saves, sentimentPositive } = snapshot;
  return {
    capturedAt, source, views, likes: likes ?? null, comments: comments ?? null,
    shares: shares ?? null, saves: snapshot.platform === "TIKTOK" && source === "REAL" ? null : saves ?? null, sentimentPositive: sentimentPositive ?? null,
  };
}

async function reportSales(
  brandId: ReportDocument["brandId"], standId: ReportDocument["standId"], code: string, from: Date, to: Date,
): Promise<ReportFacts["sales"]> {
  const window = { discountCode: code, from: { $gte: from }, to: { $lte: to } };
  const uploads = await SalesUploadModel.find({
    brandId, standId, status: "PROCESSED", entries: { $elemMatch: window },
  }).select("source filePath entries").lean();
  const entries = new Map<string, { quantity: number; amount: number; source: "MOCK" | "MANUAL" }>();
  for (const upload of uploads) {
    const source = upload.source ?? (/^demo-.*\.pdf$/i.test(basename(upload.filePath)) ? "MOCK" : "MANUAL");
    if (source === "MOCK" && env.DATA_MODE !== "mock") continue;
    for (const entry of upload.entries) {
      if (entry.discountCode !== code || entry.from < from || entry.to > to) continue;
      const key = JSON.stringify([entry.from, entry.to, entry.product, entry.quantity, entry.amount]);
      if (!entries.has(key) || source === "MANUAL") {
        entries.set(key, { quantity: entry.quantity, amount: entry.amount, source });
      }
    }
  }
  if (!entries.size) return null;
  const values = [...entries.values()];
  return {
    codeUses: values.reduce((total, entry) => total + entry.quantity, 0),
    codeRevenue: values.reduce((total, entry) => total + entry.amount, 0),
    source: values.some((entry) => entry.source === "MOCK") ? "MOCK" : "MANUAL",
  };
}

async function reportTraffic(
  standId: NonNullable<ReportDocument["standId"]>, postedAt: Date, asOf: Date, calibration: number,
): Promise<ReportFacts["trafficEffect"]> {
  const end = new Date(postedAt.getTime() + 3 * HOUR);
  if (end > asOf) return null;
  const counts = await SensorCountModel.find({
    standId, minute: { $gte: new Date(postedAt.getTime() - HOUR), $lt: end },
    source: { $in: env.DATA_MODE === "mock" ? ["ESP32", "SIMULATOR"] : ["ESP32"] },
  }).select("minute count source").lean();
  for (const source of ["ESP32", "SIMULATOR"] as const) {
    const matching = counts.filter((count) => count.source === source);
    if (!matching.length) continue;
    const effect = trafficEffect(matching, postedAt, calibration);
    if (effect.coverage.beforeMinutes && effect.coverage.afterMinutes) return { ...effect, source };
  }
  return null;
}

export function sampleReport() {
  const postedAt = new Date("2026-07-10T16:00:00Z");
  const asOf = new Date(postedAt.getTime() + 24 * HOUR);
  const facts = calculateReport({
    campaign: { title: "Cartofi la festival", product: "Cartofi mari" },
    creator: { name: "Creator demo" }, platform: "TIKTOK", postedAt, asOf, generatedAt: asOf, postUrl: null,
    snapshot: { capturedAt: asOf, source: "MOCK", views: 72000, likes: 4320, comments: 350, shares: 760,
      saves: null, sentimentPositive: 0.84 },
    history: [1, 6, 12, 24].map((hour, index) => ({
      capturedAt: new Date(postedAt.getTime() + hour * HOUR), views: [4000, 24500, 51200, 72000][index]!, source: "MOCK",
    })),
    expectedViews: 60000, fee: 100000, adsBudget: 100000, cpm: 2500,
    brief: { summary: "Oferta și codul sunt prezentate în clip.", source: "MOCK", passed: 1, total: 1,
      requirements: [{ id: "cod", text: "Afișează codul BEACH20", passed: true, second: 4, evidence: "Codul apare pe ecran.", framePath: null }] },
    tracking: { code: "demo", clicks: 920, discountCode: "BEACH20", observedAt: asOf, source: "MOCK" },
    sales: { codeUses: 84, codeRevenue: 168000, source: "MOCK" },
    trafficEffect: null, mediaPaths: { video: null },
  });
  const { mediaPaths, ...data } = facts;
  return { ...data, videoUrl: null, narrative: templateNarrative(facts) };
}
