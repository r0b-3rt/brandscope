import { createHash } from "node:crypto";
import type { Platform } from "../../core/db/enums.js";
import { logger } from "../../config/logger.js";
import { type PerformanceScenario, PerformanceScenarioModel } from "./performanceScenarios.model.js";

/**
 * Scenariile predefinite. Sunt scrise în baza de date la pornire (`ensureScenarios`), iar acolo se pot
 * ajusta sau se pot adăuga altele fără cod. Ratele sunt în linia celor tipice pentru TikTok / Instagram.
 */
export const DEFAULT_SCENARIOS: Omit<PerformanceScenario, "createdAt" | "updatedAt">[] = [
  {
    key: "viral", label: "A explodat",
    description: "Clipul a intrat pe „For You”: de peste trei ori ținta, aproape tot în primele două zile, distribuit mult.",
    reachFactor: 3.4, growthHours: 16, likeRate: 0.094, commentRate: 0.009, shareRate: 0.026, saveRate: 0.015,
    sentimentPositive: 0.88, clickRate: 0.018, codeConversion: 0.14, weight: 1,
  },
  {
    key: "peste", label: "Peste așteptări",
    description: "Performanță solidă: ținta depășită cu mult, engagement bun și comentarii pozitive.",
    reachFactor: 1.7, growthHours: 28, likeRate: 0.072, commentRate: 0.006, shareRate: 0.013, saveRate: 0.009,
    sentimentPositive: 0.82, clickRate: 0.012, codeConversion: 0.12, weight: 2,
  },
  {
    key: "tinta", label: "Pe țintă",
    description: "A livrat exact ce s-a promis: vizualizări în jurul țintei, engagement obișnuit.",
    reachFactor: 1.02, growthHours: 34, likeRate: 0.056, commentRate: 0.005, shareRate: 0.009, saveRate: 0.006,
    sentimentPositive: 0.76, clickRate: 0.009, codeConversion: 0.1, weight: 3,
  },
  {
    key: "lent", label: "Pornire lentă, crește",
    description: "Început modest, apoi algoritmul l-a reluat: crește constant toată săptămâna și trece de țintă.",
    reachFactor: 1.35, growthHours: 95, likeRate: 0.061, commentRate: 0.005, shareRate: 0.011, saveRate: 0.012,
    sentimentPositive: 0.79, clickRate: 0.01, codeConversion: 0.11, weight: 1.5,
  },
  {
    key: "sub", label: "Sub așteptări",
    description: "Vizualizările s-au oprit devreme, la jumătatea țintei; interacțiuni puține.",
    reachFactor: 0.52, growthHours: 20, likeRate: 0.034, commentRate: 0.003, shareRate: 0.004, saveRate: 0.003,
    sentimentPositive: 0.64, clickRate: 0.006, codeConversion: 0.07, weight: 1.5,
  },
  {
    key: "controversat", label: "Controversat",
    description: "Multe vizualizări și multe comentarii, dar împărțite: publicul a discutat, nu neapărat pozitiv.",
    reachFactor: 1.5, growthHours: 22, likeRate: 0.031, commentRate: 0.024, shareRate: 0.012, saveRate: 0.004,
    sentimentPositive: 0.41, clickRate: 0.007, codeConversion: 0.05, weight: 0.8,
  },
];

/** Scrie scenariile predefinite dacă lipsesc (nu le suprascrie pe cele ajustate în baza de date). */
export async function ensureScenarios(): Promise<number> {
  const result = await PerformanceScenarioModel.bulkWrite(DEFAULT_SCENARIOS.map((scenario) => ({
    updateOne: { filter: { key: scenario.key }, update: { $setOnInsert: scenario }, upsert: true },
  })));
  if (result.upsertedCount) logger.info({ added: result.upsertedCount }, "Scenarii de performanță adăugate");
  return result.upsertedCount;
}

export async function getScenario(key: string | null | undefined) {
  if (!key) return null;
  return PerformanceScenarioModel.findOne({ key }).lean();
}

/** Alege un scenariu la întâmplare, după `weight`. `random` e injectabil pentru teste. */
export async function pickScenario(random: () => number = Math.random) {
  const all = (await PerformanceScenarioModel.find({ weight: { $gt: 0 } }).sort({ key: 1 }).lean());
  const list = all.length ? all : (await ensureScenarios(), await PerformanceScenarioModel.find({ weight: { $gt: 0 } }).sort({ key: 1 }).lean());
  const total = list.reduce((sum, s) => sum + s.weight, 0);
  let r = random() * total;
  for (const scenario of list) {
    r -= scenario.weight;
    if (r < 0) return scenario;
  }
  return list.at(-1) ?? null;
}

/** Variație mică și stabilă per postare (±8%), ca două postări cu același scenariu să nu fie identice. */
export function jitterFor(id: string): number {
  const n = Number.parseInt(createHash("sha256").update(id).digest("hex").slice(0, 8), 16) / 0xffffffff;
  return 0.92 + n * 0.16;
}

export interface SimulatedMetrics {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number | null;
  sentimentPositive: number | null;
  clicks: number;
  codeUses: number;
}

const WEEK_HOURS = 168;

/**
 * Cifrele cumulate ale unei postări după `hours` ore, după scenariu.
 * Vizualizările urmează o curbă de saturare: la 7 zile ajung la ținta × `reachFactor`.
 */
export function simulateMetrics(
  scenario: Pick<PerformanceScenario, "reachFactor" | "growthHours" | "likeRate" | "commentRate" | "shareRate" | "saveRate" | "sentimentPositive" | "clickRate" | "codeConversion">,
  expectedViews: number,
  platform: Platform,
  hours: number,
  jitter = 1,
): SimulatedMetrics {
  const h = Math.max(0, hours);
  const shape = (x: number) => 1 - Math.exp(-x / scenario.growthHours);
  const finalViews = expectedViews * scenario.reachFactor * jitter;
  // după 7 zile curba continuă să crească foarte puțin
  const views = Math.round(finalViews * (shape(h) / shape(WEEK_HOURS)));
  const clicks = Math.round(views * scenario.clickRate);
  return {
    views,
    likes: Math.round(views * scenario.likeRate),
    comments: Math.round(views * scenario.commentRate),
    shares: Math.round(views * scenario.shareRate),
    // TikTok Display API nu dă salvările; le lăsăm „indisponibil”, ca în modul real
    saves: platform === "TIKTOK" ? null : Math.round(views * scenario.saveRate),
    sentimentPositive: h > 0 ? Math.round(Math.min(1, scenario.sentimentPositive * (0.97 + (jitter - 0.92) * 0.375)) * 100) / 100 : null,
    clicks,
    codeUses: Math.round(clicks * scenario.codeConversion),
  };
}

/** Orele la care se iau măsurători: din oră în oră în primele 2 zile, apoi la 6 ore. */
export const SAMPLE_HOURS = Array.from({ length: 49 }, (_, hour) => hour)
  .concat(Array.from({ length: 20 }, (_, interval) => 54 + interval * 6));
