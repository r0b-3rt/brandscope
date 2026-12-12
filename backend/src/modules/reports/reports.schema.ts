import { z } from "zod";
import { objectIdSchema } from "../campaigns/campaigns.schema.js";

export const createReportSchema = z.object({
  submissionId: objectIdSchema.optional(),
  requestId: z.uuid().optional(),
});

export type CreateReport = z.infer<typeof createReportSchema>;

export const historyQuerySchema = z.object({ campaignId: objectIdSchema.optional() });

export const printQuerySchema = z.object({ token: z.string().min(20).max(1000) });
