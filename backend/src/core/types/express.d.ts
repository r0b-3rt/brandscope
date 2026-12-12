import type { MembershipRole, OrganizationType } from "../db/enums.js";

export interface AuthContext {
  userId: string;
  email: string;
  organizationId: string;
  organizationType: OrganizationType;
  role: MembershipRole;
  canViewStats: boolean;
  /** Id-ul sesiunii curente (pentru logout). */
  sessionId: string;
  sessionExpiresAt: Date;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
