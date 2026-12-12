import { createHash } from "node:crypto";
import { z } from "zod";
import { notFound } from "../../core/errors/httpErrors.js";
import {
  adViewsEquivalent, adsComparisonRatio, averageScore, engagementRate, formatMultiplier, viewsProgress,
} from "../../core/utils/metrics.js";
import { generateGroundedText } from "../../integrations/ai/llm.client.js";
import { CampaignModel, deliverableStatus } from "../campaigns/campaigns.model.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { SubmissionModel } from "../submissions/submissions.model.js";
import { TrackingLinkModel } from "../tracking/trackingLinks.model.js";
import { ReportModel } from "./reports.model.js";
import { reportHours, videoReports } from "./videoScores.js";

/**
 * Raportul întregii colaborări dintre brand și un influencer într-o campanie: toate clipurile cerute în contract,
 * fiecare cu raportul lui cel mai complet, plus totalurile, nota colaborării și o concluzie.
 * Se calculează la cerere din rapoartele clipurilor (nu se salvează separat), deci e mereu la zi.
 */

type Viewer = { role: "BRAND" | "CREATOR"; organizationId: string };

type StoredReport = {
  metrics?: { views?: number | null; likes?: number | null; comments?: number | null; shares?: number | null; saves?: number | null };
  engagementRate?: number | null;
  source?: string | null;
  postUrl?: string | null;
  brief?: { passed?: number | null; total?: number };
  tracking?: { clicks?: number; source?: string } | null;
  sales?: { codeUses?: number; codeRevenue?: number } | null;
  simulation?: { scenario?: { label?: string } } | null;
};

const text = z.string().trim().min(1).max(700);
const narrativeSchema = z.object({
  summary: text,
  strengths: z.array(text).max(4),
  improvements: z.array(text).max(4),
  recommendation: text,
});
type Narrative = z.output<typeof narrativeSchema> & { source: "ai" | "template" };

const fmt = (n: number) => n.toLocaleString("ro-RO");
const sum = (values: (number | null | undefined)[]) => {
  const known = values.filter((v): v is number => typeof v === "number");
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
};

export async function collaborationReport(campaignId: string, creatorId: string, viewer: Viewer) {
  const facts = await collaborationFacts(campaignId, creatorId, viewer);
  return { ...facts, narrative: await narrativeFor(facts) };
}

