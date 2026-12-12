import { Types } from "mongoose";
import { env } from "../../config/env.js";
import { notFound } from "../../core/errors/httpErrors.js";
import { CampaignModel, deliverableStatus } from "../campaigns/campaigns.model.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { SalesUploadModel } from "../sales-data/salesUploads.model.js";
import { SensorCountModel } from "../sensors/sensorCounts.model.js";
import { festivalPosts, festivalStatus, loadFestival } from "./festivalLive.service.js";
import { festivalStands, trafficSources } from "./live.service.js";
import type { LiveRole } from "./liveAccess.js";

/**
 * Festivalul văzut de un brand (standul lui, banii, vânzările, ambasadorii) și de un ambasador
 * (postările lui și ce trafic au adus). Live-ul comun e în festivalLive.service.ts.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const avg = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

/** Intervalul festivalului până acum (fără date: ultimele 7 zile). */
function festivalWindow(festival: { startsAt?: Date | null; endsAt?: Date | null }, now: Date) {
  const from = festival.startsAt ?? new Date(now.getTime() - 7 * DAY);
  const to = festival.endsAt && festival.endsAt < now ? festival.endsAt : now;
  return { from, to: to < from ? from : to };
}

/** Estimarea de trafic per stand și pe ore, în interval. */
async function standTraffic(stands: { _id: Types.ObjectId; calibration: number }[], from: Date, to: Date) {
  const rows = await SensorCountModel.aggregate<{ _id: { standId: Types.ObjectId; hour: Date }; total: number }>([
    { $match: { standId: { $in: stands.map((s) => s._id) }, minute: { $gte: from, $lt: to }, source: { $in: trafficSources() } } },
    { $group: { _id: { standId: "$standId", hour: { $dateTrunc: { date: "$minute", unit: "hour" } } }, total: { $sum: "$count" } } },
  ]);
  const calibration = new Map(stands.map((s) => [String(s._id), s.calibration]));
  const total = new Map<string, number>();
  const hours = new Map<string, Map<number, number>>();
  for (const r of rows) {
    const id = String(r._id.standId);
    const estimate = r.total * (calibration.get(id) ?? 1);
    total.set(id, (total.get(id) ?? 0) + estimate);
    const perHour = hours.get(id) ?? new Map<number, number>();
    perHour.set(r._id.hour.getTime(), (perHour.get(r._id.hour.getTime()) ?? 0) + estimate);
    hours.set(id, perHour);
  }
  return { total, hours };
}

const peakOf = (hours: Map<number, number> | undefined) => {
  const best = [...(hours ?? new Map<number, number>()).entries()].sort(([, a], [, b]) => b - a)[0];
  return best ? { hour: new Date(best[0]), estimate: Math.round(best[1]) } : null;
};

/** Vânzările cu codurile campaniilor brandului, din fișierele de vânzări încărcate, în intervalul festivalului. */
async function brandSales(brandId: string, codes: string[], from: Date, to: Date) {
  const uploads = await SalesUploadModel.find({
    brandId, status: "PROCESSED", ...(env.DATA_MODE === "mock" ? {} : { source: { $ne: "MOCK" } }),
    entries: { $elemMatch: { from: { $gte: from }, to: { $lte: to } } },
  }).select("source entries").lean();
  let revenue = 0, quantity = 0, codeRevenue = 0, codeUses = 0;
  let simulated = false;
  for (const upload of uploads) {
    for (const e of upload.entries) {
      if (e.from < from || e.to > to) continue;
      revenue += e.amount; quantity += e.quantity;
      if (e.discountCode && codes.includes(e.discountCode)) { codeRevenue += e.amount; codeUses += e.quantity; }
      if (upload.source === "MOCK") simulated = true;
    }
  }
  return uploads.length ? { revenue, quantity, codeRevenue, codeUses, source: simulated ? "MOCK" : "MANUAL" } : null;
}

// ---------- Brand ----------

