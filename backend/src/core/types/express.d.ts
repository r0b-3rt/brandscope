import type { MembershipRole, OrganizationType } from "../db/enums.js";

export interface AuthContext {
  userId: string;
  email: string;
  organizationId: string;
  organizationType: OrganizationType;
  role: MembershipRole;
  canViewStats: boolean;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
