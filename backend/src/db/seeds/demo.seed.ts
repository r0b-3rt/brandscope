import { creatorRating } from "../../modules/reports/videoScores.js";
import { ensureScenarios } from "../../modules/simulation/simulation.service.js";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Types } from "mongoose";
import type { VideoBrief } from "../../modules/ai/ai.types.js";
import type { Platform } from "../../core/db/enums.js";
import { addDays, addHours, addMinutes, bucharestAt, bucharestDayStart, bucharestParts } from "../../core/utils/dates.js";
import {
  type MinuteCount,
  averageScore,
  trafficEffect,
} from "../../core/utils/metrics.js";
import { hashSecret } from "../../core/utils/password.js";
import { calculateReport, templateNarrative } from "../../modules/reports/reportBuilder.service.js";
import type { ReportFacts } from "../../modules/reports/reports.types.js";
import {
  CampaignModel,
  ConnectedAccountModel,
  EmailTokenModel,
  MembershipModel,
  MessageModel,
  MetricSnapshotModel,
  OrganizationModel,
  ReportModel,
  SalesUploadModel,
  SensorCountModel,
  StandModel,
  SubmissionModel,
  TrackingLinkModel,
  UserModel,
} from "../../models/index.js";
import {
  CREATORS,
  DEMO_DOMAIN,
  DEMO_FESTIVAL_CODE,
  DEMO_PASSWORD,
  DEMO_VIDEO_BRIEF,
  FESTIVAL,
  HOURLY_PROFILE,
  IULIA_SCENARIO_HOURLY,
  SPONSORS,
  demoEmail,
} from "./data.js";
import { type Random, createRandom } from "./random.js";
import { simplePdf } from "./simplePdf.js";

const DEFAULT_STORAGE_DIR = path.resolve(import.meta.dirname, "../../../storage");
const TRAFFIC_DAYS = 5;
const FIRST_HOUR = 12;
const LAST_HOUR = 23;

type DeliverableState = "NOT_STARTED" | "SENT" | "CHANGES_REQUESTED" | "POSTED";

interface DeliverablePlan {
  creator: string;
  platform: Platform;
  fee: number;
  expectedViews: number;
  deadlineInDays: number;
  state: DeliverableState;
  /** Pentru POSTED: ziua (față de azi) și ora locală a postării. */
  postedDay?: number;
  postedHour?: number;
  /** Views la momentul rulării seed-ului. */
  viewsNow?: number;
  /** Cerințele trecute (implicit toate). */
  passed?: string[];
  clicksNow?: number;
  /** Răspunsul la invitație (implicit ACCEPTED). INVITED/DECLINED nu au clipuri. */
  invitation?: "INVITED" | "DECLINED";
  declineReason?: string;
}

interface CampaignPlan {
  key: string;
  sponsor: string;
  title: string;
  product: string;
  discountCode: string | null;
  cpm: number;
  requirements?: VideoBrief;
  deliverables: DeliverablePlan[];
  /** Perioada campaniei, în zile față de azi. Implicit: acum 12 zile → ultimul termen. */
  startsInDays?: number;
  endsInDays?: number;
  status?: "DRAFT" | "ACTIVE" | "COMPLETED";
  /** Campanie din afara festivalului (istoricul influencerului). */
  outsideFestival?: boolean;
}

