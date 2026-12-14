import { z } from "zod";
import { PLATFORMS } from "../../core/db/enums.js";
import { campaignParamsSchema } from "../campaigns/campaigns.schema.js";

export const uploadVideoSchema = z.object({
  platform: z.enum(PLATFORMS, "Alege o platformă din campanie."),
  slotNumber: z.preprocess(
    (value) => typeof value === "string" && /^[1-9][0-9]*$/.test(value) ? Number(value) : value,
    z.number().int().min(1).default(1),
  ),
});

export const videoFrameParamsSchema = campaignParamsSchema.extend({
  requirementId: z.string().min(1).max(40),
});

export type UploadVideo = z.infer<typeof uploadVideoSchema>;

export const approveSubmissionSchema = z.object({
  message: z.string().trim().max(4000).default(""),
});

export const requestChangesSchema = z.object({
  message: z.string().trim().min(1, "Spune ce trebuie modificat.").max(4000),
});

export const postSubmissionSchema = z.object({
  url: z.string().trim().max(2000).pipe(z.url({ protocol: /^https$/, error: "Trimite un link HTTPS către postare." })),
  postedAt: z.iso.datetime({ offset: true, error: "Trimite data postării în format ISO 8601, cu fus orar." })
    .transform((value) => new Date(value)).optional(),
});

export type PostSubmission = z.infer<typeof postSubmissionSchema>;

export const aiEditSchema = z.object({
  prompt: z.string().trim().min(3, "Spune ce vrei schimbat în clip.").max(2000),
});
