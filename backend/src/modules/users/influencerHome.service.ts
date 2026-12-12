import type { Types } from "mongoose";
import { type Campaign, deliverableStatus } from "../campaigns/campaigns.model.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { averageScore } from "../../core/utils/metrics.js";
import { ReportModel } from "../reports/reports.model.js";
import { videoReports } from "../reports/videoScores.js";
import { SubmissionModel } from "../submissions/submissions.model.js";

const DAY = 24 * 60 * 60 * 1000;
const round1 = (value: number) => Math.round(value * 10) / 10;

type CampaignRow = Campaign & { _id: Types.ObjectId };
type Direction = "UP" | "DOWN" | "SAME";

/** Variația procentuală între două valori. null când nu există valoare de comparat. */
function change(current: number | null, previous: number | null): { percent: number | null; direction: Direction | null } {
  if (current === null || previous === null) return { percent: null, direction: null };
  if (previous === 0) return { percent: null, direction: current > 0 ? "UP" : "SAME" };
  const percent = round1(((current - previous) / previous) * 100);
  return { percent, direction: percent > 0 ? "UP" : percent < 0 ? "DOWN" : "SAME" };
}

export interface CalendarEvent {
  type: "CAMPAIGN_START" | "CAMPAIGN_END" | "DEADLINE";
  date: Date;
  campaignId: string;
  title: string;
  brandName: string | null;
  /** Răspunsul influencerului la invitație. */
  invitation: "INVITED" | "ACCEPTED";
  campaignStatus: Campaign["status"];
}

/**
 * Calendarul: începutul și finalul fiecărei campanii și termenul clipurilor influencerului.
 * Apar doar invitațiile fără răspuns și campaniile acceptate (nu cele refuzate, expirate sau retrase).
 */
export async function influencerCalendar(creatorId: Types.ObjectId, campaigns: CampaignRow[]): Promise<CalendarEvent[]> {
  const mine = campaigns.flatMap((campaign) => {
    const deliverable = campaign.deliverables.find((item) => item.creatorId.equals(creatorId));
    const status = deliverable ? deliverableStatus(deliverable) : null;
    if (!deliverable || campaign.status === "DRAFT" || (status !== "INVITED" && status !== "ACCEPTED")) return [];
    return [{ campaign, deliverable, invitation: status }];
  });
  const brands = await OrganizationModel.find({ _id: { $in: mine.map(({ campaign }) => campaign.brandId) } })
    .select("name").lean();
  const brandNames = new Map(brands.map(({ _id, name }) => [String(_id), name]));

  const events: CalendarEvent[] = [];
  for (const { campaign, deliverable, invitation } of mine) {
    const base = {
      campaignId: String(campaign._id),
      title: campaign.title,
      brandName: brandNames.get(String(campaign.brandId)) ?? null,
      invitation,
      campaignStatus: campaign.status,
    };
    if (campaign.startsAt) events.push({ ...base, type: "CAMPAIGN_START", date: campaign.startsAt });
    events.push({ ...base, type: "CAMPAIGN_END", date: campaign.endsAt ?? deliverable.deadline });
    events.push({ ...base, type: "DEADLINE", date: deliverable.deadline });
  }
  return events.sort((a, b) => a.date.getTime() - b.date.getTime() || a.type.localeCompare(b.type));
}

/**
 * Nota influencerului (0–10) = media notelor clipurilor lui (raportul cel mai complet al fiecăruia), la fel ca `organizations.rating`.
 * `history` = cum a evoluat media după fiecare raport (pentru grafic).
 * `change` = nota de acum față de nota de acum 30 de zile.
 */
export async function influencerScore(creatorId: Types.ObjectId, now = new Date()) {
  const postedIds = await SubmissionModel.distinct("_id", { creatorId, status: "POSTED" });
  const reports = await ReportModel.find({
    type: "CAMPAIGN",
    status: "READY",
    score: { $type: "number" },
    // Rapoartele mai vechi nu au creatorId; le găsim după postare.
    $or: [{ creatorId }, { submissionId: { $in: postedIds } }],
  }).select("submissionId score createdAt data.asOf data.postedAt data.simulation").lean();

  // Fiecare clip contează o dată, cu raportul lui cel mai complet de până atunci (vezi videoScores.ts).
  const points = reports
    .map((report) => {
      const asOf = (report.data as { asOf?: Date | string } | null)?.asOf;
      return { report, at: asOf ? new Date(asOf) : report.createdAt };
    })
    .filter(({ at }) => at <= now)
    .sort((a, b) => a.at.getTime() - b.at.getTime());

  const seen: typeof reports = [];
  const history = points.map(({ report, at }) => {
    seen.push(report);
    const videos = [...videoReports(seen).values()];
    return { at, score: averageScore(videos.map(({ score }) => score)) ?? 0, reports: videos.length };
  });
  const current = history.at(-1)?.score ?? null;
  const monthAgo = new Date(now.getTime() - 30 * DAY);
  const previous = [...history].reverse().find(({ at }) => at <= monthAgo)?.score ?? null;
  return { current, previous, change: change(current, previous), history };
}

/**
 * Câștigurile: onorariul unui livrabil se socotește câștigat la `completedAt`
 * (când au fost postate toate clipurile cerute). Sume în bani (1 leu = 100).
 */
export function influencerEarnings(creatorId: Types.ObjectId, campaigns: CampaignRow[], now = new Date()) {
  const from30 = now.getTime() - 30 * DAY;
  const from60 = now.getTime() - 60 * DAY;
  let last30Days = 0;
  let previous30Days = 0;
  let completedLast30Days = 0;
  for (const campaign of campaigns) {
    const deliverable = campaign.deliverables.find((item) => item.creatorId.equals(creatorId));
    const completedAt = deliverable?.completedAt?.getTime();
    if (!deliverable || completedAt === undefined || deliverableStatus(deliverable) !== "ACCEPTED") continue;
    if (completedAt > from30 && completedAt <= now.getTime()) {
      last30Days += deliverable.fee;
      completedLast30Days++;
    } else if (completedAt > from60 && completedAt <= from30) {
      previous30Days += deliverable.fee;
    }
  }
  return {
    currency: "RON" as const,
    unit: "bani" as const,
    last30Days,
    previous30Days,
    completedLast30Days,
    change: change(last30Days, previous30Days || null),
  };
}
