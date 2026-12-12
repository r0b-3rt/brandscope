import { z } from "zod";

export const emailSchema = z.email("Emailul nu e valid.").trim().toLowerCase().max(254);

export const createFestivalSchema = z.object({
  name: z.string().trim().min(2, "Numele festivalului e prea scurt.").max(120),
  /** Adminul festivalului: primește linkul de activare și își adaugă apoi colegii. */
  adminEmail: emailSchema,
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
}).strict().refine((v) => !v.startsAt || !v.endsAt || v.startsAt <= v.endsAt, {
  message: "Festivalul nu se poate termina înainte să înceapă.", path: ["endsAt"],
});
