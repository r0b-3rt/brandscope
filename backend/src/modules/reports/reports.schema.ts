import { z } from "zod";
import { objectIdSchema } from "../campaigns/campaigns.schema.js";

export const createReportSchema = z.object({
  submissionId: objectIdSchema.optional(),
  requestId: z.uuid().optional(),
  /** NOW = cifrele de până acum; 24H / 7D = simularea postării la 24 de ore / 7 zile (doar în modul demo). */
  horizon: z.enum(["NOW", "24H", "7D"]).default("NOW"),
});

export type CreateReport = z.infer<typeof createReportSchema>;

export const historyQuerySchema = z.object({ campaignId: objectIdSchema.optional() });

export const printQuerySchema = z.object({ token: z.string().min(20).max(1000) });
