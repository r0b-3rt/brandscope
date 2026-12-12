import { Types } from "mongoose";
import { env } from "../../config/env.js";
import type { SensorSource } from "../../core/db/enums.js";
import { type TrafficEffect, trafficEffect } from "../../core/utils/metrics.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { SensorCountModel } from "../sensors/sensorCounts.model.js";
import { StandModel } from "./stands.model.js";

export const HEATMAP_WINDOW_MINUTES = 15;
export const TRAFFIC_LABEL = "Estimare de trafic din semnale WiFi/BLE, orientativă: telefoanele își pot schimba adresa, deci nu e un număr exact de persoane.";
const ONLINE_MINUTES = 5;

/** În modul demo se văd și datele simulatorului; în modul live doar ESP32. */
export function trafficSources(): SensorSource[] {
  return env.DATA_MODE === "mock" ? ["ESP32", "SIMULATOR"] : ["ESP32"];
}

const round1 = (v: number) => Math.round(v * 10) / 10;

export async function festivalStands(festivalId: string | Types.ObjectId) {
  const stands = await StandModel.find({ festivalId }).select("name brandId x y fee calibration lastSeenAt").sort({ name: 1 }).lean();
  const brands = await OrganizationModel.find({ _id: { $in: stands.map((s) => s.brandId) } }).select("name").lean();
  const names = new Map(brands.map((b) => [String(b._id), b.name]));
  return stands.map((s) => ({ ...s, brandName: names.get(String(s.brandId)) ?? null }));
}

/** Harta de căldură: estimarea din ultimele 15 minute per stand, normalizată 0–1 față de standul cel mai aglomerat. */
export async function heatmap(festivalId: string | Types.ObjectId, now = new Date()) {
  const from = new Date(now.getTime() - HEATMAP_WINDOW_MINUTES * 60_000);
  const stands = await festivalStands(festivalId);
  const totals = await SensorCountModel.aggregate<{ _id: Types.ObjectId; total: number; minutes: number; sources: SensorSource[] }>([
    { $match: { standId: { $in: stands.map((s) => s._id) }, minute: { $gte: from, $lte: now }, source: { $in: trafficSources() } } },
    { $group: { _id: "$standId", total: { $sum: "$count" }, minutes: { $sum: 1 }, sources: { $addToSet: "$source" } } },
  ]);
  const byStand = new Map(totals.map((t) => [String(t._id), t]));
  const rows = stands.map((s) => {
    const t = byStand.get(String(s._id));
    const estimate = t ? round1(t.total * s.calibration) : 0;
    return {
      standId: String(s._id), name: s.name, brandName: s.brandName, x: s.x, y: s.y,
      estimate, perHour: round1(estimate * (60 / HEATMAP_WINDOW_MINUTES)), minutesWithData: t?.minutes ?? 0,
      sources: t?.sources ?? [], lastSeenAt: s.lastSeenAt ?? null,
      online: Boolean(s.lastSeenAt && now.getTime() - s.lastSeenAt.getTime() <= ONLINE_MINUTES * 60_000),
    };
  });
  const max = Math.max(0, ...rows.map((r) => r.estimate));
  return {
    windowMinutes: HEATMAP_WINDOW_MINUTES, from, to: now, label: TRAFFIC_LABEL,
    stands: rows.map((r) => ({ ...r, intensity: max > 0 ? Math.round((r.estimate / max) * 1000) / 1000 : 0 })),
  };
}

export interface TrafficQuery {
  from: Date;
  to: Date;
  bucketMinutes: number;
  standId?: string;
}

/** Seria de trafic (estimare × calibrare) pe intervale, per stand și totală. */
export async function trafficSeries(festivalId: string | Types.ObjectId, q: TrafficQuery) {
  const stands = (await festivalStands(festivalId)).filter((s) => !q.standId || String(s._id) === q.standId);
  const rows = await SensorCountModel.aggregate<{ _id: { standId: Types.ObjectId; at: Date }; total: number }>([
    { $match: { standId: { $in: stands.map((s) => s._id) }, minute: { $gte: q.from, $lt: q.to }, source: { $in: trafficSources() } } },
    { $group: {
      _id: { standId: "$standId", at: { $dateTrunc: { date: "$minute", unit: "minute", binSize: q.bucketMinutes } } },
      total: { $sum: "$count" },
    } },
    { $sort: { "_id.at": 1 } },
  ]);
  const calibration = new Map(stands.map((s) => [String(s._id), s.calibration]));
  const perStand = new Map<string, { at: Date; estimate: number }[]>();
  const total = new Map<number, number>();
  for (const r of rows) {
    const id = String(r._id.standId);
    const estimate = round1(r.total * (calibration.get(id) ?? 1));
    perStand.set(id, [...(perStand.get(id) ?? []), { at: r._id.at, estimate }]);
    total.set(r._id.at.getTime(), round1((total.get(r._id.at.getTime()) ?? 0) + estimate));
  }
  return {
    from: q.from, to: q.to, bucketMinutes: q.bucketMinutes, label: TRAFFIC_LABEL,
    stands: stands.map((s) => ({ standId: String(s._id), name: s.name, brandName: s.brandName, points: perStand.get(String(s._id)) ?? [] })),
    total: [...total.entries()].sort(([a], [b]) => a - b).map(([at, estimate]) => ({ at: new Date(at), estimate })),
  };
}

/**
 * Efectul unei postări la standul brandului: 60 de minute înainte față de cele 3 ore de după.
 * null până nu au trecut cele 3 ore sau dacă lipsesc date într-una din ferestre.
 */
export async function standPostEffect(
  stand: { _id: Types.ObjectId; calibration: number },
  postedAt: Date,
  now = new Date(),
): Promise<(TrafficEffect & { source: SensorSource }) | null> {
  const end = new Date(postedAt.getTime() + 3 * 3_600_000);
  if (end > now) return null;
  const counts = await SensorCountModel.find({
    standId: stand._id, minute: { $gte: new Date(postedAt.getTime() - 3_600_000), $lt: end }, source: { $in: trafficSources() },
  }).select("minute count source").lean();
  for (const source of ["ESP32", "SIMULATOR"] as const) {
    const matching = counts.filter((c) => c.source === source);
    if (!matching.length) continue;
    const effect = trafficEffect(matching, postedAt, stand.calibration);
    if (effect.coverage.beforeMinutes && effect.coverage.afterMinutes) return { ...effect, source };
  }
  return null;
}
