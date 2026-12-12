import { Types } from "mongoose";
import { notFound } from "../../core/errors/httpErrors.js";
import type { SensorSource } from "../../core/db/enums.js";
import { TRAFFIC_EFFECT_DISCLAIMER } from "../../core/utils/metrics.js";
import { CampaignModel } from "../campaigns/campaigns.model.js";
import { latestViews } from "../metrics/latestViews.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { SensorCountModel } from "../sensors/sensorCounts.model.js";
import { SubmissionModel } from "../submissions/submissions.model.js";
import { festivalStands, heatmap, TRAFFIC_LABEL, trafficSources } from "./live.service.js";
import type { LiveRole } from "./liveAccess.js";

/**
 * Live-ul unui festival, același pentru organizator, branduri și ambasadori: harta de căldură a standurilor,
 * traficul acum și pe zi, vârful zilei și efectul fiecărei postări a ambasadorilor asupra traficului
 * („înainte de clip: 145/oră la stand, după: 400/oră”).
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const BEFORE_MINUTES = 60;
const AFTER_MINUTES = 180;
/** Cât trebuie să treacă după postare ca efectul să fie arătat (provizoriu). */
const MIN_AFTER_MINUTES = 10;

const round1 = (v: number) => Math.round(v * 10) / 10;

export type FestivalStatus = "LIVE" | "UPCOMING" | "ENDED";

export function festivalStatus(festival: { startsAt?: Date | null; endsAt?: Date | null }, now = new Date()): FestivalStatus {
  if (festival.startsAt && now < festival.startsAt) return "UPCOMING";
  // fără dată de final: festivalul ține până la sfârșitul zilei de start (sau e considerat în desfășurare)
  if (festival.endsAt && now > festival.endsAt) return "ENDED";
  return "LIVE";
}

type StandRef = { _id: Types.ObjectId; calibration: number };

export interface PostImpact {
  /** Estimare pe oră în ora dinainte de postare. */
  beforePerHour: number;
  /** Estimare pe oră după postare (până la 3 ore; mai puțin cât postarea e recentă). */
  afterPerHour: number;
  /** (după − înainte) / înainte; null dacă înainte = 0. */
  change: number | null;
  /** Câte minute după postare intră în calcul (180 = final). */
  afterMinutes: number;
  final: boolean;
  source: SensorSource;
  disclaimer: string;
}

/**
 * Traficul înainte și după o postare, pentru un stand sau pentru tot festivalul (mai multe standuri).
 * Cât postarea e mai nouă de 3 ore, rezultatul e provizoriu (`final: false`) și se actualizează.
 */
export async function postImpact(stands: StandRef[], postedAt: Date, now = new Date()): Promise<PostImpact | null> {
  const elapsed = Math.floor((now.getTime() - postedAt.getTime()) / MINUTE);
  if (!stands.length || elapsed < MIN_AFTER_MINUTES) return null;
  const afterMinutes = Math.min(AFTER_MINUTES, elapsed);
  const counts = await SensorCountModel.find({
    standId: { $in: stands.map((s) => s._id) },
    minute: { $gte: new Date(postedAt.getTime() - BEFORE_MINUTES * MINUTE), $lt: new Date(postedAt.getTime() + afterMinutes * MINUTE) },
    source: { $in: trafficSources() },
  }).select("standId minute count source").lean();
  const calibration = new Map(stands.map((s) => [String(s._id), s.calibration]));
  // Datele reale (ESP32) au prioritate; simulatorul doar dacă nu există altele.
  for (const source of ["ESP32", "SIMULATOR"] as const) {
    const matching = counts.filter((c) => c.source === source);
    let before = 0, after = 0, beforeSeen = 0, afterSeen = 0, lastMinute = 0;
    for (const c of matching) {
      const estimate = c.count * (calibration.get(String(c.standId)) ?? 1);
      if (c.minute < postedAt) { before += estimate; beforeSeen++; } else {
        after += estimate; afterSeen++;
        lastMinute = Math.max(lastMinute, c.minute.getTime());
      }
    }
    if (!beforeSeen || !afterSeen) continue;
    // Cât postarea e recentă, ultimele minute pot să nu fi ajuns încă de la ESP32: media se face până la ultimul minut primit.
    const span = afterMinutes >= AFTER_MINUTES ? AFTER_MINUTES : Math.min(afterMinutes, (lastMinute - postedAt.getTime()) / MINUTE + 1);
    const beforePerHour = round1(before * (60 / BEFORE_MINUTES));
    const afterPerHour = round1(after * (60 / span));
    return {
      beforePerHour, afterPerHour,
      change: beforePerHour > 0 ? Math.round(((afterPerHour - beforePerHour) / beforePerHour) * 10_000) / 10_000 : null,
      afterMinutes: span, final: afterMinutes >= AFTER_MINUTES, source, disclaimer: TRAFFIC_EFFECT_DISCLAIMER,
    };
  }
  return null;
}

