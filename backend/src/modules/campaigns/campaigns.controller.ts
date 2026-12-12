import type { Request, Response } from "express";
import { getAuth } from "../../core/middleware/authorize.js";
import { sendData } from "../../core/utils/apiResponse.js";
import type { Pagination } from "../../core/utils/pagination.js";
import * as campaigns from "./campaigns.service.js";
import type { CampaignOptions, CampaignParams } from "./campaigns.types.js";

function campaignScope(req: Request) {
  const { organizationId, organizationType } = getAuth(req);
  return organizationType === "BRAND"
    ? { brandId: organizationId }
    : { "deliverables.creatorId": organizationId };
}

export async function list(req: Request, res: Response) {
  const { data, meta } = await campaigns.listCampaigns(campaignScope(req), res.locals.query as Pagination);
  sendData(res, data, 200, meta);
}

export async function detail(req: Request, res: Response) {
  const { id } = res.locals.params as CampaignParams;
  sendData(res, await campaigns.getCampaign(id, campaignScope(req)));
}

export async function create(req: Request, res: Response) {
  sendData(res, await campaigns.createCampaign(getAuth(req).organizationId, req.body), 201);
}

export async function updateCpm(req: Request, res: Response) {
  const { id } = res.locals.params as CampaignParams;
  sendData(res, await campaigns.updateCampaignCpm(id, getAuth(req).organizationId, req.body.cpm));
}

export async function options(_req: Request, res: Response) {
  const { data, meta } = await campaigns.listCampaignOptions(res.locals.query as CampaignOptions);
  sendData(res, data, 200, meta);
}

export async function sponsorDashboard(req: Request, res: Response) {
  sendData(res, await campaigns.sponsorDashboard(getAuth(req).organizationId));
}

export async function acceptInvitation(req: Request, res: Response) {
  const { id } = res.locals.params as CampaignParams;
  sendData(res, await campaigns.respondToInvitation(id, getAuth(req).organizationId, "ACCEPTED"));
}

export async function declineInvitation(req: Request, res: Response) {
  const { id } = res.locals.params as CampaignParams;
  sendData(res, await campaigns.respondToInvitation(id, getAuth(req).organizationId, "DECLINED", req.body?.reason));
}