/** Bani în subunitate. CPM 25 lei = 2.500 bani. */
const CAMPAIGNS: CampaignPlan[] = [
  {
    key: "cartofiseria-festival",
    sponsor: "cartofiseria",
    title: "Reducere de festival la Cartofiseria",
    product: "Cartofi prăjiți cu sos de casă",
    discountCode: "BEACH20",
    cpm: 2_500,
    requirements: [
      { id: "r1", text: "Spune numele Cartofiseria", type: "SPOKEN" },
      { id: "r2", text: "Arată porția de cartofi în primele 5 secunde", type: "VISUAL" },
      { id: "r3", text: "Menționează codul BEACH20 (spus sau pe ecran)", type: "DISCOUNT_CODE" },
    ],
    deliverables: [
      {
        creator: "iulia",
        platform: "TIKTOK",
        fee: 150_000,
        expectedViews: 60_000,
        deadlineInDays: -2,
        state: "POSTED",
        postedDay: -2,
        postedHour: 19,
        viewsNow: 112_000,
        clicksNow: 1_840,
      },
      {
        creator: "maria",
        platform: "INSTAGRAM",
        fee: 80_000,
        expectedViews: 30_000,
        deadlineInDays: -3,
        state: "POSTED",
        postedDay: -3,
        postedHour: 18,
        viewsNow: 26_500,
        passed: ["r1", "r2"],
        clicksNow: 410,
      },
    ],
  },
  {
    // Campania pentru fluxul live: v1.mp4 (fără cod) → v2.mp4 → trimitere → aprobare → postare → raport.
    key: "cartofiseria-live",
    sponsor: "cartofiseria",
    title: "Weekendul final la Cartofiseria",
    product: "Cartofi prăjiți cu sos de casă",
    discountCode: "FINAL15",
    cpm: 2_500,
    requirements: DEMO_VIDEO_BRIEF,
    deliverables: [
      { creator: "iulia", platform: "TIKTOK", fee: 120_000, expectedViews: 50_000, deadlineInDays: 2, state: "NOT_STARTED" },
    ],
  },
  {
    key: "racoare",
    sponsor: "racoare",
    title: "Vara cu Limonada Răcoare",
    product: "Limonadă cu mentă",
    discountCode: "RACOARE10",
    cpm: 2_200,
    deliverables: [
      {
        creator: "andrei",
        platform: "TIKTOK",
        fee: 100_000,
        expectedViews: 40_000,
        deadlineInDays: -8,
        state: "POSTED",
        // Acum 8 zile: are sigur ≥ 168 h, deci are și raport de 7 zile, oricând ar rula seed-ul.
        postedDay: -8,
        postedHour: 17,
        viewsNow: 68_000,
        clicksNow: 720,
      },
    ],
  },
  {
    key: "voltaj",
    sponsor: "voltaj",
    title: "Voltaj la scena principală",
    product: "Băutură energizantă Voltaj",
    discountCode: null,
    cpm: 3_000,
    deliverables: [
      {
        creator: "tudor",
        platform: "TIKTOK",
        fee: 200_000,
        expectedViews: 90_000,
        deadlineInDays: -4,
        state: "POSTED",
        postedDay: -4,
        postedHour: 21,
        viewsNow: 154_000,
        clicksNow: 1_120,
      },
      { creator: "andrei", platform: "INSTAGRAM", fee: 60_000, expectedViews: 20_000, deadlineInDays: 1, state: "SENT" },
    ],
  },
  {
    key: "nisipval",
    sponsor: "nisipval",
    title: "Colecția de plajă Nisip & Val",
    product: "Costume de baie",
    discountCode: "VAL15",
    cpm: 2_800,
    deliverables: [
      {
        creator: "maria",
        platform: "INSTAGRAM",
        fee: 70_000,
        expectedViews: 25_000,
        deadlineInDays: 2,
        state: "CHANGES_REQUESTED",
        passed: ["r1", "r2"],
      },
    ],
  },
  {
    key: "ritm",
    sponsor: "ritm",
    title: "Ritm Audio: bass-ul festivalului",
    product: "Căști wireless Ritm One",
    discountCode: null,
    cpm: 3_200,
    deliverables: [
      {
        creator: "tudor",
        platform: "TIKTOK",
        fee: 90_000,
        expectedViews: 50_000,
        deadlineInDays: -1,
        state: "POSTED",
        postedDay: -1,
        postedHour: 20,
        viewsNow: 38_000,
        clicksNow: 260,
      },
    ],
  },
  {
    key: "brizo",
    sponsor: "brizo",
    title: "Înghețată la apus cu Brizo",
    product: "Gelato artizanal",
    discountCode: "BRIZO10",
    cpm: 2_400,
    deliverables: [
      {
        creator: "iulia",
        platform: "TIKTOK",
        fee: 110_000,
        expectedViews: 45_000,
        deadlineInDays: -5,
        state: "POSTED",
        postedDay: -5,
        postedHour: 16,
        viewsNow: 71_000,
        clicksNow: 980,
      },
    ],
  },
  {
    key: "solar",
    sponsor: "solar",
    title: "Protecție solară Solar SPF",
    product: "Cremă SPF 50",
    discountCode: "SOLAR",
    cpm: 2_600,
    deliverables: [
      { creator: "maria", platform: "INSTAGRAM", fee: 50_000, expectedViews: 20_000, deadlineInDays: 3, state: "NOT_STARTED" },
    ],
  },
  {
    key: "pixel",
    sponsor: "pixel",
    title: "Internet nelimitat la festival",
    product: "Abonament Pixel Mobile",
    discountCode: null,
    cpm: 3_500,
    deliverables: [
      {
        creator: "andrei",
        platform: "TIKTOK",
        fee: 90_000,
        expectedViews: 40_000,
        deadlineInDays: -3,
        state: "POSTED",
        postedDay: -3,
        postedHour: 20,
        viewsNow: 52_000,
        passed: ["r1"],
        clicksNow: 340,
      },
    ],
  },
  // Ciornă a Cartofiseriei: încă nepublicată, invizibilă pentru influenceri.
  {
    key: "cartofiseria-draft",
    sponsor: "cartofiseria",
    title: "Cartofi de iarnă (ciornă)",
    product: "Cartofi cu brânză și smântână",
    discountCode: "IARNA10",
    cpm: 2_500,
    startsInDays: 20,
    endsInDays: 40,
    status: "DRAFT",
    outsideFestival: true,
    deliverables: [
      { creator: "tudor", platform: "TIKTOK", fee: 90_000, expectedViews: 40_000, deadlineInDays: 35, state: "NOT_STARTED" },
    ],
  },
  // Invitație nouă pentru Iulia, încă fără răspuns (apare în calendar și în „Invitații”).
  {
    key: "ritm-lansare",
    sponsor: "ritm",
    title: "Lansarea căștilor Ritm One Pro",
    product: "Căști wireless Ritm One Pro",
    discountCode: "RITMPRO",
    cpm: 3_200,
    startsInDays: 3,
    endsInDays: 14,
    deliverables: [
      { creator: "iulia", platform: "TIKTOK", fee: 130_000, expectedViews: 55_000, deadlineInDays: 10, state: "NOT_STARTED", invitation: "INVITED" },
      { creator: "maria", platform: "INSTAGRAM", fee: 70_000, expectedViews: 25_000, deadlineInDays: 10, state: "NOT_STARTED",
        invitation: "DECLINED", declineReason: "Nu am timp în perioada asta, poate data viitoare." },
    ],
  },
  // Istoricul Iuliei din afara festivalului: dă graficul notei și variația față de acum 30 de zile.
  {
    key: "pixel-primavara",
    sponsor: "pixel",
    title: "Pixel Mobile pentru creatori",
    product: "Abonament Pixel Mobile",
    discountCode: "PIXEL5",
    cpm: 3_500,
    startsInDays: -85,
    endsInDays: -70,
    status: "COMPLETED",
    outsideFestival: true,
    deliverables: [
      { creator: "iulia", platform: "TIKTOK", fee: 80_000, expectedViews: 40_000, deadlineInDays: -72, state: "POSTED",
        postedDay: -74, postedHour: 18, viewsNow: 31_000, passed: ["r1", "r2"], clicksNow: 210 },
    ],
  },
  {
    key: "brizo-mai",
    sponsor: "brizo",
    title: "Gelato artizanal Brizo",
    product: "Gelato artizanal",
    discountCode: "MAI10",
    cpm: 2_400,
    startsInDays: -55,
    endsInDays: -42,
    status: "COMPLETED",
    outsideFestival: true,
    deliverables: [
      { creator: "iulia", platform: "TIKTOK", fee: 90_000, expectedViews: 40_000, deadlineInDays: -44, state: "POSTED",
        postedDay: -46, postedHour: 17, viewsNow: 44_000, passed: ["r1", "r2"], clicksNow: 390 },
    ],
  },
  {
    key: "racoare-iunie",
    sponsor: "racoare",
    title: "Limonadă pentru sesiune",
    product: "Limonadă cu mentă",
    discountCode: "SESIUNE",
    cpm: 2_200,
    startsInDays: -30,
    endsInDays: -18,
    status: "COMPLETED",
    outsideFestival: true,
    deliverables: [
      { creator: "iulia", platform: "TIKTOK", fee: 100_000, expectedViews: 45_000, deadlineInDays: -20, state: "POSTED",
        postedDay: -22, postedHour: 19, viewsNow: 61_000, clicksNow: 640 },
    ],
  },
];