async function collaborationFacts(campaignId: string, creatorId: string, viewer: Viewer) {
  const campaign = await CampaignModel.findOne({
    _id: campaignId,
    ...(viewer.role === "BRAND" ? { brandId: viewer.organizationId } : { "deliverables.creatorId": viewer.organizationId }),
  }).lean();
  const deliverable = campaign?.deliverables.find((d) => String(d.creatorId) === creatorId);
  if (!campaign || !deliverable || deliverableStatus(deliverable) !== "ACCEPTED") throw notFound("Colaborarea nu există.");

  const [creator, brand, submissions, link] = await Promise.all([
    OrganizationModel.findById(creatorId).select("name niche rating").lean(),
    OrganizationModel.findById(campaign.brandId).select("name").lean(),
    SubmissionModel.find({ campaignId, creatorId }).select("platform slotNumber version status postLinks analysis.source").sort({ version: -1 }).lean(),
    TrackingLinkModel.findOne({ campaignId, creatorId }).sort({ _id: 1 }).select("code clicks").lean(),
  ]);
  const reports = await ReportModel.find({
    type: "CAMPAIGN", status: "READY", submissionId: { $in: submissions.map((s) => s._id) },
  }).select("submissionId milestone simulatedHours score createdAt data").lean();
  const best = videoReports(reports);

  // Fiecare loc din contract, cu ultima versiune a clipului (dacă există).
  const videos = deliverable.slots.flatMap((slot) => Array.from({ length: slot.count }, (_, i) => {
    const submission = submissions.find((s) => s.platform === slot.platform && s.slotNumber === i + 1);
    const report = submission ? best.get(String(submission._id)) : undefined;
    const data = (report?.data ?? null) as StoredReport | null;
    return {
      platform: slot.platform,
      slotNumber: i + 1,
      submissionId: submission ? String(submission._id) : null,
      status: submission?.status ?? "EMPTY",
      postedAt: submission?.postLinks[0]?.postedAt ?? null,
      postUrl: submission?.postLinks[0]?.url ?? null,
      report: report && data ? {
        id: String(report._id),
        score: report.score ?? null,
        hours: Math.round(reportHours(report)),
        simulated: Boolean(report.simulatedHours) || data.source === "MOCK",
        scenario: data.simulation?.scenario?.label ?? null,
        views: data.metrics?.views ?? null,
        likes: data.metrics?.likes ?? null,
        comments: data.metrics?.comments ?? null,
        shares: data.metrics?.shares ?? null,
        saves: data.metrics?.saves ?? null,
        engagementRate: data.engagementRate ?? null,
        briefPassed: data.brief?.passed ?? null,
        briefTotal: data.brief?.total ?? 0,
        clicks: data.tracking?.clicks ?? null,
        clicksSimulated: data.tracking?.source === "MOCK",
        codeUses: data.sales?.codeUses ?? null,
        codeRevenue: data.sales?.codeRevenue ?? null,
      } : null,
    };
  }));

  const reported = videos.filter((v) => v.report);
  const r = reported.map((v) => v.report!);
  const views = sum(r.map((x) => x.views));
  const interactions = {
    likes: sum(r.map((x) => x.likes)), comments: sum(r.map((x) => x.comments)),
    shares: sum(r.map((x) => x.shares)), saves: sum(r.map((x) => x.saves)),
  };
  // În rapoartele simulate, click-urile reale pe link sunt adunate în fiecare raport; le numărăm o singură dată.
  const realClicks = link?.clicks ?? 0;
  const simulatedClickReports = r.filter((x) => x.clicksSimulated && x.clicks !== null).length;
  const clicks = r.some((x) => x.clicks !== null)
    ? Math.max(realClicks, (sum(r.map((x) => x.clicks)) ?? 0) - Math.max(0, simulatedClickReports - 1) * realClicks)
    : link ? realClicks : null;
  const briefTotal = r.reduce((a, x) => a + x.briefTotal, 0);
  const briefPassed = r.every((x) => x.briefPassed !== null) && r.length ? r.reduce((a, x) => a + x.briefPassed!, 0) : null;
  const targetViews = deliverable.expectedViews * videos.length;
  const ratio = adsComparisonRatio(views, deliverable.fee, campaign.cpm);
  const score = averageScore(r.map((x) => x.score));
  const ranked = reported.filter((v) => v.report!.score !== null).sort((a, b) => b.report!.score! - a.report!.score!);

  const facts = {
    campaign: { id: String(campaign._id), title: campaign.title, product: campaign.product, status: campaign.status, discountCode: campaign.discountCode ?? null },
    brand: { name: brand?.name ?? "Brand" },
    creator: { id: creatorId, name: creator?.name ?? "Influencer", niche: creator?.niche ?? null, rating: creator?.rating ?? null },
    fee: deliverable.fee,
    cpm: campaign.cpm,
    videosPlanned: videos.length,
    videosPosted: videos.filter((v) => v.status === "POSTED").length,
    videosReported: reported.length,
    score,
    verdict: verdictFor(score, reported.length),
    totals: {
      views, ...interactions,
      engagementRate: engagementRate(views, interactions),
      targetViews,
      viewsProgress: views === null ? null : viewsProgress(views, targetViews),
      costPerThousand: views ? Math.round((deliverable.fee / views) * 1000) : null,
      ads: { adViews: adViewsEquivalent(deliverable.fee, campaign.cpm), ratio, label: ratio === null ? null : formatMultiplier(ratio) },
      clicks,
      codeUses: sum(r.map((x) => x.codeUses)),
      codeRevenue: sum(r.map((x) => x.codeRevenue)),
      briefPassed, briefTotal,
    },
    best: ranked[0] ? { platform: ranked[0].platform, slotNumber: ranked[0].slotNumber, score: ranked[0].report!.score } : null,
    weakest: ranked.length > 1 ? { platform: ranked.at(-1)!.platform, slotNumber: ranked.at(-1)!.slotNumber, score: ranked.at(-1)!.report!.score } : null,
    simulated: r.some((x) => x.simulated),
    videos,
  };
  return facts;
}

function verdictFor(score: number | null, reported: number) {
  if (score === null || !reported) return { level: "PENDING" as const, label: "Încă nu sunt rapoarte" };
  if (score >= 7) return { level: "AGAIN" as const, label: "Merită o nouă colaborare" };
  if (score >= 5) return { level: "MAYBE" as const, label: "Merită, cu ajustări" };
  return { level: "NO" as const, label: "Mai bine alt influencer" };
}

