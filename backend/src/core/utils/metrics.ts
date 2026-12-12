/**
 * Formulele raportului. Totul se calculează în cod, nu de AI.
 * Bani în subunitate (bani). Rezultatele sunt numere simple, ușor de pus în raport și în PDF.
 */

export const SCORE_WEIGHTS = {
  brief: 0.25,
  views: 0.25,
  engagement: 0.2,
  cost: 0.2,
  sentiment: 0.1,
} as const;

export type ScoreComponent = keyof typeof SCORE_WEIGHTS;

/** Rata de engagement la care componenta ajunge la maxim (8%). */
export const ENGAGEMENT_TARGET = 0.08;
/** Raportul views reale / views din reclame la care componenta cost ajunge la maxim (2x). */
export const COST_RATIO_TARGET = 2;

export const COMPONENT_LABELS: Record<ScoreComponent, string> = {
  brief: "brief respectat",
  views: "vizualizări față de așteptări",
  engagement: "engagement",
  cost: "cost față de reclame",
  sentiment: "sentiment",
};

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const round = (v: number, decimals: number) => Math.round(v * 10 ** decimals) / 10 ** decimals;

/** Views pe care le-ar fi adus aceiași bani în reclame plătite: buget / CPM × 1000. */
export function adViewsEquivalent(budget: number | null | undefined, cpm: number | null | undefined): number | null {
  if (!isNum(budget) || !isNum(cpm) || budget <= 0 || cpm <= 0) return null;
  return (budget / cpm) * 1000;
}

/** views reale / views din reclame (ex: 2.1 → „2,1x”). */
export function adsComparisonRatio(
  views: number | null | undefined,
  budget: number | null | undefined,
  cpm: number | null | undefined,
): number | null {
  const adViews = adViewsEquivalent(budget, cpm);
  if (!isNum(views) || adViews === null) return null;
  return views / adViews;
}

export interface Interactions {
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  saves?: number | null;
}

/**
 * (like + comentarii + share + salvări) / views. Componentele lipsă (ex: salvări de pe TikTok)
 * nu se adună și nici nu se inventează. Fără nicio interacțiune cunoscută: null.
 */
export function engagementRate(views: number | null | undefined, i: Interactions): number | null {
  if (!isNum(views) || views <= 0) return null;
  const known = [i.likes, i.comments, i.shares, i.saves].filter(isNum);
  if (known.length === 0) return null;
  return known.reduce((a, b) => a + b, 0) / views;
}

export interface ScoreInputs extends Interactions {
  requirementsPassed?: number | null;
  requirementsTotal?: number | null;
  views?: number | null;
  expectedViews?: number | null;
  /** Ce a plătit sponsorul pentru acest influencer (fee), în bani. */
  cost?: number | null;
  /** CPM-ul reclamelor, în bani. */
  cpm?: number | null;
  /** Procentul de comentarii pozitive, 0–1. Doar din date MANUAL/MOCK marcate. */
  sentimentPositive?: number | null;
}

export interface ComponentResult {
  /** Valoarea componentei, 0–1; null = lipsește. */
  value: number | null;
  weight: number;
  /** Greutatea după redistribuirea celor lipsă (0 dacă lipsește). */
  effectiveWeight: number;
}

export interface ScoreResult {
  /** Nota 0–10 cu o zecimală; null dacă lipsesc toate componentele. */
  score: number | null;
  components: Record<ScoreComponent, ComponentResult>;
  /** Componentele lipsă, de spus în raport. */
  missing: ScoreComponent[];
}

export function componentValues(input: ScoreInputs): Record<ScoreComponent, number | null> {
  const brief =
    isNum(input.requirementsPassed) && isNum(input.requirementsTotal) && input.requirementsTotal > 0
      ? clamp01(input.requirementsPassed / input.requirementsTotal)
      : null;
  const views =
    isNum(input.views) && isNum(input.expectedViews) && input.expectedViews > 0
      ? clamp01(input.views / input.expectedViews)
      : null;
  const rate = engagementRate(input.views, input);
  const engagement = rate === null ? null : clamp01(rate / ENGAGEMENT_TARGET);
  const ratio = adsComparisonRatio(input.views, input.cost, input.cpm);
  const cost = ratio === null ? null : clamp01(ratio / COST_RATIO_TARGET);
  const sentiment = isNum(input.sentimentPositive) ? clamp01(input.sentimentPositive) : null;
  return { brief, views, engagement, cost, sentiment };
}

