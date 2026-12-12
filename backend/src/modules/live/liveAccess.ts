import { Types } from "mongoose";
import { forbidden, notFound } from "../../core/errors/httpErrors.js";
import type { AuthContext } from "../../core/types/express.js";
import { CampaignModel } from "../campaigns/campaigns.model.js";
import { StandModel } from "./stands.model.js";

/**
 * Cine vede live-ul unui festival (aceleași date pentru toți):
 * - festivalul (membrii cu acces la statistici);
 * - brandurile cu stand la festival sau cu o campanie legată de festival;
 * - influencerii (ambasadorii) care au acceptat o campanie legată de festival;
 * - adminii BrandScope (toate festivalurile).
 */
export type LiveRole = "ORGANIZER" | "SPONSOR" | "AMBASSADOR" | "ADMIN";

/** Festivalurile la care participă contul, cu rolul lui acolo. `null` = toate (admin). */
export async function involvedFestivals(auth: AuthContext): Promise<Map<string, LiveRole> | null> {
  const result = new Map<string, LiveRole>();
  switch (auth.organizationType) {
    case "ADMIN":
      return null;
    case "FESTIVAL":
      if (auth.canViewStats) result.set(auth.organizationId, "ORGANIZER");
      return result;
    case "BRAND": {
      const [stands, campaigns] = await Promise.all([
        StandModel.distinct("festivalId", { brandId: auth.organizationId }),
        CampaignModel.distinct("festivalId", { brandId: auth.organizationId, festivalId: { $ne: null }, status: { $ne: "DRAFT" } }),
      ]);
      for (const id of [...stands, ...campaigns]) if (id) result.set(String(id), "SPONSOR");
      return result;
    }
    case "CREATOR": {
      const campaigns = await CampaignModel.find({
        festivalId: { $ne: null }, status: { $ne: "DRAFT" },
        deliverables: { $elemMatch: { creatorId: new Types.ObjectId(auth.organizationId), status: "ACCEPTED" } },
      }).select("festivalId").lean();
      for (const c of campaigns) if (c.festivalId) result.set(String(c.festivalId), "AMBASSADOR");
      return result;
    }
    default:
      return result;
  }
}

/** Rolul contului la festivalul dat; 403 dacă nu participă (404 dacă festivalul lipsește, verificat de apelant). */
export async function liveRole(auth: AuthContext, festivalId: string): Promise<LiveRole> {
  const festivals = await involvedFestivals(auth);
  if (festivals === null) return "ADMIN";
  const role = festivals.get(festivalId);
  if (!role) {
    if (auth.organizationType === "FESTIVAL" && auth.organizationId === festivalId) throw forbidden("Nu ai acces la statistici. Cere-i adminului festivalului.");
    throw notFound("Festivalul nu există sau nu participi la el.");
  }
  return role;
}
