import { collaborationReport } from "../reports/collaborationReport.service.js";
import type { Request, Response } from "express";
import { getAuth } from "../../core/middleware/authorize.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { CAMPAIGN_FORM } from "./campaignForm.js";
import * as lifecycle from "./campaignLifecycle.service.js";
import { listCreatorReports } from "../reports/reports.service.js";
import * as campaigns from "./campaigns.service.js";
import type { CampaignList, CampaignOptions, CampaignParams, InvitationParams } from "./campaigns.types.js";

function viewer(req: Request): campaigns.CampaignViewer {
  const { organizationId, organizationType } = getAuth(req);
  return { role: organizationType === "BRAND" ? "BRAND" : "CREATOR", organizationId };
}

const params = (res: Response) => res.locals.params as CampaignParams;
const brandId = (req: Request) => getAuth(req).organizationId;

/** Definiția formularului: aceleași id-uri de câmp ca în cereri, răspunsuri și erori. */
export function form(_req: Request, res: Response) {
  sendData(res, CAMPAIGN_FORM);
}

export async function list(req: Request, res: Response) {
  const { data, meta } = await campaigns.listCampaigns(viewer(req), res.locals.query as CampaignList);
  sendData(res, data, 200, meta);
}

export async function detail(req: Request, res: Response) {
  sendData(res, await campaigns.getCampaign(params(res).id, viewer(req)));
}

// ---------- Sponsor ----------

export async function create(req: Request, res: Response) {
  sendData(res, await lifecycle.createCampaign(brandId(req), req.body), 201);
}

export async function update(req: Request, res: Response) {
  sendData(res, await lifecycle.updateCampaign(params(res).id, brandId(req), req.body));
}

export async function publish(req: Request, res: Response) {
  sendData(res, await lifecycle.publishCampaign(params(res).id, brandId(req)));
}

export async function cancel(req: Request, res: Response) {
  sendData(res, await lifecycle.cancelCampaign(params(res).id, brandId(req), req.body?.reason));
}

export async function invite(req: Request, res: Response) {
  sendData(res, await lifecycle.inviteCreator(params(res).id, brandId(req), req.body), 201);
}

export async function revoke(req: Request, res: Response) {
  const { id, creatorId } = res.locals.params as InvitationParams;
  sendData(res, await lifecycle.revokeInvitation(id, brandId(req), creatorId, req.body?.reason));
}

export async function updateCpm(req: Request, res: Response) {
  sendData(res, await campaigns.updateCampaignCpm(params(res).id, brandId(req), req.body.cpm));
}

export async function options(_req: Request, res: Response) {
  const { data, meta } = await campaigns.listCampaignOptions(res.locals.query as CampaignOptions);
  sendData(res, data, 200, meta);
}

export async function sponsorDashboard(req: Request, res: Response) {
  sendData(res, await campaigns.sponsorDashboard(brandId(req)));
}

// ---------- Influencer ----------

export async function acceptInvitation(req: Request, res: Response) {
  sendData(res, await lifecycle.respondToInvitation(params(res).id, getAuth(req).organizationId, "ACCEPTED"));
}

export async function declineInvitation(req: Request, res: Response) {
  sendData(res, await lifecycle.respondToInvitation(params(res).id, getAuth(req).organizationId, "DECLINED", req.body?.reason));
}

/** Rapoartele postărilor proprii (rezumat și cifrele principale). */
export async function creatorReports(req: Request, res: Response) {
  sendData(res, await listCreatorReports(getAuth(req).organizationId, params(res).id));
}

/** Raportul întregii colaborări, din partea influencerului (fără recomandări de alți influenceri). */
export async function creatorCollaboration(req: Request, res: Response) {
  const creatorId = getAuth(req).organizationId;
  sendData(res, await collaborationReport(params(res).id, creatorId, { role: "CREATOR", organizationId: creatorId }));
}
