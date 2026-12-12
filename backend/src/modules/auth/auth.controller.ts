import type { CookieOptions, Request, Response } from "express";
import { AUTH_COOKIE } from "../../config/constants.js";
import { isProduction } from "../../config/env.js";
import { getAuth } from "../../core/middleware/authorize.js";
import { SESSION_TTL_SECONDS } from "../../core/utils/jwt.js";
import * as authService from "./auth.service.js";

const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: isProduction,
  path: "/",
};

function setSessionCookie(res: Response, session: string) {
  res.cookie(AUTH_COOKIE, session, { ...cookieOptions, maxAge: SESSION_TTL_SECONDS * 1000 });
}

export async function signup(req: Request, res: Response) {
  await authService.signup(req.body);
  res.status(201).json({
    data: { message: "Cont creat. Ți-am trimis un link de confirmare pe email (valabil 24 de ore)." },
  });
}

export async function verifyEmail(req: Request, res: Response) {
  const { session, me } = await authService.verifyEmail(req.body.token);
  setSessionCookie(res, session);
  res.json({ data: me });
}

export async function resendVerification(req: Request, res: Response) {
  await authService.resendVerification(req.body.email);
  res.json({
    data: { message: "Dacă există un cont neconfirmat cu acest email, am trimis un link nou." },
  });
}

export async function login(req: Request, res: Response) {
  const { session, me } = await authService.login(req.body);
  setSessionCookie(res, session);
  res.json({ data: me });
}

export function logout(_req: Request, res: Response) {
  res.clearCookie(AUTH_COOKIE, cookieOptions);
  res.json({ data: { message: "Te-ai deconectat." } });
}

export async function me(req: Request, res: Response) {
  const auth = getAuth(req);
  res.json({ data: await authService.getMe(auth.userId, auth.organizationId) });
}
