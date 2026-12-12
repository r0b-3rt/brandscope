import type { Types } from "mongoose";
import { MetricSnapshotModel } from "./metricSnapshots.model.js";
import { snapshotSources } from "./metricSnapshots.service.js";

/** Ultimele vizualizări cunoscute ale unei postări: întâi date măsurate, apoi (în modul demo) cele de exemplu. */
export async function latestViews(submissionId: Types.ObjectId, platform: string, before = new Date()) {
  const sources = snapshotSources();
  const query = (source: unknown) => MetricSnapshotModel.findOne({ submissionId, platform, capturedAt: { $lte: before }, source })
    .sort({ capturedAt: -1, _id: -1 }).select("views source capturedAt").lean();
  const measured = await query({ $in: sources.filter((s) => s !== "MOCK") });
  if (measured || !sources.includes("MOCK")) return measured;
  return query("MOCK");
}
