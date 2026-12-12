import { PLATFORMS } from "../../core/db/enums.js";
import { CAMPAIGN_STATUSES, type CampaignStatus, REQUIREMENT_TYPES } from "./campaigns.model.js";

/**
 * Definiția unică a formularului de campanie. Aceleași id-uri de câmp sunt folosite peste tot:
 * - în formularul sponsorului (creare / editare), ca nume de input;
 * - în corpul cererilor POST/PATCH (cheile JSON);
 * - în răspunsurile GET (sponsorul și influencerul primesc aceleași chei);
 * - în erorile de validare (`details[].path`, ex. `deliverables.0.fee` → câmpul `deliverables[].fee`).
 *
 * `visibleTo`: cine vede valoarea. Influencerul primește cheia și pentru câmpurile ascunse, cu valoarea `null`.
 * `editableIn`: în ce stare a campaniei poate sponsorul schimba câmpul (PATCH).
 */
export const CAMPAIGN_FORM_VERSION = 1;

export const LIMITS = {
  title: 140,
  product: 200,
  description: 4000,
  discountCode: 40,
  targetUrl: 2000,
  requirementText: 500,
  reason: 500,
} as const;

type Role = "BRAND" | "CREATOR";
const BOTH: Role[] = ["BRAND", "CREATOR"];
const BRAND_ONLY: Role[] = ["BRAND"];
const DRAFT_ONLY: CampaignStatus[] = ["DRAFT"];
const DRAFT_AND_ACTIVE: CampaignStatus[] = ["DRAFT", "ACTIVE"];

export interface FormField {
  id: string;
  label: string;
  type: "text" | "textarea" | "url" | "datetime" | "money" | "integer" | "select" | "list";
  required: boolean;
  help?: string;
  placeholder?: string;
  min?: number;
  max?: number;
  maxLength?: number;
  /** Pentru `money`: valoarea e în bani (1 leu = 100). */
  unit?: "bani";
  options?: { value: string; label: string }[];
  /** Opțiunile vin dintr-o rută (ex. lista de influenceri). */
  optionsFrom?: string;
  /** Pentru `list`: câmpurile fiecărui element. */
  itemFields?: FormField[];
  minItems?: number;
  visibleTo: Role[];
  editableIn: CampaignStatus[];
}

export interface FormSection {
  id: string;
  label: string;
  fields: FormField[];
}

const PLATFORM_LABELS: Record<(typeof PLATFORMS)[number], string> = {
  TIKTOK: "TikTok",
  INSTAGRAM: "Instagram",
  YOUTUBE: "YouTube",
};

const REQUIREMENT_LABELS: Record<(typeof REQUIREMENT_TYPES)[number], string> = {
  SPOKEN: "De spus în clip",
  VISUAL: "De arătat în clip",
  ON_SCREEN_TEXT: "Text pe ecran",
  DISCOUNT_CODE: "Cod de reducere",
  HASHTAG: "Hashtag",
  OTHER: "Altceva",
};

/** Câmpurile unui livrabil (un influencer invitat). Folosite și la invitarea ulterioară. */
export const DELIVERABLE_FIELDS: FormField[] = [
  {
    id: "creatorId", label: "Influencer", type: "select", required: true,
    optionsFrom: "/api/sponsor/campaigns/options?type=CREATOR", visibleTo: BOTH, editableIn: DRAFT_ONLY,
  },
  {
    id: "slots", label: "Clipuri cerute", type: "list", required: true, minItems: 1,
    help: "Câte clipuri pe fiecare platformă. O platformă apare o singură dată.",
    visibleTo: BOTH, editableIn: DRAFT_ONLY,
    itemFields: [
      {
        id: "platform", label: "Platformă", type: "select", required: true,
        options: PLATFORMS.map((value) => ({ value, label: PLATFORM_LABELS[value] })),
        visibleTo: BOTH, editableIn: DRAFT_ONLY,
      },
      { id: "count", label: "Număr de clipuri", type: "integer", required: true, min: 1, visibleTo: BOTH, editableIn: DRAFT_ONLY },
    ],
  },
  {
    id: "deadline", label: "Termen pentru clipuri", type: "datetime", required: true,
    help: "Data și ora până la care influencerul postează clipurile.", visibleTo: BOTH, editableIn: DRAFT_ONLY,
  },
  {
    id: "fee", label: "Onorariu", type: "money", unit: "bani", required: true, min: 0,
    help: "Suma plătită influencerului, în bani (1 leu = 100).", visibleTo: BOTH, editableIn: DRAFT_ONLY,
  },
  {
    id: "expectedViews", label: "Vizualizări așteptate", type: "integer", required: true, min: 1,
    help: "Ținta de vizualizări; intră în nota din raport.", visibleTo: BOTH, editableIn: DRAFT_ONLY,
  },
];

