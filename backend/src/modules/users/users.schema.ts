import { z } from "zod";

export const updateInfluencerAccountSchema = z.object({
  name: z.string().trim().min(2, "Numele trebuie să aibă cel puțin 2 caractere.").max(120).optional(),
  niche: z.string().trim().max(60).nullable().optional(),
}).refine(({ name, niche }) => name !== undefined || niche !== undefined, "Trimite numele sau nișa.");
