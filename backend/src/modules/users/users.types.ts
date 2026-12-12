import type { z } from "zod";
import type { updateInfluencerAccountSchema } from "./users.schema.js";

export type UpdateInfluencerAccount = z.infer<typeof updateInfluencerAccountSchema>;