type Requirement = NonNullable<CampaignPlan["requirements"]>[number];

function defaultRequirements(sponsorName: string, product: string, code: string | null): Requirement[] {
  return [
    { id: "r1", text: `Spune numele ${sponsorName}`, type: "SPOKEN" },
    { id: "r2", text: `Arată produsul (${product})`, type: "VISUAL" },
    ...(code ? [{ id: "r3", text: `Menționează codul ${code}`, type: "DISCOUNT_CODE" as const }] : []),
  ];
}

export interface SeedSummary {
  now: Date;
  removed: number;
  counts: Record<string, number>;
  accounts: { role: string; name: string; email: string; password: string }[];
  sensorKey: { stand: string; standId: string; key: string };
  liveCampaignId: string;
  iuliaEffect: ReturnType<typeof trafficEffect>;
}

/** Șterge tot ce aparține conturilor de demo (emailuri @demo.brandscope.ro). Nu atinge alte conturi. */
export async function removeDemoData(): Promise<number> {
  const users = await UserModel.find({ email: new RegExp(`@${DEMO_DOMAIN.replace(/\./g, "\\.")}$`) }).select("_id");
  const userIds = users.map((u) => u._id);
  const orgIds = (await MembershipModel.find({ userId: { $in: userIds } }).select("organizationId")).map(
    (m) => m.organizationId,
  );
  const campaignIds = (await CampaignModel.find({ brandId: { $in: orgIds } }).select("_id")).map((c) => c._id);
  const submissionIds = (await SubmissionModel.find({ campaignId: { $in: campaignIds } }).select("_id")).map((s) => s._id);
  const standIds = (await StandModel.find({ festivalId: { $in: orgIds } }).select("_id")).map((s) => s._id);

  const results = await Promise.all([
    MetricSnapshotModel.deleteMany({ submissionId: { $in: submissionIds } }),
    SubmissionModel.deleteMany({ _id: { $in: submissionIds } }),
    TrackingLinkModel.deleteMany({ campaignId: { $in: campaignIds } }),
    ReportModel.deleteMany({
      $or: [{ brandId: { $in: orgIds } }, { festivalId: { $in: orgIds } }, { campaignId: { $in: campaignIds } }],
    }),
    CampaignModel.deleteMany({ _id: { $in: campaignIds } }),
    SensorCountModel.deleteMany({ standId: { $in: standIds } }),
    StandModel.deleteMany({ _id: { $in: standIds } }),
    SalesUploadModel.deleteMany({ brandId: { $in: orgIds } }),
    MessageModel.deleteMany({ $or: [{ fromOrgId: { $in: orgIds } }, { toOrgId: { $in: orgIds } }] }),
    ConnectedAccountModel.deleteMany({ organizationId: { $in: orgIds } }),
    EmailTokenModel.deleteMany({ userId: { $in: userIds } }),
    MembershipModel.deleteMany({ $or: [{ userId: { $in: userIds } }, { organizationId: { $in: orgIds } }] }),
    OrganizationModel.deleteMany({ _id: { $in: orgIds } }),
    UserModel.deleteMany({ _id: { $in: userIds } }),
  ]);
  return results.reduce((sum, r) => sum + r.deletedCount, 0);
}