export async function loadFestival(festivalId: string) {
  const festival = await OrganizationModel.findOne({ _id: festivalId, type: "FESTIVAL" }).select("name startsAt endsAt").lean();
  if (!festival) throw notFound("Festivalul nu există.");
  return festival;
}

/** Postările ambasadorilor din campaniile festivalului, cu efectul la standul brandului și pe tot festivalul. */
export async function festivalPosts(festivalId: string, now = new Date(), filter: { creatorId?: string; brandId?: string } = {}) {
  const campaigns = await CampaignModel.find({
    festivalId, status: { $ne: "DRAFT" }, ...(filter.brandId ? { brandId: filter.brandId } : {}),
  }).select("title brandId").lean();
  const videos = await SubmissionModel.find({
    campaignId: { $in: campaigns.map((c) => c._id) }, status: "POSTED", "postLinks.0": { $exists: true },
    ...(filter.creatorId ? { creatorId: filter.creatorId } : {}),
  }).select("campaignId creatorId platform postLinks").lean();
  const stands = await festivalStands(festivalId);
  const orgs = new Map((await OrganizationModel.find({
    _id: { $in: [...videos.map((v) => v.creatorId), ...campaigns.map((c) => c.brandId)] },
  }).select("name rating").lean()).map((o) => [String(o._id), o]));
  const campaignById = new Map(campaigns.map((c) => [String(c._id), c]));

  const rows = await Promise.all(videos.map(async (v) => {
    const campaign = campaignById.get(String(v.campaignId))!;
    const post = v.postLinks[0]!;
    const brandStands = stands.filter((s) => s.brandId.equals(campaign.brandId));
    const [views, atStand, atFestival] = await Promise.all([
      latestViews(v._id, v.platform, now),
      postImpact(brandStands, post.postedAt, now),
      postImpact(stands, post.postedAt, now),
    ]);
    return {
      submissionId: String(v._id),
      creator: { id: String(v.creatorId), name: orgs.get(String(v.creatorId))?.name ?? null, rating: orgs.get(String(v.creatorId))?.rating ?? null },
      brand: { id: String(campaign.brandId), name: orgs.get(String(campaign.brandId))?.name ?? null },
      campaign: { id: String(campaign._id), title: campaign.title },
      platform: v.platform, url: post.url, postedAt: post.postedAt,
      views: views?.views ?? null, viewsSource: views?.source ?? null,
      stands: brandStands.map((s) => ({ id: String(s._id), name: s.name })),
      impact: { atStand, atFestival },
    };
  }));
  return rows.sort((a, b) => b.postedAt.getTime() - a.postedAt.getTime());
}

