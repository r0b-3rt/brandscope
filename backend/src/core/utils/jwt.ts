import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";

export interface SessionPayload {
  /** userId */
  sub: string;
  /** organizationId */
  org: string;
  /** `users.sessionVersion` la emitere. Lipsă = 0. */
  ver?: number;
}

export interface VerifiedSession extends Required<SessionPayload> {
  /** Id-ul sesiunii (`jti`), folosit la „Ieși din cont”. */
  sid: string;
  expiresAt: Date;
}

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export function signSession({ sub, org, ver = 0 }: SessionPayload): string {
  return jwt.sign({ sub, org, ver }, env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: SESSION_TTL_SECONDS,
    jwtid: randomBytes(16).toString("base64url"),
  });
}

export function verifySession(token: string): VerifiedSession | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
    if (typeof decoded !== "object" || decoded.aud !== undefined) return null;
    if (typeof decoded.sub !== "string" || typeof decoded.org !== "string") return null;
    if (typeof decoded.jti !== "string" || typeof decoded.exp !== "number") return null;
    const ver = decoded.ver ?? 0;
    if (!Number.isInteger(ver) || ver < 0) return null;
    return { sub: decoded.sub, org: decoded.org, ver, sid: decoded.jti, expiresAt: new Date(decoded.exp * 1000) };
  } catch {
    return null;
  }
}

const PRINT_AUDIENCE = "brandscope-print";
export const PRINT_TOKEN_TTL_SECONDS = 5 * 60;

/** Token de 5 minute cu care Playwright deschide pagina de print a unui raport (fără cookie de sesiune). */
export function signPrintToken(reportId: string): string {
  return jwt.sign({ rid: reportId }, env.JWT_SECRET, {
    algorithm: "HS256", audience: PRINT_AUDIENCE, expiresIn: PRINT_TOKEN_TTL_SECONDS,
  });
}

/** Întoarce id-ul raportului doar dacă tokenul e valid, neexpirat și emis pentru acel raport. */
export function verifyPrintToken(token: string, reportId: string): boolean {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"], audience: PRINT_AUDIENCE });
    return typeof decoded === "object" && decoded.rid === reportId;
  } catch {
    return false;
  }
}