/** Views în timp: creștere rapidă la început, apoi se aplatizează. */
function viewsCurve(viewsNow: number, hoursSincePost: number) {
  const tau = 18;
  const asymptote = viewsNow / (1 - Math.exp(-hoursSincePost / tau));
  return (hours: number) => Math.round(asymptote * (1 - Math.exp(-Math.max(hours, 0) / tau)));
}

interface PostedInfo {
  submissionId: Types.ObjectId;
  campaign: CampaignPlan;
  deliverable: DeliverablePlan;
  creatorId: Types.ObjectId;
  brandId: Types.ObjectId;
  campaignId: Types.ObjectId;
  postedAt: Date;
  postUrl: string;
  brief: ReportFacts["brief"];
  linkCode: string;
  snapshots: { capturedAt: Date; views: number; likes: number; comments: number; shares: number; saves: number | null }[];
}

export interface SeedOptions {
  now?: Date;
  /** Unde se scriu PDF-urile de vânzări (implicit backend/storage). */
  storageDir?: string;
}

export async function runDemoSeed({ now = new Date(), storageDir = DEFAULT_STORAGE_DIR }: SeedOptions = {}): Promise<SeedSummary> {
  const rnd: Random = createRandom();
  const removed = await removeDemoData();
  await ensureScenarios();

  // ---------- Conturi ----------
  const passwordHash = await hashSecret(DEMO_PASSWORD);
  const festivalCodeHash = await hashSecret(DEMO_FESTIVAL_CODE);
  const accounts: SeedSummary["accounts"] = [];

  const festival = await OrganizationModel.create({
    type: "FESTIVAL",
    name: FESTIVAL.name,
    startsAt: bucharestDayStart(now, -TRAFFIC_DAYS),
    endsAt: bucharestDayStart(now, 3),
    costs: FESTIVAL.costs,
  });
  const festivalOwner = await UserModel.create({ email: demoEmail("festival"), passwordHash: festivalCodeHash, emailVerified: true });
  const festivalMember = await UserModel.create({ email: demoEmail("coleg.festival"), passwordHash, emailVerified: true });
  await MembershipModel.create([
    { userId: festivalOwner._id, organizationId: festival._id, role: "OWNER", canViewStats: true },
    { userId: festivalMember._id, organizationId: festival._id, role: "MEMBER", canViewStats: false },
  ]);
  accounts.push(
    { role: "Festival (OWNER)", name: festival.name, email: festivalOwner.email, password: DEMO_FESTIVAL_CODE },
    { role: "Festival (MEMBER, fără statistici)", name: festival.name, email: festivalMember.email, password: DEMO_PASSWORD },
  );

  const sponsors = new Map<string, Types.ObjectId>();
  for (const s of SPONSORS) {
    const org = await OrganizationModel.create({ type: "BRAND", name: s.name, niche: s.niche });
    const user = await UserModel.create({ email: demoEmail(s.key), passwordHash, emailVerified: true });
    await MembershipModel.create({ userId: user._id, organizationId: org._id, role: "OWNER", canViewStats: true });
    sponsors.set(s.key, org._id);
    accounts.push({ role: "Sponsor", name: s.name, email: user.email, password: DEMO_PASSWORD });
  }

  const creators = new Map<string, Types.ObjectId>();
  const handles = new Map<string, Partial<Record<Platform, string>>>();
  for (const c of CREATORS) {
    const org = await OrganizationModel.create({ type: "CREATOR", name: c.name, niche: c.niche });
    const user = await UserModel.create({ email: demoEmail(c.key), passwordHash, emailVerified: true });
    await MembershipModel.create({ userId: user._id, organizationId: org._id, role: "OWNER", canViewStats: true });
    await ConnectedAccountModel.insertMany(
      c.accounts.map((a, i) => ({
        organizationId: org._id,
        platform: a.platform,
        externalId: `demo-${c.key}-${i}`,
        handle: a.handle,
        followers: a.followers,
        source: "MOCK",
      })),
    );
    creators.set(c.key, org._id);
    handles.set(c.key, Object.fromEntries(c.accounts.map((a) => [a.platform, a.handle])));
    accounts.push({ role: "Influencer", name: c.name, email: user.email, password: DEMO_PASSWORD });
  }

  // ---------- Standuri și trafic ----------
  const sensorKeys = new Map<string, string>();
  const stands = new Map<string, Types.ObjectId>();
  for (const s of SPONSORS) {
    const key = `senzor-${s.key}-demo`;
    sensorKeys.set(s.key, key);
    const stand = await StandModel.create({
      festivalId: festival._id,
      brandId: sponsors.get(s.key)!,
      name: s.name,
      x: s.stand.x,
      y: s.stand.y,
      fee: s.stand.fee,
      sensorKeyHash: await hashSecret(key),
      calibration: 1,
    });
    stands.set(s.key, stand._id);
  }

  const iuliaPostedAt = bucharestAt(now, -2, 19);
  const iuliaDayStart = bucharestDayStart(now, -2).getTime();
  const sensorDocs: { standId: Types.ObjectId; minute: Date; count: number; source: "SIMULATOR" }[] = [];
  const cartofiseriaCounts: MinuteCount[] = [];
  for (let day = -TRAFFIC_DAYS; day <= -1; day++) {
    for (const s of SPONSORS) {
      const standId = stands.get(s.key)!;
      const scenarioDay = s.key === "cartofiseria" && bucharestDayStart(now, day).getTime() === iuliaDayStart;
      for (let hour = FIRST_HOUR; hour <= LAST_HOUR; hour++) {
        const target = scenarioDay
          ? IULIA_SCENARIO_HOURLY[hour]!
          : Math.round(rnd.around(HOURLY_PROFILE[hour]! * s.stand.popularity, 0.15));
        const perMinute = rnd.distribute(target, 60);
        const hourStart = bucharestAt(now, day, hour);
        perMinute.forEach((count, m) => {
          const doc = { standId, minute: addMinutes(hourStart, m), count, source: "SIMULATOR" as const };
          sensorDocs.push(doc);
          if (s.key === "cartofiseria") cartofiseriaCounts.push({ minute: doc.minute, count });
        });
      }
    }
  }
  await SensorCountModel.insertMany(sensorDocs, { ordered: false });
  const lastMinute = addMinutes(bucharestAt(now, -1, LAST_HOUR), 59);
  await StandModel.updateMany({ festivalId: festival._id }, { lastSeenAt: lastMinute });
  const iuliaEffect = trafficEffect(cartofiseriaCounts, iuliaPostedAt, 1);

  // ---------- Campanii, video-uri, cifre ----------
  const posted: PostedInfo[] = [];
  let liveCampaignId = "";
  let submissionCount = 0;
  let snapshotCount = 0;
  let trackingCount = 0;

  for (const plan of CAMPAIGNS) {
    const sponsor = SPONSORS.find((s) => s.key === plan.sponsor)!;
    const brandId = sponsors.get(plan.sponsor)!;
    const requirements = plan.requirements ?? defaultRequirements(sponsor.name, plan.product, plan.discountCode);
    const targetUrl = `https://${plan.sponsor}.example.com/beach-please`;
    const startsInDays = plan.startsInDays ?? -12;
    const campaignStatus = plan.status ?? "ACTIVE";
    // Campaniile de festival active țin cel puțin încă 3 zile, ca verificarea automată să nu le închidă imediat.
    const endsInDays = plan.endsInDays ?? Math.max(3, ...plan.deliverables.map((d) => d.deadlineInDays));
    const invitedAt = bucharestAt(now, startsInDays - 3, 10);
    const respondedAt = addDays(invitedAt, 1);
    const campaign = await CampaignModel.create({
      brandId,
      festivalId: plan.outsideFestival ? null : festival._id,
      title: plan.title,
      product: plan.product,
      startsAt: bucharestAt(now, startsInDays, 0),
      endsAt: bucharestAt(now, endsInDays, 23, 59),
      discountCode: plan.discountCode,
      targetUrl,
      budget: plan.deliverables.reduce((sum, d) => sum + d.fee, 0),
      cpm: plan.cpm,
      requirements,
      deliverables: plan.deliverables.map((d) => {
        const deadline = bucharestAt(now, d.deadlineInDays, 23, 59);
        if (campaignStatus === "DRAFT") {
          return { creatorId: creators.get(d.creator)!, slots: [{ platform: d.platform, count: 1 }], deadline,
            fee: d.fee, expectedViews: d.expectedViews, status: "DRAFT", history: [] };
        }
        const status = d.invitation ?? "ACCEPTED";
        const completedAt = d.state === "POSTED" ? bucharestAt(now, d.postedDay!, d.postedHour!) : null;
        // Invitațiile fără răspuns expiră peste 2 zile; celelalte au istoricul complet.
        const expiresAt = status === "INVITED" ? addDays(now, 2) : addDays(invitedAt, 3);
        const history = [
          { type: "INVITED", at: invitedAt, by: "BRAND", fee: d.fee, deadline },
          ...(status === "INVITED" ? [] : [{
            type: status, at: respondedAt, by: "CREATOR",
            reason: status === "DECLINED" ? d.declineReason ?? null : null,
          }]),
          ...(completedAt ? [{ type: "COMPLETED", at: completedAt, by: "SYSTEM" }] : []),
        ];
        return {
          creatorId: creators.get(d.creator)!,
          slots: [{ platform: d.platform, count: 1 }],
          deadline,
          fee: d.fee,
          expectedViews: d.expectedViews,
          status,
          invitedAt: status === "INVITED" ? addDays(now, -1) : invitedAt,
          expiresAt,
          respondedAt: status === "INVITED" ? null : respondedAt,
          declineReason: status === "DECLINED" ? d.declineReason ?? null : null,
          // Un singur clip per livrabil: e complet la postare.
          completedAt,
          history,
        };
      }),
      status: campaignStatus,
      publishedAt: campaignStatus === "DRAFT" ? null : invitedAt,
      completedAt: campaignStatus === "COMPLETED" ? bucharestAt(now, endsInDays, 23, 59) : null,
      createdAt: invitedAt,
    });
    if (plan.key === "cartofiseria-live") liveCampaignId = String(campaign._id);

    for (const d of plan.deliverables) {
      if (d.invitation || campaignStatus === "DRAFT") continue;
      const creatorId = creators.get(d.creator)!;
      const linkCode = plan.key === "cartofiseria-live" ? `${d.creator}-final`
        : plan.outsideFestival ? `${d.creator}-${plan.key}` : `${d.creator}-${plan.sponsor}`;
      await TrackingLinkModel.create({
        code: linkCode,
        campaignId: campaign._id,
        creatorId,
        targetUrl,
        discountCode: plan.discountCode,
        clicks: d.clicksNow ?? 0,
        source: "MOCK",
      });
      trackingCount++;
      if (d.state === "NOT_STARTED") continue;

      const passedIds = d.passed ?? requirements.map((r) => r.id);
      const durationSec = 28 + rnd.int(0, 20);
      const analysis = {
        requirements: requirements.map((r, i) => {
          const passed = passedIds.includes(r.id);
          return {
            requirementId: r.id,
            passed,
            second: passed ? Math.min(2 + i * 7 + rnd.int(0, 4), durationSec) : null,
            evidence: passed ? `Momentul în care apare: „${r.text}”.` : "Nu apare în video.",
          };
        }),
        highlights: [
          { second: 1, text: "Deschidere cu produsul în prim-plan" },
          { second: Math.min(15, durationSec), text: "Reacția la primul gust" },
        ],
        summary:
          passedIds.length === requirements.length
            ? "Video-ul respectă toate cerințele din brief."
            : `Video-ul respectă ${passedIds.length} din ${requirements.length} cerințe.`,
        source: "MOCK",
        model: null,
        analyzedAt: addDays(now, -8),
      };
      const score = Math.round((passedIds.length / requirements.length) * 100) / 10;
      const base = {
        campaignId: campaign._id,
        creatorId,
        platform: d.platform,
        version: 1,
        video: { path: `storage/demo/seed-${plan.key}-${d.creator}.mp4`, hash: `seed-${plan.key}-${d.creator}`, durationSec },
        analysis,
        score,
      };

      if (d.state === "SENT") {
        await SubmissionModel.create({ ...base, status: "SENT" });
        submissionCount++;
        continue;
      }
      if (d.state === "CHANGES_REQUESTED") {
        await SubmissionModel.create({
          ...base,
          status: "CHANGES_REQUESTED",
          sponsorDecision: {
            decision: "CHANGES_REQUESTED",
            message: `Arată te rog și codul ${plan.discountCode} pe ecran, în primele 10 secunde.`,
            at: addDays(now, -1),
          },
        });
        submissionCount++;
        continue;
      }

      // POSTED
      const postedAt = bucharestAt(now, d.postedDay!, d.postedHour!);
      const hoursSince = (now.getTime() - postedAt.getTime()) / 3_600_000;
      const handle = handles.get(d.creator)?.[d.platform] ?? "@demo";
      const externalId = `${7_400_000_000_000_000_000n + BigInt(rnd.int(1, 999_999))}`;
      const url =
        d.platform === "TIKTOK"
          ? `https://www.tiktok.com/${handle}/video/${externalId}`
          : `https://www.instagram.com/reel/DEMO${externalId.slice(-6)}/`;
      const submission = await SubmissionModel.create({
        ...base,
        status: "POSTED",
        // Rapoartele le face seed-ul mai jos; coada de rapoarte nu le mai programează a doua oară.
        reportsScheduledAt: now,
        sponsorDecision: { decision: "APPROVED", message: "Arată foarte bine, poți posta!", at: addHours(postedAt, -20) },
        postLinks: [{ url, externalId, postedAt }],
      });
      submissionCount++;

      const curve = viewsCurve(d.viewsNow!, hoursSince);
      const likeRate = rnd.around(0.075, 0.2);
      const snapshots: PostedInfo["snapshots"] = [];
      for (let h = 1; h <= hoursSince; h += h < 48 ? 1 : 6) {
        const views = curve(h);
        snapshots.push({
          capturedAt: addHours(postedAt, h),
          views,
          likes: Math.round(views * likeRate),
          comments: Math.round(views * 0.006),
          shares: Math.round(views * 0.011),
          // TikTok Display API nu dă salvări: le lăsăm „indisponibil”, ca în modul live.
          saves: d.platform === "TIKTOK" ? null : Math.round(views * 0.009),
        });
      }
      await MetricSnapshotModel.insertMany(
        snapshots.map((s) => ({ ...s, submissionId: submission._id, platform: d.platform, source: "MOCK" })),
      );
      snapshotCount += snapshots.length;
      posted.push({
        submissionId: submission._id,
        campaign: plan,
        deliverable: d,
        creatorId,
        brandId,
        campaignId: campaign._id,
        postedAt,
        postUrl: url,
        linkCode,
        brief: {
          source: "MOCK", summary: analysis.summary, passed: passedIds.length, total: requirements.length,
          requirements: requirements.map(({ id, text }, index) => {
            const result = analysis.requirements[index]!;
            return { id, text, passed: result.passed, second: result.second, evidence: result.evidence, framePath: null };
          }),
        },
        snapshots,
      });
    }
  }

  // ---------- Vânzări (PDF-uri de exemplu) ----------
  const salesDir = path.join(storageDir, "sales-pdfs");
  await mkdir(salesDir, { recursive: true });
  // PDF-urile de demo din rulările anterioare (pot avea altă dată în nume).
  for (const f of await readdir(salesDir)) {
    if (/^demo-.*\.pdf$/.test(f)) await rm(path.join(salesDir, f));
  }
  const salesUploads = [
    await createSalesUpload({
      sponsorKey: "cartofiseria",
      sponsorName: "Cartofiseria",
      product: "Cartofi mari",
      unitPrice: 2_500,
      code: "BEACH20",
      codeFromHour: 19,
      day: -2,
      hourlyBase: [10, 11, 12, 14, 12, 11, 10, 8],
      codeHourly: [0, 0, 0, 6, 15, 22, 27, 14],
    }),
    await createSalesUpload({
      sponsorKey: "brizo",
      sponsorName: "Brizo Gelato",
      product: "Gelato 2 cupe",
      unitPrice: 1_800,
      code: "BRIZO10",
      codeFromHour: 16,
      day: -5,
      hourlyBase: [14, 16, 18, 15, 12, 10, 8, 6],
      codeHourly: [5, 9, 7, 5, 4, 2, 1, 0],
    }),
  ];

  async function createSalesUpload(o: {
    sponsorKey: string;
    sponsorName: string;
    product: string;
    unitPrice: number;
    code: string;
    codeFromHour: number;
    day: number;
    hourlyBase: number[];
    codeHourly: number[];
  }) {
    const entries: { from: Date; to: Date; product: string; quantity: number; amount: number; discountCode: string | null }[] = [];
    const lines: string[] = [];
    const dayParts = bucharestParts(bucharestDayStart(now, o.day));
    const dateLabel = `${String(dayParts.day).padStart(2, "0")}.${String(dayParts.month).padStart(2, "0")}.${dayParts.year}`;
    const lei = (bani: number) => (bani / 100).toFixed(2).replace(".", ",");
    o.hourlyBase.forEach((qty, i) => {
      const hour = 16 + i;
      const from = bucharestAt(now, o.day, hour);
      const to = addHours(from, 1);
      const label = `${String(hour).padStart(2, "0")}:00-${String((hour + 1) % 24).padStart(2, "0")}:00`;
      entries.push({ from, to, product: o.product, quantity: qty, amount: qty * o.unitPrice, discountCode: null });
      lines.push(`${label} | ${o.product} | ${qty} | ${lei(qty * o.unitPrice)} | -`);
      const codeQty = hour >= o.codeFromHour ? o.codeHourly[i]! : 0;
      if (codeQty > 0) {
        const discounted = Math.round(o.unitPrice * 0.8);
        entries.push({ from, to, product: o.product, quantity: codeQty, amount: codeQty * discounted, discountCode: o.code });
        lines.push(`${label} | ${o.product} | ${codeQty} | ${lei(codeQty * discounted)} | ${o.code}`);
      }
    });
    const fileName = `demo-${o.sponsorKey}-${dayParts.year}${String(dayParts.month).padStart(2, "0")}${String(dayParts.day).padStart(2, "0")}.pdf`;
    const filePath = path.join(salesDir, fileName);
    await writeFile(
      filePath,
      simplePdf([
        `${o.sponsorName} - vanzari stand ${FESTIVAL.name} - ${dateLabel}`,
        "DATE DE EXEMPLU (seed)",
        "",
        "ora | produs | cantitate | suma | cod",
        ...lines,
      ]),
    );
    return SalesUploadModel.create({
      brandId: sponsors.get(o.sponsorKey)!,
      standId: stands.get(o.sponsorKey)!,
      filePath: path.relative(path.resolve(storageDir, ".."), filePath),
      status: "PROCESSED",
      source: "MOCK",
      entries,
    });
  }

  // ---------- Rapoarte (24 h și 7 zile) ----------
  let reportCount = 0;
  const creatorScores = new Map<string, number[]>();
  for (const p of posted) {
    for (const milestone of ["24H", "7D"] as const) {
      const hours = milestone === "24H" ? 24 : 168;
      const at = addHours(p.postedAt, hours);
      if (at > now) continue;
      const snap = [...p.snapshots].reverse().find((s) => s.capturedAt <= at);
      if (!snap) continue;
      const sentimentPositive = 0.7 + rnd.next() * 0.2;
      const timeShare = snap.views / p.deliverable.viewsNow!;
      const isIulia = p.campaign.key === "cartofiseria-festival" && p.deliverable.creator === "iulia";
      const codeSales = salesUploads[0]!.entries.filter((e) => e.discountCode === "BEACH20");
      const data = calculateReport({
        campaign: { title: p.campaign.title, product: p.campaign.product },
        creator: { name: CREATORS.find(({ key }) => key === p.deliverable.creator)!.name },
        platform: p.deliverable.platform, postedAt: p.postedAt, postUrl: p.postUrl, asOf: at, generatedAt: at,
        snapshot: { ...snap, source: "MOCK", sentimentPositive },
        history: p.snapshots.filter(({ capturedAt }) => capturedAt <= at)
          .map(({ capturedAt, views }) => ({ capturedAt, views, source: "MOCK" })),
        expectedViews: p.deliverable.expectedViews, fee: p.deliverable.fee,
        adsBudget: p.deliverable.fee, cpm: p.campaign.cpm, brief: p.brief,
        tracking: { code: p.linkCode, clicks: Math.round((p.deliverable.clicksNow ?? 0) * timeShare),
          discountCode: p.campaign.discountCode, observedAt: at, source: "MOCK" },
        sales: isIulia ? { source: "MOCK",
          codeUses: codeSales.reduce((sum, entry) => sum + entry.quantity, 0),
          codeRevenue: codeSales.reduce((sum, entry) => sum + entry.amount, 0) } : null,
        trafficEffect: isIulia ? { ...iuliaEffect, source: "SIMULATOR" } : null,
        mediaPaths: { video: null },
      });
      await ReportModel.create({
        type: "CAMPAIGN",
        campaignId: p.campaignId,
        submissionId: p.submissionId,
        brandId: p.brandId,
        festivalId: p.campaign.outsideFestival ? null : festival._id,
        creatorId: p.creatorId,
        milestone,
        status: "READY",
        score: data.score.score,
        createdAt: at,
        scheduledFor: at,
        data: { ...data, generatedBy: "seed", narrative: templateNarrative(data) },
      });
      reportCount++;
      const list = creatorScores.get(String(p.creatorId)) ?? [];
      list.push(data.score.score ?? 0);
      creatorScores.set(String(p.creatorId), list);
    }
  }
  // aceeași regulă ca după fiecare raport: media notelor clipurilor (raportul cel mai complet al fiecăruia)
  for (const creatorId of creatorScores.keys()) {
    await OrganizationModel.updateOne({ _id: creatorId }, { rating: await creatorRating(creatorId) });
  }

  // ---------- Mesaje ----------
  const cartofiseria = sponsors.get("cartofiseria")!;
  const iulia = creators.get("iulia")!;
  await MessageModel.create([
    {
      fromOrgId: cartofiseria,
      toOrgId: iulia,
      text: "Salut, Iulia! Clipul cu BEACH20 a adus multă lume la stand. Facem unul și pentru weekendul final? Detaliile sunt în campanie.",
      aiDrafted: true,
      createdAt: addHours(now, -10),
    },
    {
      fromOrgId: iulia,
      toOrgId: cartofiseria,
      text: "Sigur! Filmez mâine seară la stand.",
      aiDrafted: false,
      readAt: addHours(now, -8),
      createdAt: addHours(now, -9),
    },
    {
      fromOrgId: sponsors.get("nisipval")!,
      toOrgId: creators.get("maria")!,
      text: "Mulțumim pentru video! Te rugăm să arăți și codul VAL15 pe ecran.",
      aiDrafted: true,
      createdAt: addDays(now, -1),
    },
  ]);

  return {
    now,
    removed,
    counts: {
      organizații: 1 + SPONSORS.length + CREATORS.length,
      utilizatori: accounts.length,
      campanii: CAMPAIGNS.length,
      videoUri: submissionCount,
      snapshoturi: snapshotCount,
      rapoarte: reportCount,
      standuri: SPONSORS.length,
      minuteTrafic: sensorDocs.length,
      linkuri: trackingCount,
      pdfVanzari: salesUploads.length,
      mesaje: 3,
    },
    accounts,
    sensorKey: { stand: "Cartofiseria", standId: String(stands.get("cartofiseria")), key: sensorKeys.get("cartofiseria")! },
    liveCampaignId,
    iuliaEffect,
  };
}
