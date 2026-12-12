import { z } from "zod";
import { objectIdSchema } from "../campaigns/campaigns.schema.js";

export const salesUploadFieldsSchema = z.object({ standId: objectIdSchema.optional() }).strict();