/** Traficul estimat al festivalului pe ore, în intervalul dat (pentru total pe zi și vârf). */
async function hourlyTotals(stands: StandRef[], from: Date, to: Date) {
  const rows = await SensorCountModel.aggregate<{ _id: { standId: Types.ObjectId; hour: Date }; total: number }>([
    { $match: { standId: { $in: stands.map((s) => s._id) }, minute: { $gte: from, $lt: to }, source: { $in: trafficSources() } } },
    { $group: { _id: { standId: "$standId", hour: { $dateTrunc: { date: "$minute", unit: "hour" } } }, total: { $sum: "$count" } } },
  ]);
  const calibration = new Map(stands.map((s) => [String(s._id), s.calibration]));
  const byHour = new Map<number, number>();
  const byStand = new Map<string, number>();
  for (const r of rows) {
    const estimate = r.total * (calibration.get(String(r._id.standId)) ?? 1);
    byHour.set(r._id.hour.getTime(), (byHour.get(r._id.hour.getTime()) ?? 0) + estimate);
    byStand.set(String(r._id.standId), (byStand.get(String(r._id.standId)) ?? 0) + estimate);
  }
  return { byHour, byStand };
}

/** Ecranul live: festivalul, harta, cifrele de acum și ale zilei, cele mai recente postări cu efectul lor. */
export async function liveOverview(festivalId: string, role: LiveRole, viewer: { organizationId: string }, now = new Date()) {
  const [festival, map, stands] = await Promise.all([loadFestival(festivalId), heatmap(festivalId, now), festivalStands(festivalId)]);
  const dayStart = new Date(now.getTime() - 24 * HOUR);
  const { byHour, byStand } = await hourlyTotals(stands, dayStart, now);
  const peak = [...byHour.entries()].sort(([, a], [, b]) => b - a)[0];
  const lastHour = (await hourlyTotals(stands, new Date(now.getTime() - HOUR), now)).byHour;
  const posts = await festivalPosts(festivalId, now);
  const ranking = stands
    .map((s) => ({ standId: String(s._id), name: s.name, brandName: s.brandName, last24h: Math.round(byStand.get(String(s._id)) ?? 0) }))
    .sort((a, b) => b.last24h - a.last24h);

  return {
    festival: { id: festivalId, name: festival.name, startsAt: festival.startsAt ?? null, endsAt: festival.endsAt ?? null, status: festivalStatus(festival, now) },
    viewer: { role, organizationId: viewer.organizationId },
    label: TRAFFIC_LABEL,
    now: {
      last15min: Math.round(map.stands.reduce((s, r) => s + r.estimate, 0)),
      lastHour: Math.round([...lastHour.values()].reduce((a, b) => a + b, 0)),
      standsOnline: map.stands.filter((s) => s.online).length,
      standsTotal: map.stands.length,
    },
    last24h: {
      total: Math.round([...byHour.values()].reduce((a, b) => a + b, 0)),
      peak: peak ? { hour: new Date(peak[0]), estimate: Math.round(peak[1]) } : null,
    },
    // `mine` = standul brandului care se uită (ca să-l poată evidenția pe hartă)
    heatmap: { ...map, stands: map.stands.map((s) => ({ ...s, mine: stands.find((x) => String(x._id) === s.standId)?.brandId.equals(viewer.organizationId) ?? false })) },
    ranking,
    posts: posts.slice(0, 20),
  };
}


/** Festivalurile la care participă contul (sau toate, pentru admin), cele în desfășurare primele. */
export async function liveFestivals(involved: Map<string, LiveRole> | null, now = new Date()) {
  const festivals = await OrganizationModel.find({
    type: "FESTIVAL", ...(involved ? { _id: { $in: [...involved.keys()] } } : {}),
  }).select("name startsAt endsAt").lean();
  const order: Record<FestivalStatus, number> = { LIVE: 0, UPCOMING: 1, ENDED: 2 };
  const rows = await Promise.all(festivals.map(async (f) => {
    const map = await heatmap(f._id, now);
    return {
      id: String(f._id), name: f.name, startsAt: f.startsAt ?? null, endsAt: f.endsAt ?? null,
      status: festivalStatus(f, now), role: involved?.get(String(f._id)) ?? "ADMIN",
      standsOnline: map.stands.filter((s) => s.online).length, last15min: Math.round(map.stands.reduce((a, s) => a + s.estimate, 0)),
    };
  }));
  return rows.sort((a, b) => order[a.status] - order[b.status] || (a.startsAt?.getTime() ?? 0) - (b.startsAt?.getTime() ?? 0));
}
