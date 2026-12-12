import { z } from "zod";
import { paginationSchema } from "../../core/utils/pagination.js";
import { objectIdSchema } from "../campaigns/campaigns.schema.js";

export const sendMessageSchema = z.object({
  campaignId: objectIdSchema,
  recipientIds: z.array(objectIdSchema).min(1, "Alege cel puțin un influencer.").max(50),
  text: z.string().trim().min(1, "Scrie un mesaj.").max(4000),
  aiDrafted: z.boolean().default(false),
  requestId: z.uuid().optional(),
});

export const listMessagesSchema = paginationSchema.extend({ campaignId: objectIdSchema.optional() });

export type SendMessage = z.infer<typeof sendMessageSchema>;
export type ListMessages = z.infer<typeof listMessagesSchema>;
