import { z } from "zod";
import { PLATFORMS } from "../../core/db/enums.js";
import { paginationSchema } from "../../core/utils/pagination.js";
import { REQUIREMENT_TYPES } from "./campaigns.model.js";

export const objectIdSchema = z.string().regex(/^[0-9a-f]{24}$/i, "Identificatorul nu este valid.").toLowerCase();
const text = (max: number) => z.string().trim().min(1, "Completează acest câmp.").max(max);
const money = z.number().int("Suma trebuie să fie un număr întreg, în bani.");
const cpm = money.min(1, "CPM trebuie să fie mai mare decât zero.");

export const campaignParamsSchema = z.object({ id: objectIdSchema });
export const cpmSchema = z.object({ cpm });
export const campaignOptionsSchema = paginationSchema.extend({
  type: z.enum(["CREATOR", "FESTIVAL"]).default("CREATOR"),
});

const deliverableSchema = z.object({
  creatorId: objectIdSchema,
  slots: z.array(z.object({
    platform: z.enum(PLATFORMS),
    count: z.number().int().min(1),
  })).min(1, "Adaugă cel puțin un loc de video.").refine(
    (slots) => new Set(slots.map((slot) => slot.platform)).size === slots.length,
    "Grupează locurile pentru aceeași platformă într-un singur element.",
  ),
  deadline: z.iso.datetime({ offset: true, error: "Trimite termenul în format ISO 8601, cu fus orar." })
    .transform((value) => new Date(value)),
  fee: money.min(0),
  expectedViews: z.number().int().min(1),
});

export const createCampaignSchema = z.object({
  title: text(140),
  product: text(200),
  discountCode: z.string().trim().toUpperCase().pipe(text(40)).nullish(),
  targetUrl: text(2000).pipe(z.url({ protocol: /^https?$/, error: "Adresa trebuie să folosească HTTP sau HTTPS." })).nullish(),
  festivalId: objectIdSchema.nullish(),
  budget: money.min(0),
  cpm,
  requirements: z.array(z.object({
    id: text(40).optional(),
    text: text(500),
    type: z.enum(REQUIREMENT_TYPES).default("OTHER"),
  })).default([]),
  deliverables: z.array(deliverableSchema).min(1, "Alege cel puțin un influencer."),
}).superRefine(({ budget, deliverables, requirements }, ctx) => {
  const creatorIds = deliverables.map(({ creatorId }) => creatorId);
  if (new Set(creatorIds).size !== creatorIds.length) {
    ctx.addIssue({ code: "custom", path: ["deliverables"], message: "Un influencer poate fi ales o singură dată." });
  }
  const requirementIds = requirements.flatMap(({ id }) => id === undefined ? [] : [id]);
  if (new Set(requirementIds).size !== requirementIds.length) {
    ctx.addIssue({ code: "custom", path: ["requirements"], message: "Identificatorii cerințelor trebuie să fie unici." });
  }
  let remaining = budget;
  for (const deliverable of deliverables) remaining -= deliverable.fee;
  if (remaining < 0) {
    ctx.addIssue({ code: "custom", path: ["budget"], message: "Bugetul trebuie să acopere onorariile influencerilor." });
  }
});