export async function brandFestival(brandId: string, festivalId: string, role: LiveRole, now = new Date()) {
  const festival = await loadFestival(festivalId);
  const { from, to } = festivalWindow(festival, now);
  const [allStands, campaigns] = await Promise.all([
    festivalStands(festivalId),
    CampaignModel.find({ festivalId, brandId, status: { $ne: "DRAFT" } }).select("title discountCode deliverables").lean(),
  ]);
  const mine = allStands.filter((s) => String(s.brandId) === brandId);
  const [window, day, posts] = await Promise.all([
    standTraffic(allStands, from, to),
    standTraffic(mine, new Date(now.getTime() - DAY), now),
    festivalPosts(festivalId, now, { brandId }),
  ]);
  const ranked = [...allStands].sort((a, b) => (window.total.get(String(b._id)) ?? 0) - (window.total.get(String(a._id)) ?? 0));
  const festivalTotal = [...window.total.values()].reduce((a, b) => a + b, 0);

  const stands = mine.map((s) => {
    const visitors = Math.round(window.total.get(String(s._id)) ?? 0);
    return {
      id: String(s._id), name: s.name, fee: s.fee, online: Boolean(s.lastSeenAt && now.getTime() - s.lastSeenAt.getTime() <= 5 * 60_000),
      visitors, last24h: Math.round(day.total.get(String(s._id)) ?? 0), peak: peakOf(window.hours.get(String(s._id))),
      rank: ranked.findIndex((x) => x._id.equals(s._id)) + 1, of: allStands.length,
      shareOfFestival: festivalTotal > 0 ? Math.round((visitors / festivalTotal) * 1000) / 1000 : null,
      costPerVisitor: visitors > 0 ? Math.round(s.fee / visitors) : null,
    };
  });

  const accepted = campaigns.flatMap((c) => c.deliverables.filter((d) => deliverableStatus(d) === "ACCEPTED").map((d) => ({ campaign: c, d })));
  const standFees = mine.reduce((a, s) => a + s.fee, 0);
  const influencerFees = accepted.reduce((a, x) => a + x.d.fee, 0);
  const spent = standFees + influencerFees;
  const views = posts.reduce((a, p) => a + (p.views ?? 0), 0);
  const sales = await brandSales(brandId, campaigns.map((c) => c.discountCode).filter((c): c is string => Boolean(c)), from, to);

  // ambasadorii brandului la festival: câte postări, vizualizări, cât trafic au adus la stand
  const ambassadors = [...new Set(accepted.map((x) => String(x.d.creatorId)))].map((creatorId) => {
    const own = posts.filter((p) => p.creator.id === creatorId);
    const changes = own.map((p) => p.impact.atStand?.change).filter((c): c is number => typeof c === "number");
    return {
      creatorId, name: own[0]?.creator.name ?? null, rating: own[0]?.creator.rating ?? null,
      fee: accepted.filter((x) => String(x.d.creatorId) === creatorId).reduce((a, x) => a + x.d.fee, 0),
      posts: own.length, views: own.reduce((a, p) => a + (p.views ?? 0), 0),
      averageStandChange: changes.length ? Math.round(avg(changes)! * 10_000) / 10_000 : null,
    };
  }).sort((a, b) => (b.averageStandChange ?? -Infinity) - (a.averageStandChange ?? -Infinity));
  // numele pentru ambasadorii fără postări încă
  if (ambassadors.some((a) => !a.name)) {
    const names = new Map((await OrganizationModel.find({ _id: { $in: ambassadors.map((a) => a.creatorId) } }).select("name rating").lean())
      .map((o) => [String(o._id), o]));
    for (const a of ambassadors) { a.name ??= names.get(a.creatorId)?.name ?? null; a.rating ??= names.get(a.creatorId)?.rating ?? null; }
  }

  return {
    festival: { id: festivalId, name: festival.name, startsAt: festival.startsAt ?? null, endsAt: festival.endsAt ?? null, status: festivalStatus(festival, now) },
    role,
    period: { from, to },
    stands,
    money: {
      standFees, influencerFees, spent,
      revenue: sales?.revenue ?? null, codeRevenue: sales?.codeRevenue ?? null, codeUses: sales?.codeUses ?? null,
      salesSource: sales?.source ?? null,
      /** (vânzări − cheltuieli) / cheltuieli, doar dacă există vânzări încărcate. */
      roi: sales && spent > 0 ? Math.round(((sales.revenue - spent) / spent) * 1000) / 1000 : null,
      costPerVisitor: stands.reduce((a, s) => a + s.visitors, 0) > 0 ? Math.round(standFees / stands.reduce((a, s) => a + s.visitors, 0)) : null,
      costPerThousandViews: views > 0 ? Math.round((influencerFees / views) * 1000) : null,
    },
    campaigns: campaigns.map((c) => ({ id: String(c._id), title: c.title, discountCode: c.discountCode ?? null })),
    reach: { posts: posts.length, views },
    ambassadors,
    posts,
  };
}

