import type { VideoBrief } from "../../modules/ai/ai.types.js";
import type { Platform } from "../../core/db/enums.js";

/** Toate conturile de demo au emailuri pe acest domeniu; seed-ul le șterge și le recreează. */
export const DEMO_DOMAIN = "demo.brandscope.ro";
export const DEMO_PASSWORD = "demo1234";
/** Codul de acces al festivalului de demo (în realitate se generează aleator cu create-festival). */
export const DEMO_FESTIVAL_CODE = "BEACH-DEMO-2026";

export const DEMO_VIDEO_BRIEF: VideoBrief = [
  { id: "r1", text: "Spune numele Cartofiseria", type: "SPOKEN" },
  { id: "r2", text: "Arată standul Cartofiseria de la festival", type: "VISUAL" },
  { id: "r3", text: "Spune sau arată codul FINAL15", type: "DISCOUNT_CODE" },
];

export const demoEmail = (local: string) => `${local}@${DEMO_DOMAIN}`;

export interface SponsorSeed {
  key: string;
  name: string;
  niche: string;
  stand: { x: number; y: number; fee: number; popularity: number };
}

/** Sumele sunt în bani (1 leu = 100). */
export const SPONSORS: SponsorSeed[] = [
  { key: "cartofiseria", name: "Cartofiseria", niche: "food", stand: { x: 0.22, y: 0.35, fee: 600_000, popularity: 1 } },
  { key: "racoare", name: "Limonada Răcoare", niche: "beverage", stand: { x: 0.4, y: 0.25, fee: 500_000, popularity: 1.2 } },
  { key: "voltaj", name: "Voltaj Energy", niche: "beverage", stand: { x: 0.62, y: 0.3, fee: 800_000, popularity: 1.4 } },
  { key: "nisipval", name: "Nisip & Val", niche: "fashion", stand: { x: 0.78, y: 0.45, fee: 350_000, popularity: 0.6 } },
  { key: "ritm", name: "Ritm Audio", niche: "tech", stand: { x: 0.7, y: 0.68, fee: 450_000, popularity: 0.8 } },
  { key: "brizo", name: "Brizo Gelato", niche: "food", stand: { x: 0.45, y: 0.6, fee: 400_000, popularity: 1.1 } },
  { key: "solar", name: "Solar SPF", niche: "beauty", stand: { x: 0.28, y: 0.7, fee: 300_000, popularity: 0.5 } },
  { key: "pixel", name: "Pixel Mobile", niche: "tech", stand: { x: 0.15, y: 0.55, fee: 700_000, popularity: 0.9 } },
];

export interface CreatorSeed {
  key: string;
  name: string;
  niche: string;
  accounts: { platform: Platform; handle: string; followers: number }[];
}

export const CREATORS: CreatorSeed[] = [
  { key: "iulia", name: "Iulia SCS", niche: "food", accounts: [{ platform: "TIKTOK", handle: "@iulia.scs", followers: 185_000 }] },
  {
    key: "andrei",
    name: "Andrei Drumeș",
    niche: "travel",
    accounts: [
      { platform: "TIKTOK", handle: "@andrei.drumes", followers: 92_000 },
      { platform: "INSTAGRAM", handle: "@andreidrumes", followers: 48_000 },
    ],
  },
  { key: "maria", name: "Maria Soare", niche: "lifestyle", accounts: [{ platform: "INSTAGRAM", handle: "@maria.soare", followers: 64_000 }] },
  { key: "tudor", name: "Tudor Bass", niche: "music", accounts: [{ platform: "TIKTOK", handle: "@tudorbass", followers: 140_000 }] },
  // Fără campanii: apar în căutare și în recomandări.
  {
    key: "ioana",
    name: "Ioana Gustări",
    niche: "food",
    accounts: [
      { platform: "TIKTOK", handle: "@ioana.gustari", followers: 48_000 },
      { platform: "INSTAGRAM", handle: "@ioanagustari", followers: 31_000 },
    ],
  },
  {
    key: "bianca",
    name: "Bianca Glow",
    niche: "beauty",
    accounts: [
      { platform: "TIKTOK", handle: "@bianca.glow", followers: 210_000 },
      { platform: "INSTAGRAM", handle: "@biancaglow", followers: 96_000 },
    ],
  },
  { key: "radu", name: "Radu Fit", niche: "sport", accounts: [{ platform: "INSTAGRAM", handle: "@radu.fit", followers: 75_000 }] },
  {
    key: "vlad",
    name: "Vlad Gadget",
    niche: "tech",
    accounts: [
      { platform: "YOUTUBE", handle: "@vladgadget", followers: 58_000 },
      { platform: "TIKTOK", handle: "@vlad.gadget", followers: 39_000 },
    ],
  },
];

export const FESTIVAL = {
  name: "Beach, Please!",
  /** Costurile festivalului, în bani. */
  costs: 1_800_000,
};

/** Profilul orar al traficului la un stand (persoane/oră, înainte de popularitate). Ore locale 12–23. */
export const HOURLY_PROFILE: Record<number, number> = {
  12: 8, 13: 10, 14: 12, 15: 14, 16: 16, 17: 18, 18: 20, 19: 22, 20: 26, 21: 30, 22: 28, 23: 22,
};

/** Scenariul Iulia SCS × Cartofiseria: trafic la stand în ziua postării (19:00). */
export const IULIA_SCENARIO_HOURLY: Record<number, number> = {
  12: 9, 13: 11, 14: 12, 15: 14, 16: 16, 17: 18, 18: 20, 19: 20, 20: 35, 21: 48, 22: 60, 23: 41,
};
