import { z } from "zod";
import { objectIdSchema } from "../campaigns/campaigns.schema.js";

const MAX_RANGE_MS = 8 * 24 * 3_600_000;

export const trafficQuerySchema = z
  .object({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    bucket: z.coerce.number().int().refine((v) => [1, 5, 15, 60].includes(v), "Intervalul poate fi 1, 5, 15 sau 60 de minute.").default(5),
    standId: objectIdSchema.optional(),
  })
  .transform(({ from, to, bucket, standId }) => {
    const end = to ?? new Date();
    const start = from ?? new Date(end.getTime() - 3 * 3_600_000);
    return { from: start, to: end, bucketMinutes: bucket, standId };
  })
  .refine(({ from, to }) => from < to, "`from` trebuie să fie înainte de `to`.")
  .refine(({ from, to }) => to.getTime() - from.getTime() <= MAX_RANGE_MS, "Intervalul poate avea cel mult 8 zile.");

export const standParamsSchema = z.object({ standId: objectIdSchema });
export const idParamsSchema = z.object({ id: objectIdSchema });

export const updateFestivalAccountSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    startsAt: z.coerce.date().nullable().optional(),
    endsAt: z.coerce.date().nullable().optional(),
    /** Costurile festivalului, în bani. */
    costs: z.number().int().min(0).max(1_000_000_000_00).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Trimite cel puțin un câmp.");

export const updateMemberSchema = z.object({ canViewStats: z.boolean() }).strict();

export const addMemberSchema = z.object({
  email: z.email("Emailul nu e valid.").trim().toLowerCase().max(254),
  canViewStats: z.boolean().default(true),
}).strict();

const position = z.number().min(0, "Poziția e între 0 și 1.").max(1, "Poziția e între 0 și 1.");
/** Taxa standului, în bani. */
const fee = z.number().int().min(0).max(1_000_000_000_00);

export const createStandSchema = z.object({
  brandId: objectIdSchema,
  name: z.string().trim().min(2).max(120),
  x: position,
  y: position,
  fee: fee.optional(),
}).strict();

export const updateStandSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  x: position.optional(),
  y: position.optional(),
  fee: fee.optional(),
  /** Din numărătoare manuală: estimare = semnale × calibration. */
  calibration: z.number().min(0.01).max(100).optional(),
}).strict().refine((v) => Object.keys(v).length > 0, "Trimite cel puțin un câmp.");

export const brandSearchSchema = z.object({ q: z.string().trim().max(80).optional() });
