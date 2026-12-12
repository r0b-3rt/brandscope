import { z } from "zod";
import { PLATFORMS } from "../../core/db/enums.js";
import { paginationSchema } from "../../core/utils/pagination.js";

export const searchInfluencersSchema = paginationSchema.extend({
  q: z.string().trim().max(80).optional(),
  niche: z.string().trim().toLowerCase().max(60).optional(),
  platform: z.enum(PLATFORMS).optional(),
  minRating: z.coerce.number().min(0).max(10).optional(),
  minFollowers: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
}).strict();

export type SearchInfluencersQuery = z.infer<typeof searchInfluencersSchema>;

/** Ce întoarce Gemini pentru recomandări: câte o explicație pentru fiecare candidat ales de cod. */
export const recommendationTextSchema = z.object({
  items: z.array(z.object({ creatorId: z.string().min(1).max(40), why: z.string().trim().min(1).max(400) })).max(10),
});