export const CAMPAIGN_FORM: { version: number; statuses: readonly CampaignStatus[]; sections: FormSection[] } = {
  version: CAMPAIGN_FORM_VERSION,
  statuses: CAMPAIGN_STATUSES,
  sections: [
    {
      id: "details",
      label: "Despre campanie",
      fields: [
        { id: "title", label: "Titlul campaniei", type: "text", required: true, maxLength: LIMITS.title, visibleTo: BOTH, editableIn: DRAFT_ONLY },
        { id: "product", label: "Produsul promovat", type: "text", required: true, maxLength: LIMITS.product, visibleTo: BOTH, editableIn: DRAFT_ONLY },
        {
          id: "description", label: "Descriere pentru influencer", type: "textarea", required: false,
          maxLength: LIMITS.description, help: "Tonul, ideile, ce să evite.", visibleTo: BOTH, editableIn: DRAFT_ONLY,
        },
        {
          id: "festivalId", label: "Festival", type: "select", required: false,
          optionsFrom: "/api/sponsor/campaigns/options?type=FESTIVAL", visibleTo: BOTH, editableIn: DRAFT_ONLY,
        },
      ],
    },
    {
      id: "period",
      label: "Perioada",
      fields: [
        {
          id: "startsAt", label: "Începe", type: "datetime", required: false,
          help: "Gol = de la publicare.", visibleTo: BOTH, editableIn: DRAFT_ONLY,
        },
        {
          id: "endsAt", label: "Se termină", type: "datetime", required: false,
          help: "Gol = la ultimul termen al influencerilor. Cât e activă, se poate doar prelungi.",
          visibleTo: BOTH, editableIn: DRAFT_AND_ACTIVE,
        },
      ],
    },
    {
      id: "promotion",
      label: "Promovare",
      fields: [
        {
          id: "discountCode", label: "Cod de reducere", type: "text", required: false, maxLength: LIMITS.discountCode,
          help: "Se salvează cu majuscule.", visibleTo: BOTH, editableIn: DRAFT_ONLY,
        },
        {
          id: "targetUrl", label: "Link spre ofertă", type: "url", required: false, maxLength: LIMITS.targetUrl,
          help: "Unde duce linkul scurt al influencerului (http sau https).", visibleTo: BOTH, editableIn: DRAFT_ONLY,
        },
      ],
    },
    {
      id: "money",
      label: "Buget",
      fields: [
        {
          id: "budget", label: "Buget total", type: "money", unit: "bani", required: true, min: 0,
          help: "Trebuie să acopere onorariile influencerilor invitați. Cât e activă, se poate doar mări.",
          visibleTo: BRAND_ONLY, editableIn: DRAFT_AND_ACTIVE,
        },
        {
          id: "cpm", label: "Cost la 1.000 de afișări în reclame (CPM)", type: "money", unit: "bani", required: true, min: 1,
          help: "Pentru comparația cu reclamele plătite din raport.", visibleTo: BRAND_ONLY, editableIn: DRAFT_AND_ACTIVE,
        },
      ],
    },
    {
      id: "brief",
      label: "Ce trebuie să apară în clip",
      fields: [
        {
          id: "requirements", label: "Cerințe", type: "list", required: false, minItems: 0,
          help: "AI-ul verifică fiecare cerință în clip.", visibleTo: BOTH, editableIn: DRAFT_ONLY,
          itemFields: [
            { id: "text", label: "Cerința", type: "text", required: true, maxLength: LIMITS.requirementText, visibleTo: BOTH, editableIn: DRAFT_ONLY },
            {
              id: "type", label: "Tip", type: "select", required: true,
              options: REQUIREMENT_TYPES.map((value) => ({ value, label: REQUIREMENT_LABELS[value] })),
              visibleTo: BOTH, editableIn: DRAFT_ONLY,
            },
          ],
        },
      ],
    },
    {
      id: "influencers",
      label: "Influenceri invitați",
      fields: [
        {
          id: "deliverables", label: "Influenceri", type: "list", required: true, minItems: 1,
          help: "Fiecare influencer primește invitația la publicare și o acceptă sau o refuză.",
          visibleTo: BOTH, editableIn: DRAFT_ONLY, itemFields: DELIVERABLE_FIELDS,
        },
      ],
    },
  ],
};

/** Câmpurile de nivel campanie (id-urile din secțiuni). */
const TOP_FIELDS = CAMPAIGN_FORM.sections.flatMap((section) => section.fields);

/** Câmpurile pe care sponsorul le poate schimba cu PATCH în starea dată. */
export function editableFields(status: CampaignStatus): string[] {
  return TOP_FIELDS.filter((field) => field.editableIn.includes(status)).map((field) => field.id);
}

/** Câmpurile ascunse influencerului (primește cheia cu valoarea `null`). */
export const BRAND_ONLY_FIELDS = TOP_FIELDS.filter((field) => !field.visibleTo.includes("CREATOR")).map((field) => field.id);
