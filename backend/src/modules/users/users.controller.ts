import type { Request, Response } from "express";
import { getAuth } from "../../core/middleware/authorize.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { influencerAccount, influencerDashboard } from "./users.service.js";

export async function dashboard(req: Request, res: Response) {
  sendData(res, await influencerDashboard(getAuth(req).organizationId));
}

export async function account(req: Request, res: Response) {
  const { organizationId, email } = getAuth(req);
  sendData(res, await influencerAccount(organizationId, email));
}

export async function updateAccount(req: Request, res: Response) {
  const { organizationId, email } = getAuth(req);
  sendData(res, await influencerAccount(organizationId, email, req.body));
}