type Facts = Awaited<ReturnType<typeof collaborationFacts>>;

function templateNarrative(f: Facts): Narrative {
  const t = f.totals;
  if (!f.videosReported) {
    return {
      source: "template",
      summary: `${f.creator.name} a postat ${f.videosPosted} din ${f.videosPlanned} clipuri. Raportul colaborării se completează pe măsură ce apar rapoartele clipurilor.`,
      strengths: [], improvements: [],
      recommendation: "Generează rapoartele clipurilor postate (la 24 de ore sau la 7 zile).",
    };
  }
  const strengths: string[] = [];
  const improvements: string[] = [];
  if (t.viewsProgress !== null) (t.viewsProgress >= 1 ? strengths : improvements)
    .push(`Vizualizări: ${fmt(t.views ?? 0)} din ținta de ${fmt(t.targetViews)} (${Math.round(t.viewsProgress * 100)}%).`);
  if (t.ads.label) (t.ads.ratio! >= 1 ? strengths : improvements).push(`Față de reclame plătite cu aceiași bani: ${t.ads.label}.`);
  if (t.briefPassed !== null && t.briefTotal) (t.briefPassed === t.briefTotal ? strengths : improvements)
    .push(`Cerințe din contract îndeplinite: ${t.briefPassed} din ${t.briefTotal}.`);
  if (f.videosPosted < f.videosPlanned) improvements.push(`Mai sunt de postat ${f.videosPlanned - f.videosPosted} clipuri din contract.`);
  return {
    source: "template",
    summary: `Colaborarea cu ${f.creator.name} are nota ${f.score === null ? "–" : f.score.toLocaleString("ro-RO", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}/10, din ${f.videosReported} ${f.videosReported === 1 ? "clip raportat" : "clipuri raportate"}.`,
    strengths, improvements,
    recommendation: f.verdict.level === "AGAIN"
      ? `Rezultatele justifică o nouă campanie cu ${f.creator.name}.`
      : f.verdict.level === "MAYBE"
        ? `O nouă colaborare poate merge, cu un brief mai clar pe punctele slabe de mai sus.`
        : `Pentru campania următoare merită încercat alt influencer; vezi recomandările.`,
  };
}

// Concluzia AI depinde doar de cifre; o păstrăm cât timp cifrele nu se schimbă.
const narrativeCache = new Map<string, Narrative>();

async function narrativeFor(f: Facts): Promise<Narrative> {
  const fallback = templateNarrative(f);
  if (!f.videosReported) return fallback;
  const context = {
    creator: f.creator.name, campaign: f.campaign.title, product: f.campaign.product,
    score: f.score, verdict: f.verdict.label, videosPlanned: f.videosPlanned, videosPosted: f.videosPosted,
    totals: { ...f.totals, ads: { ratio: f.totals.ads.ratio === null ? null : Math.round(f.totals.ads.ratio * 10) / 10 }, engagementPercent: f.totals.engagementRate === null ? null : Math.round(f.totals.engagementRate * 1000) / 10 },
    videos: f.videos.filter((v) => v.report).map((v) => ({ platform: v.platform, slot: v.slotNumber, score: v.report!.score, views: v.report!.views, hours: v.report!.hours })),
  };
  const key = createHash("sha256").update(JSON.stringify(context)).digest("hex");
  const cached = narrativeCache.get(key);
  if (cached) return cached;
  const result = await generateGroundedText(narrativeSchema, [
    "Scrie în română concluzia pentru raportul întregii colaborări dintre brand și influencer (toate clipurile).",
    "Rezumat, ce a mers, ce se poate îmbunătăți și o recomandare: merită o nouă colaborare sau nu.",
    "Folosește exclusiv valorile primite. Nu inventa cifre. Valorile null sunt indisponibile.",
  ].join(" "), context, (n) => [n.summary, ...n.strengths, ...n.improvements, n.recommendation]).catch(() => null);
  const narrative: Narrative = result ? { ...result, source: "ai" } : fallback;
  if (result) {
    if (narrativeCache.size > 200) narrativeCache.clear();
    narrativeCache.set(key, narrative);
  }
  return narrative;
}