/**
 * Nota 0–10: 25% brief, 25% views, 20% engagement, 20% cost, 10% sentiment.
 * O componentă lipsă își împarte greutatea proporțional între celelalte.
 */
export function computeScore(input: ScoreInputs): ScoreResult {
  const values = componentValues(input);
  const keys = Object.keys(SCORE_WEIGHTS) as ScoreComponent[];
  const present = keys.filter((k) => values[k] !== null);
  const presentWeight = present.reduce((sum, k) => sum + SCORE_WEIGHTS[k], 0);

  const components = Object.fromEntries(
    keys.map((k) => [
      k,
      {
        value: values[k] === null ? null : round(values[k], 4),
        weight: SCORE_WEIGHTS[k],
        effectiveWeight: values[k] === null || presentWeight === 0 ? 0 : round(SCORE_WEIGHTS[k] / presentWeight, 4),
      },
    ]),
  ) as Record<ScoreComponent, ComponentResult>;

  const score =
    present.length === 0
      ? null
      : round((present.reduce((sum, k) => sum + values[k]! * SCORE_WEIGHTS[k], 0) / presentWeight) * 10, 1);

  return { score, components, missing: keys.filter((k) => values[k] === null) };
}

/** Media notelor; fără note: null („fără notă”). */
export function averageScore(scores: (number | null | undefined)[]): number | null {
  const known = scores.filter(isNum);
  if (known.length === 0) return null;
  return round(known.reduce((a, b) => a + b, 0) / known.length, 1);
}

/** Progres spre obiectiv: views / expectedViews (poate depăși 1). */
export function viewsProgress(views: number, expectedViews: number): number | null {
  if (!isNum(views) || !isNum(expectedViews) || expectedViews <= 0) return null;
  return round(views / expectedViews, 4);
}

/** Profitul festivalului: taxele standurilor − costuri (bani). */
export function festivalProfit(standFees: number[], costs: number): number {
  return standFees.reduce((a, b) => a + b, 0) - costs;
}

export const TRAFFIC_EFFECT_DISCLAIMER = "Clipul poate să fi contribuit, alături de alți factori.";

export interface MinuteCount {
  minute: Date;
  count: number;
}

export interface TrafficEffect {
  /** Estimare de trafic pe oră în cele 60 de minute dinainte de postare. */
  beforePerHour: number;
  /** Media pe oră în cele 3 ore de după postare. */
  afterPerHour: number;
  /** (după − înainte) / înainte; null dacă înainte = 0. */
  change: number | null;
  /** Minute cu date în fiecare fereastră, ca să știm cât de completă e estimarea. */
  coverage: { beforeMinutes: number; afterMinutes: number };
  disclaimer: string;
}

/**
 * Efectul unui clip: media pe oră cu 60 de minute înainte de postare față de cele 3 ore de după.
 * `calibration` transformă semnalele numărate în estimare de persoane.
 */
export function trafficEffect(counts: MinuteCount[], postedAt: Date, calibration = 1): TrafficEffect {
  const t = postedAt.getTime();
  const beforeStart = t - 60 * 60_000;
  const afterEnd = t + 180 * 60_000;
  let before = 0;
  let after = 0;
  let beforeMinutes = 0;
  let afterMinutes = 0;
  for (const c of counts) {
    const m = c.minute.getTime();
    if (m >= beforeStart && m < t) {
      before += c.count;
      beforeMinutes++;
    } else if (m >= t && m < afterEnd) {
      after += c.count;
      afterMinutes++;
    }
  }
  const beforePerHour = round(before * calibration, 1);
  const afterPerHour = round((after * calibration) / 3, 1);
  return {
    beforePerHour,
    afterPerHour,
    change: beforePerHour > 0 ? round((afterPerHour - beforePerHour) / beforePerHour, 4) : null,
    coverage: { beforeMinutes, afterMinutes },
    disclaimer: TRAFFIC_EFFECT_DISCLAIMER,
  };
}

/** „2,1x” (format românesc, o zecimală). */
export function formatMultiplier(ratio: number): string {
  return `${ratio.toLocaleString("ro-RO", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}x`;
}

/** Bani (subunitate) → „1.234,50 lei”. */
export function formatLei(bani: number): string {
  return `${(bani / 100).toLocaleString("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} lei`;
}
