import { z } from "zod";
import { PLATFORMS } from "../../core/db/enums.js";
import { paginationSchema } from "../../core/utils/pagination.js";
import { LIMITS } from "./campaignForm.js";
import { DELIVERABLE_STATUSES, REQUIREMENT_TYPES } from "./campaigns.model.js";

/** Cheile de aici sunt exact id-urile câmpurilor din `campaignForm.ts`. */

export const objectIdSchema = z.string().regex(/^[0-9a-f]{24}$/i, "Identificatorul nu este valid.").toLowerCase();
const text = (max: number) => z.string().trim().min(1, "Completează acest câmp.").max(max);
const optionalText = (max: number) => z.string().trim().max(max).transform((v) => v || null).nullish();
const money = z.number().int("Suma trebuie să fie un număr întreg, în bani.");
const cpm = money.min(1, "CPM trebuie să fie mai mare decât zero.");
const isoDate = z.iso.datetime({ offset: true, error: "Trimite data în format ISO 8601, cu fus orar." })
  .transform((value) => new Date(value));
const reason = z.object({ reason: z.string().trim().max(LIMITS.reason).optional() });

export const campaignParamsSchema = z.object({ id: objectIdSchema });
export const invitationParamsSchema = z.object({ id: objectIdSchema, creatorId: objectIdSchema });
export const cpmSchema = z.object({ cpm });
export const campaignOptionsSchema = paginationSchema.extend({
  type: z.enum(["CREATOR", "FESTIVAL"]).default("CREATOR"),
});
export const campaignListSchema = paginationSchema.extend({
  /** Filtru după starea campaniei. */
  status: z.enum(["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"]).optional(),
  /** Doar pentru influencer: filtru după răspunsul la invitație. */
  invitation: z.enum(DELIVERABLE_STATUSES).optional(),
});

export const respondInvitationSchema = reason;
export const cancelCampaignSchema = reason;

/** Un influencer invitat (formularul `deliverables[]`, folosit și la invitarea ulterioară). */
export const deliverableInputSchema = z.object({
  creatorId: objectIdSchema,
  slots: z.array(z.object({
    platform: z.enum(PLATFORMS),
    count: z.number().int().min(1),
  })).min(1, "Adaugă cel puțin un loc de video.").refine(
    (slots) => new Set(slots.map((slot) => slot.platform)).size === slots.length,
    "Grupează locurile pentru aceeași platformă într-un singur element.",
  ),
  deadline: isoDate,
  fee: money.min(0),
  expectedViews: z.number().int().min(1),
}).strict();

const requirementInputSchema = z.object({
  id: text(40).optional(),
  text: text(LIMITS.requirementText),
  type: z.enum(REQUIREMENT_TYPES).default("OTHER"),
}).strict();

const campaignFieldsSchema = z.object({
  title: text(LIMITS.title),
  product: text(LIMITS.product),
  description: optionalText(LIMITS.description),
  festivalId: objectIdSchema.nullish(),
  startsAt: isoDate.nullish(),
  endsAt: isoDate.nullish(),
  discountCode: z.string().trim().toUpperCase().max(LIMITS.discountCode).transform((v) => v || null).nullish(),
  targetUrl: z.string().trim().max(LIMITS.targetUrl).transform((v) => v || null)
    .pipe(z.url({ protocol: /^https?$/, error: "Adresa trebuie să folosească HTTP sau HTTPS." }).nullable()).nullish(),
  budget: money.min(0),
  cpm,
  requirements: z.array(requirementInputSchema).default([]),
  deliverables: z.array(deliverableInputSchema).min(1, "Alege cel puțin un influencer."),
});

type CampaignFieldsInput = Partial<z.infer<typeof campaignFieldsSchema>>;

function checkCampaign(value: CampaignFieldsInput, ctx: z.RefinementCtx) {
  const { budget, deliverables, requirements, startsAt, endsAt } = value;
  if (startsAt && endsAt && endsAt < startsAt) {
    ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Campania trebuie să se termine după ce începe." });
  }
  if (deliverables) {
    const creatorIds = deliverables.map(({ creatorId }) => creatorId);
    if (new Set(creatorIds).size !== creatorIds.length) {
      ctx.addIssue({ code: "custom", path: ["deliverables"], message: "Un influencer poate fi ales o singură dată." });
    }
    if (budget !== undefined && deliverables.reduce((sum, d) => sum + d.fee, 0) > budget) {
      ctx.addIssue({ code: "custom", path: ["budget"], message: "Bugetul trebuie să acopere onorariile influencerilor." });
    }
  }
  if (requirements) {
    const ids = requirements.flatMap(({ id }) => id === undefined ? [] : [id]);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: "custom", path: ["requirements"], message: "Identificatorii cerințelor trebuie să fie unici." });
    }
  }
}

/**
 * Creare. `publish: true` (implicit) publică imediat și trimite invitațiile;
 * `publish: false` o salvează ca ciornă (DRAFT), editabilă și invizibilă pentru influenceri.
 */
export const createCampaignSchema = campaignFieldsSchema
  .extend({ publish: z.boolean().default(true) })
  .strict()
  .superRefine(checkCampaign);

/**
 * Editare (PATCH): doar câmpurile trimise se schimbă. Ce câmpuri sunt permise depinde de starea campaniei
 * (vezi `editableFields`); verificarea se face în serviciu.
 */
export const updateCampaignSchema = campaignFieldsSchema
  // Fără valoarea implicită `[]`: un PATCH fără `requirements` nu trebuie să șteargă cerințele.
  .extend({ requirements: z.array(requirementInputSchema) })
  .partial().strict()
  .refine((value) => Object.keys(value).length > 0, "Trimite cel puțin un câmp de schimbat.")
  .superRefine(checkCampaign);

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;
export type UpdateCampaignInput = z.infer<typeof updateCampaignSchema>;
export type DeliverableInput = z.infer<typeof deliverableInputSchema>;
export type CampaignList = z.infer<typeof campaignListSchema>;
