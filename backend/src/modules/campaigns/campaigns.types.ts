import type { z } from "zod";
import type { DataSource } from "../../core/db/enums.js";
import type { Submission, SubmissionStatus } from "../submissions/submissions.model.js";
import type { campaignOptionsSchema, campaignParamsSchema, invitationParamsSchema } from "./campaigns.schema.js";

export type { CampaignList, CreateCampaignInput as CreateCampaign, UpdateCampaignInput } from "./campaigns.schema.js";
export type CampaignOptions = z.infer<typeof campaignOptionsSchema>;
export type CampaignParams = z.infer<typeof campaignParamsSchema>;
export type InvitationParams = z.infer<typeof invitationParamsSchema>;

export type CampaignVideo = Pick<Submission, "campaignId" | "creatorId" | "platform" | "slotNumber" | "version" | "status"> & {
  id: string;
};

export type VideoState = SubmissionStatus | "TO_APPROVE" | "REPORT_READY";

export interface VideoViews {
  views: number;
  source: DataSource;
  capturedAt: Date;
}
