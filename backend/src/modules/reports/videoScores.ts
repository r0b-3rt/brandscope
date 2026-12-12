import type { Types } from "mongoose";
import { averageScore } from "../../core/utils/metrics.js";
import { SubmissionModel } from "../submissions/submissions.model.js";
import { ReportModel } from "./reports.model.js";

/**
 * Nota unui clip = nota raportului lui „cel mai complet”: cel care acoperă cele mai multe ore după postare
 * (7 zile > 24 de ore > acum); la egalitate, cel mai nou. Așa un raport cerut la un minut după postare
 * (cu 0 vizualizări) nu strică nota, iar fiecare clip contează o singură dată în nota influencerului.
 */
const HOUR = 3_600_000;

type ReportLike = { _id: Types.ObjectId; submissionId?: Types.ObjectId | null; createdAt: Date; score?: number | null; data?: unknown };
type CoverageData = { asOf?: Date | string; postedAt?: Date | string; simulation?: { hoursSincePost?: number } | null };

/** Câte ore după postare acoperă raportul. */
export function reportHours(report: Pick<ReportLike, "data">): number {
  const data = (report.data ?? {}) as CoverageData;
  if (typeof data.simulation?.hoursSincePost === "number") return data.simulation.hoursSincePost;
  if (!data.asOf || !data.postedAt) return 0;
  return Math.max(0, (new Date(data.asOf).getTime() - new Date(data.postedAt).getTime()) / HOUR);
}

/** Dintre rapoarte, cel reprezentativ pentru fiecare clip (vezi mai sus). */
export function videoReports<T extends ReportLike>(reports: T[]): Map<string, T> {
  const best = new Map<string, { report: T; hours: number }>();
  for (const report of reports) {
    // rapoartele vechi fără clip asociat contează fiecare separat
    const key = report.submissionId ? String(report.submissionId) : `report:${report._id}`;
    const hours = reportHours(report);
    const current = best.get(key);
    // toleranță de 1 oră: două rapoarte „la 24 de ore” sunt la fel de complete, câștigă cel mai nou
    if (!current || hours > current.hours + 1 || (Math.abs(hours - current.hours) <= 1 && report.createdAt > current.report.createdAt)) {
      best.set(key, { report, hours });
    }
  }
  return new Map([...best].map(([key, { report }]) => [key, report]));
}

/** Nota influencerului = media notelor clipurilor lui postate. */
export async function creatorRating(creatorId: Types.ObjectId | string): Promise<number | null> {
  const ids = await SubmissionModel.distinct("_id", { creatorId, status: "POSTED" });
  if (!ids.length) return null;
  const reports = await ReportModel.find({ type: "CAMPAIGN", status: "READY", submissionId: { $in: ids }, score: { $type: "number" } })
    .select("submissionId score createdAt data.asOf data.postedAt data.simulation").lean();
  return averageScore([...videoReports(reports).values()].map(({ score }) => score));
}
