import type { Request, RequestHandler } from "express";
import { isValidObjectId } from "mongoose";
import { AUTH_COOKIE } from "../../config/constants.js";
import { RevokedSessionModel } from "../../modules/auth/revokedSessions.model.js";
import { MembershipModel } from "../../modules/organizations/memberships.model.js";
import { OrganizationModel } from "../../modules/organizations/organizations.model.js";
import { UserModel } from "../../modules/users/users.model.js";
import type { AuthContext } from "../types/express.js";
import { unauthorized } from "../errors/httpErrors.js";
import { verifySession } from "../utils/jwt.js";

export function readSessionToken(req: Request): string | undefined {
  const cookie = (req.cookies as Record<string, string> | undefined)?.[AUTH_COOKIE];
  if (cookie) return cookie;
  const header = req.get("authorization");
  return header?.startsWith("Bearer ") ? header.slice(7) : undefined;
}

/**
 * Încarcă utilizatorul, organizația și rolul din sesiune. Sesiunea e refuzată dacă:
 * semnătura nu e bună sau a expirat, a fost închisă cu logout, parola s-a schimbat între timp
 * (`sessionVersion`), emailul nu e confirmat sau utilizatorul nu mai e în organizație.
 */
export async function resolveAuth(token: string | undefined): Promise<AuthContext | null> {
  if (!token) return null;
  const session = verifySession(token);
  if (!session || !isValidObjectId(session.sub) || !isValidObjectId(session.org)) return null;

  const [user, membership, organization, revoked] = await Promise.all([
    UserModel.findById(session.sub).select("email emailVerified sessionVersion").lean(),
    MembershipModel.findOne({ userId: session.sub, organizationId: session.org }).lean(),
    OrganizationModel.findById(session.org).select("type").lean(),
    RevokedSessionModel.exists({ _id: session.sid }),
  ]);
  if (!user || !user.emailVerified || !membership || !organization || revoked) return null;
  if ((user.sessionVersion ?? 0) !== session.ver) return null;

  return {
    userId: String(user._id),
    email: user.email,
    organizationId: String(organization._id),
    organizationType: organization.type,
    role: membership.role,
    canViewStats: membership.canViewStats,
    sessionId: session.sid,
    sessionExpiresAt: session.expiresAt,
  };
}

export const authenticate: RequestHandler = async (req, _res, next) => {
  const auth = await resolveAuth(readSessionToken(req));
  if (!auth) return next(unauthorized());
  req.auth = auth;
  next();
};
