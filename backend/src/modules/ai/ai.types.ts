import type { z } from "zod";
import type { Campaign } from "../campaigns/campaigns.model.js";
import type { videoAnalysisSchema } from "./ai.schema.js";

export type VideoAnalysis = z.infer<typeof videoAnalysisSchema>;
export type VideoBrief = Pick<Campaign["requirements"][number], "id" | "text" | "type">[];
