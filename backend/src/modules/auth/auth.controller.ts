import type { CookieOptions, Request, Response } from "express";
import { AUTH_COOKIE } from "../../config/constants.js";
import { isProduction } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { readSessionToken } from "../../core/middleware/authenticate.js";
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

function clearSessionCookie(res: Response) {
  res.clearCookie(AUTH_COOKIE, cookieOptions);
}

/** Lucrul se face după răspuns, ca durata să nu arate dacă emailul există. */
function inBackground(task: () => Promise<void>, what: string) {
  setImmediate(() => {
    task().catch((err: unknown) => logger.error({ err: (err as Error)?.message, what }, "Eroare în fundal"));
  });
}

const CHECK_EMAIL = "Dacă adresa e corectă, vei primi un email în câteva minute. Verifică și folderul Spam.";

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

export function resendVerification(req: Request, res: Response) {
  inBackground(() => authService.resendVerification(req.body.email), "resend-verification");
  res.json({ data: { message: CHECK_EMAIL } });
}

export async function login(req: Request, res: Response) {
  const { session, me } = await authService.login(req.body);
  setSessionCookie(res, session);
  res.json({ data: me });
}

export async function logout(req: Request, res: Response) {
  await authService.logout(readSessionToken(req));
  clearSessionCookie(res);
  res.json({ data: { message: "Te-ai deconectat." } });
}

export async function logoutAll(req: Request, res: Response) {
  await authService.logoutAll(getAuth(req).userId);
  clearSessionCookie(res);
  res.json({ data: { message: "Ai ieșit din cont pe toate dispozitivele." } });
}

export async function me(req: Request, res: Response) {
  const auth = getAuth(req);
  res.json({ data: await authService.getMe(auth.userId, auth.organizationId) });
}

export function forgotPassword(req: Request, res: Response) {
  inBackground(() => authService.forgotPassword(req.body.email), "forgot-password");
  res.json({ data: { message: CHECK_EMAIL } });
}

export async function checkResetToken(req: Request, res: Response) {
  res.json({ data: await authService.checkResetToken(req.body.token) });
}

export async function resetPassword(req: Request, res: Response) {
  const { session, me } = await authService.resetPassword(req.body);
  setSessionCookie(res, session);
  res.json({ data: me });
}

export async function changePassword(req: Request, res: Response) {
  const { session, me } = await authService.changePassword(getAuth(req).userId, req.body);
  setSessionCookie(res, session);
  res.json({ data: me });
}

// Conturi create de BrandScope (festival, admin): prima parolă, din linkul de activare
export async function checkActivationToken(req: Request, res: Response) {
  res.json({ data: await authService.checkActivationToken(req.body.token) });
}

export async function activateAccount(req: Request, res: Response) {
  const { session, me } = await authService.activateAccount(req.body);
  setSessionCookie(res, session);
  res.json({ data: me });
}