// ---------- Ambasador (influencer) ----------

export async function ambassadorFestival(creatorId: string, festivalId: string, role: LiveRole, now = new Date()) {
  const festival = await loadFestival(festivalId);
  const campaigns = await CampaignModel.find({
    festivalId, status: { $ne: "DRAFT" },
    deliverables: { $elemMatch: { creatorId: new Types.ObjectId(creatorId), status: "ACCEPTED" } },
  }).select("title brandId deliverables").lean();
  const [mine, everyone] = await Promise.all([festivalPosts(festivalId, now, { creatorId }), festivalPosts(festivalId, now)]);

  // clasamentul ambasadorilor festivalului după efectul mediu la stand
  const byCreator = new Map<string, { name: string | null; changes: number[]; posts: number }>();
  for (const p of everyone) {
    const row = byCreator.get(p.creator.id) ?? { name: p.creator.name, changes: [], posts: 0 };
    row.posts++;
    if (typeof p.impact.atStand?.change === "number") row.changes.push(p.impact.atStand.change);
    byCreator.set(p.creator.id, row);
  }
  const leaderboard = [...byCreator.entries()]
    .map(([id, r]) => ({ creatorId: id, name: r.name, posts: r.posts, averageStandChange: r.changes.length ? Math.round(avg(r.changes)! * 10_000) / 10_000 : null }))
    .sort((a, b) => (b.averageStandChange ?? -Infinity) - (a.averageStandChange ?? -Infinity));
  const position = leaderboard.findIndex((r) => r.creatorId === creatorId);
  const changes = mine.map((p) => p.impact.atStand?.change).filter((c): c is number => typeof c === "number");
  const best = [...mine].filter((p) => typeof p.impact.atStand?.change === "number")
    .sort((a, b) => b.impact.atStand!.change! - a.impact.atStand!.change!)[0];

  return {
    festival: { id: festivalId, name: festival.name, startsAt: festival.startsAt ?? null, endsAt: festival.endsAt ?? null, status: festivalStatus(festival, now) },
    role,
    campaigns: campaigns.map((c) => {
      const d = c.deliverables.find((x) => String(x.creatorId) === creatorId)!;
      return { id: String(c._id), title: c.title, brandId: String(c.brandId), fee: d.fee, deadline: d.deadline, completed: Boolean(d.completedAt) };
    }),
    earnings: campaigns.reduce((a, c) => a + (c.deliverables.find((x) => String(x.creatorId) === creatorId)?.fee ?? 0), 0),
    totals: {
      posts: mine.length,
      views: mine.reduce((a, p) => a + (p.views ?? 0), 0),
      averageStandChange: changes.length ? Math.round(avg(changes)! * 10_000) / 10_000 : null,
    },
    best: best ? { submissionId: best.submissionId, postedAt: best.postedAt, brandName: best.brand.name, impact: best.impact.atStand } : null,
    ranking: { position: position >= 0 ? position + 1 : null, of: leaderboard.length },
    // doar numele și cifrele publice ale celorlalți ambasadori
    leaderboard,
    posts: mine,
  };
}

// ---------- Liste ----------

export async function myFestivals(involved: Map<string, LiveRole>, now = new Date()) {
  const festivals = await OrganizationModel.find({ type: "FESTIVAL", _id: { $in: [...involved.keys()] } }).select("name startsAt endsAt").lean();
  return festivals.map((f) => ({
    id: String(f._id), name: f.name, startsAt: f.startsAt ?? null, endsAt: f.endsAt ?? null,
    status: festivalStatus(f, now), role: involved.get(String(f._id))!,
  })).sort((a, b) => ({ LIVE: 0, UPCOMING: 1, ENDED: 2 })[a.status] - ({ LIVE: 0, UPCOMING: 1, ENDED: 2 })[b.status]);
}

export function assertInvolved(involved: Map<string, LiveRole> | null, festivalId: string): LiveRole {
  const role = involved === null ? "ADMIN" : involved.get(festivalId);
  if (!role) throw notFound("Festivalul nu există sau nu participi la el.");
  return role;
}
