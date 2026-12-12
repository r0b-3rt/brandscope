import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";

export interface SessionPayload {
  /** userId */
  sub: string;
  /** organizationId */
  org: string;
}

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export function signSession(payload: SessionPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, { algorithm: "HS256", expiresIn: SESSION_TTL_SECONDS });
}

export function verifySession(token: string): SessionPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
    if (typeof decoded !== "object" || typeof decoded.sub !== "string" || typeof decoded.org !== "string") return null;
    return { sub: decoded.sub, org: decoded.org };
  } catch {
    return null;
  }
}
