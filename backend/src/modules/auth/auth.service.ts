import { LOGIN_LOCK_MINUTES, LOGIN_MAX_ATTEMPTS } from "../../config/constants.js";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import type { OrganizationType } from "../../core/db/enums.js";
import { AppError, ErrorCode, accountLocked, badRequest, conflict, emailNotVerified, unauthorized } from "../../core/errors/index.js";
import { randomToken, sha256 } from "../../core/utils/crypto.js";
import { signSession } from "../../core/utils/jwt.js";
import { compareSecret, compareWithDummy, hashSecret } from "../../core/utils/password.js";
import { sendVerificationEmail } from "../../integrations/email/mailer.js";
import { MembershipModel } from "../organizations/memberships.model.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { UserModel } from "../users/users.model.js";
import type { LoginInput, SignupInput } from "./auth.schema.js";
import { EmailTokenModel } from "./emailTokens.model.js";

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;

export interface MeResponse {
  user: { id: string; email: string };
  organization: { id: string; type: OrganizationType; name: string; niche: string | null };
  role: "OWNER" | "MEMBER";
  canViewStats: boolean;
}

/** Creează un token nou (șterge tokenurile vechi) și trimite linkul. */
async function issueVerification(userId: string, email: string, name: string): Promise<void> {
  await EmailTokenModel.deleteMany({ userId });
  const token = randomToken();
  await EmailTokenModel.create({ userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + VERIFY_TTL_MS) });
  const link = `${env.CLIENT_URL}/verify-email?token=${encodeURIComponent(token)}`;
  await sendVerificationEmail(email, name, link);
}

export async function signup(input: SignupInput): Promise<void> {
  if (await UserModel.exists({ email: input.email })) {
    throw conflict("Există deja un cont cu acest email. Intră în cont sau cere un nou link de confirmare.");
  }

  // MongoDB local nu are tranzacții (nu e replica set), deci ștergem manual ce s-a creat dacă un pas pică.
  const user = await UserModel.create({ email: input.email, passwordHash: await hashSecret(input.password) }).catch(
    (err: { code?: number }) => {
      if (err.code === 11000) throw conflict("Există deja un cont cu acest email.");
      throw err;
    },
  );
  try {
    const org = await OrganizationModel.create({ type: input.type, name: input.organizationName, niche: input.niche ?? null });
    try {
      await MembershipModel.create({ userId: user._id, organizationId: org._id, role: "OWNER", canViewStats: true });
    } catch (err) {
      await OrganizationModel.deleteOne({ _id: org._id });
      throw err;
    }
  } catch (err) {
    await UserModel.deleteOne({ _id: user._id });
    throw err;
  }

  try {
    await issueVerification(String(user._id), user.email, input.organizationName);
  } catch (err) {
    // Contul rămâne; utilizatorul poate cere retrimiterea.
    logger.error({ err }, "Emailul de verificare nu a putut fi trimis");
  }
}

/** Confirmă emailul și întoarce o sesiune (utilizatorul intră direct în cont). */
export async function verifyEmail(token: string): Promise<{ session: string; me: MeResponse }> {
  const record = await EmailTokenModel.findOneAndDelete({ tokenHash: sha256(token) });
  if (!record || record.expiresAt.getTime() < Date.now()) {
    throw badRequest("Linkul de confirmare a expirat sau a fost deja folosit. Cere unul nou.");
  }
  const user = await UserModel.findByIdAndUpdate(record.userId, { emailVerified: true }, { new: true });
  if (!user) throw badRequest("Contul nu mai există.");
  await EmailTokenModel.deleteMany({ userId: user._id });
  return startSession(String(user._id));
}

/** Răspunde la fel indiferent dacă emailul există, ca să nu dezvăluie conturile. */
export async function resendVerification(email: string): Promise<void> {
  const user = await UserModel.findOne({ email });
  if (!user || user.emailVerified) return;
  const membership = await MembershipModel.findOne({ userId: user._id }).populate<{ organizationId: { name: string } }>(
    "organizationId",
    "name",
  );
  await issueVerification(String(user._id), user.email, membership?.organizationId?.name ?? "");
}

export async function login(input: LoginInput): Promise<{ session: string; me: MeResponse }> {
  const user = await UserModel.findOne({ email: input.email }).select("+passwordHash");
  if (!user) {
    await compareWithDummy(input.password);
    throw unauthorized("Email sau parolă greșită.");
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    throw accountLocked(Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000));
  }

  if (!(await compareSecret(input.password, user.passwordHash))) {
    const updated = await UserModel.findByIdAndUpdate(user._id, { $inc: { failedLogins: 1 } }, { new: true });
    if (updated && updated.failedLogins >= LOGIN_MAX_ATTEMPTS) {
      await UserModel.updateOne(
        { _id: user._id },
        { failedLogins: 0, lockedUntil: new Date(Date.now() + LOGIN_LOCK_MINUTES * 60_000) },
      );
      throw accountLocked(LOGIN_LOCK_MINUTES);
    }
    throw unauthorized("Email sau parolă greșită.");
  }

  if (!user.emailVerified) throw emailNotVerified();

  await UserModel.updateOne({ _id: user._id }, { failedLogins: 0, lockedUntil: null });
  return startSession(String(user._id));
}

async function startSession(userId: string): Promise<{ session: string; me: MeResponse }> {
  // Un utilizator are o organizație (sign-up creează una). Luăm prima, cea mai veche.
  const membership = await MembershipModel.findOne({ userId }).sort({ createdAt: 1 });
  if (!membership) {
    throw new AppError(403, ErrorCode.FORBIDDEN, "Contul nu e legat de nicio organizație.");
  }
  const me = await getMe(userId, String(membership.organizationId));
  return { session: signSession({ sub: userId, org: me.organization.id }), me };
}

export async function getMe(userId: string, organizationId: string): Promise<MeResponse> {
  const [user, membership, org] = await Promise.all([
    UserModel.findById(userId).lean(),
    MembershipModel.findOne({ userId, organizationId }).lean(),
    OrganizationModel.findById(organizationId).lean(),
  ]);
  if (!user || !membership || !org) throw unauthorized();
  return {
    user: { id: String(user._id), email: user.email },
    organization: { id: String(org._id), type: org.type, name: org.name, niche: org.niche ?? null },
    role: membership.role,
    canViewStats: membership.canViewStats,
  };
}
