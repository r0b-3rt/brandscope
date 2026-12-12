import type { ClientSession } from "mongoose";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { withOptionalTransaction } from "../../core/db/transaction.js";
import type { OrganizationType } from "../../core/db/enums.js";
import { AppError, ErrorCode, emailNotVerified, invalidToken, unauthorized, validationError } from "../../core/errors/index.js";
import { randomToken, sha256 } from "../../core/utils/crypto.js";
import { signSession, verifySession } from "../../core/utils/jwt.js";
import { compareSecret, compareWithDummy, hashSecret, needsRehash } from "../../core/utils/password.js";
import { assertPasswordAllowed } from "../../core/utils/passwordPolicy.js";
import {
  sendAccountExistsEmail,
  sendInBackground,
  sendPasswordChangedEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "../../integrations/email/mailer.js";
import { MembershipModel } from "../organizations/memberships.model.js";
import { OrganizationModel } from "../organizations/organizations.model.js";
import { UserModel } from "../users/users.model.js";
import type { ChangePasswordInput, LoginInput, ResetPasswordInput, SignupInput } from "./auth.schema.js";
import { EmailTokenModel, type EmailTokenPurpose } from "./emailTokens.model.js";
import { RevokedSessionModel } from "./revokedSessions.model.js";

export const VERIFY_TTL_MINUTES = 24 * 60;
export const RESET_TTL_MINUTES = 60;
export const ACTIVATION_TTL_DAYS = 7;

const TTL_MINUTES: Record<EmailTokenPurpose, number> = {
  VERIFY_EMAIL: VERIFY_TTL_MINUTES,
  RESET_PASSWORD: RESET_TTL_MINUTES,
  ACTIVATE_ACCOUNT: ACTIVATION_TTL_DAYS * 24 * 60,
};

const link = (path: string, token?: string) =>
  `${env.CLIENT_URL}${path}${token ? `?token=${encodeURIComponent(token)}` : ""}`;

export interface MeResponse {
  user: { id: string; email: string };
  organization: { id: string; type: OrganizationType; name: string; niche: string | null };
  role: "OWNER" | "MEMBER";
  canViewStats: boolean;
}

export interface SessionResult {
  session: string;
  me: MeResponse;
}

// ---------- Linkuri din email ----------

/** Token nou pentru scopul dat; cele vechi cu același scop nu mai merg. Întoarce tokenul în clar (doar pentru link). */
async function issueEmailToken(userId: string, purpose: EmailTokenPurpose): Promise<string> {
  await EmailTokenModel.deleteMany({ userId, purpose });
  const token = randomToken();
  await EmailTokenModel.create({
    userId,
    purpose,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + TTL_MINUTES[purpose] * 60_000),
  });
  return token;
}

/** Găsește tokenul valid (fără să-l consume). */
async function findEmailToken(token: string, purpose: EmailTokenPurpose) {
  const record = await EmailTokenModel.findOne({ tokenHash: sha256(token), purpose }).lean();
  if (!record || record.expiresAt.getTime() < Date.now()) return null;
  return record;
}

/** Consumă tokenul: doar o cerere îl poate folosi, chiar dacă vin două deodată. */
async function consumeEmailToken(token: string, purpose: EmailTokenPurpose) {
  const record = await EmailTokenModel.findOneAndDelete({ tokenHash: sha256(token), purpose }).lean();
  if (!record || record.expiresAt.getTime() < Date.now()) return null;
  return record;
}

async function organizationName(userId: string): Promise<string> {
  const membership = await MembershipModel.findOne({ userId })
    .sort({ createdAt: 1 })
    .populate<{ organizationId: { name: string } | null }>("organizationId", "name")
    .lean();
  return membership?.organizationId?.name ?? "";
}

async function sendVerification(userId: string, email: string, name?: string): Promise<void> {
  const token = await issueEmailToken(userId, "VERIFY_EMAIL");
  await sendVerificationEmail(email, name ?? (await organizationName(userId)), link("/verify-email", token));
}

// ---------- Sign-up și confirmare ----------

/**
 * Cont nou de sponsor sau influencer. Răspunsul e același și când emailul există deja
 * (nu dezvăluim cine are cont): contul existent primește fie un link nou de confirmare,
 * fie emailul „Ai deja cont”.
 */
export async function signup(input: SignupInput): Promise<void> {
  await assertPasswordAllowed(input.password, input.email);
  // Hash-ul se calculează mereu, ca timpul de răspuns să nu arate dacă emailul există.
  const passwordHash = await hashSecret(input.password);

  const existing = await UserModel.findOne({ email: input.email }).select("emailVerified").lean();
  if (existing) {
    sendInBackground(
      existing.emailVerified
        ? sendAccountExistsEmail(input.email, link("/login"), link("/forgot-password"))
        : sendVerification(String(existing._id), input.email),
      "signup-existing",
    );
    return;
  }

  let userId: string;
  try {
    userId = await withOptionalTransaction((session) => createAccount(input, passwordHash, session));
  } catch (err) {
    // Două sign-up-uri simultane cu același email: al doilea se poartă ca „emailul există”.
    if ((err as { code?: number }).code === 11000) return;
    throw err;
  }
  sendInBackground(sendVerification(userId, input.email, input.organizationName), "signup");
}

/** User + organizație + membership. Fără tranzacții (MongoDB local), curățăm manual dacă un pas pică. */
async function createAccount(input: SignupInput, passwordHash: string, session: ClientSession | null): Promise<string> {
  const created: { user?: unknown; org?: unknown } = {};
  try {
    const [user] = await UserModel.create([{ email: input.email, passwordHash }], { session });
    created.user = user!._id;
    const [org] = await OrganizationModel.create(
      [{ type: input.type, name: input.organizationName, niche: input.niche ?? null }],
      { session },
    );
    created.org = org!._id;
    await MembershipModel.create(
      [{ userId: user!._id, organizationId: org!._id, role: "OWNER", canViewStats: true }],
      { session },
    );
    return String(user!._id);
  } catch (err) {
    if (!session) {
      if (created.org) await OrganizationModel.deleteOne({ _id: created.org });
      if (created.user) await UserModel.deleteOne({ _id: created.user });
    }
    throw err;
  }
}

/** Confirmă emailul și întoarce o sesiune (utilizatorul intră direct în cont). */
export async function verifyEmail(token: string): Promise<SessionResult> {
  const record = await consumeEmailToken(token, "VERIFY_EMAIL");
  if (!record) throw invalidToken("Linkul de confirmare a expirat sau a fost deja folosit. Cere unul nou.");
  const user = await UserModel.findByIdAndUpdate(record.userId, { emailVerified: true }, { new: true });
  if (!user) throw invalidToken("Contul nu mai există.");
  await EmailTokenModel.deleteMany({ userId: user._id, purpose: "VERIFY_EMAIL" });
  return startSession(String(user._id));
}

/** Rulează în fundal; răspunsul API e același indiferent dacă emailul există. */
export async function resendVerification(email: string): Promise<void> {
  const user = await UserModel.findOne({ email }).select("email emailVerified").lean();
  if (!user || user.emailVerified) return;
  await sendVerification(String(user._id), user.email);
}

// ---------- Login și sesiuni ----------

export async function login(input: LoginInput): Promise<SessionResult> {
  const user = await UserModel.findOne({ email: input.email }).select("+passwordHash emailVerified");
  if (!user) {
    await compareWithDummy(input.password);
    throw unauthorized("Email sau parolă greșită.");
  }
  if (!(await compareSecret(input.password, user.passwordHash))) {
    throw unauthorized("Email sau parolă greșită.");
  }
  // Abia după parola corectă spunem că emailul nu e confirmat (altfel am dezvălui contul).
  if (!user.emailVerified) throw emailNotVerified();

  if (needsRehash(user.passwordHash)) {
    await UserModel.updateOne({ _id: user._id }, { passwordHash: await hashSecret(input.password) });
  }
  return startSession(String(user._id));
}

/** Închide sesiunea curentă (tokenul nu mai e acceptat nici dacă a fost copiat). */
export async function logout(token: string | undefined): Promise<void> {
  const session = token ? verifySession(token) : null;
  if (!session) return;
  await RevokedSessionModel.updateOne(
    { _id: session.sid },
    { $setOnInsert: { expiresAt: session.expiresAt } },
    { upsert: true },
  );
}

/** Închide toate sesiunile utilizatorului, pe toate dispozitivele. */
export async function logoutAll(userId: string): Promise<void> {
  await UserModel.updateOne({ _id: userId }, { $inc: { sessionVersion: 1 } });
}

async function startSession(userId: string): Promise<SessionResult> {
  // Un utilizator are o organizație (sign-up creează una). Luăm prima, cea mai veche.
  const [user, membership] = await Promise.all([
    UserModel.findById(userId).select("sessionVersion").lean(),
    MembershipModel.findOne({ userId }).sort({ createdAt: 1 }).lean(),
  ]);
  if (!user) throw unauthorized();
  if (!membership) throw new AppError(403, ErrorCode.FORBIDDEN, "Contul nu e legat de nicio organizație.");
  const me = await getMe(userId, String(membership.organizationId));
  return { session: signSession({ sub: userId, org: me.organization.id, ver: user.sessionVersion ?? 0 }), me };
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

// ---------- Parola ----------

/** Rulează în fundal; răspunsul API e același indiferent dacă emailul există. */
export async function forgotPassword(email: string): Promise<void> {
  const user = await UserModel.findOne({ email }).select("email").lean();
  if (!user) return;
  const token = await issueEmailToken(String(user._id), "RESET_PASSWORD");
  await sendPasswordResetEmail(user.email, link("/reset-password", token), RESET_TTL_MINUTES);
}

/** Pentru pagina de resetare: arată formularul doar dacă linkul e încă bun. */
export async function checkResetToken(token: string): Promise<{ email: string }> {
  const record = await findEmailToken(token, "RESET_PASSWORD");
  const user = record ? await UserModel.findById(record.userId).select("email").lean() : null;
  if (!user) throw invalidToken("Linkul de resetare a expirat sau a fost deja folosit. Cere unul nou.");
  return { email: maskEmail(user.email) };
}

/**
 * Parolă nouă din linkul primit pe email. Închide toate sesiunile vechi, confirmă emailul
 * (a dovedit că are acces la căsuță) și intră direct în cont.
 */
export async function resetPassword({ token, password }: ResetPasswordInput): Promise<SessionResult> {
  const invalid = () => invalidToken("Linkul de resetare a expirat sau a fost deja folosit. Cere unul nou.");
  const record = await findEmailToken(token, "RESET_PASSWORD");
  const user = record ? await UserModel.findById(record.userId).select("email").lean() : null;
  if (!record || !user) throw invalid();

  // Verificăm parola înainte să consumăm linkul, ca utilizatorul să poată încerca altă parolă.
  await assertPasswordAllowed(password, user.email);
  const passwordHash = await hashSecret(password);
  if (!(await consumeEmailToken(token, "RESET_PASSWORD"))) throw invalid();

  await setPassword(String(user._id), passwordHash, { verifyEmail: true });
  await EmailTokenModel.deleteMany({ userId: user._id, purpose: "RESET_PASSWORD" });
  sendInBackground(sendPasswordChangedEmail(user.email, link("/forgot-password")), "password-reset");
  return startSession(String(user._id));
}

/** Schimbă parola din cont. Celelalte dispozitive ies din cont; cel curent primește o sesiune nouă. */
export async function changePassword(userId: string, input: ChangePasswordInput): Promise<SessionResult> {
  const user = await UserModel.findById(userId).select("+passwordHash email");
  if (!user) throw unauthorized();
  if (!(await compareSecret(input.currentPassword, user.passwordHash))) {
    throw validationError([{ path: "currentPassword", message: "Parola actuală nu e corectă." }]);
  }
  await assertPasswordAllowed(input.newPassword, user.email, "newPassword");
  await setPassword(userId, await hashSecret(input.newPassword));
  await EmailTokenModel.deleteMany({ userId, purpose: "RESET_PASSWORD" });
  sendInBackground(sendPasswordChangedEmail(user.email, link("/forgot-password")), "password-change");
  return startSession(userId);
}

async function setPassword(userId: string, passwordHash: string, opts: { verifyEmail?: boolean } = {}) {
  await UserModel.updateOne(
    { _id: userId },
    {
      $set: { passwordHash, passwordChangedAt: new Date(), ...(opts.verifyEmail ? { emailVerified: true } : {}) },
      $inc: { sessionVersion: 1 },
    },
  );
  logger.info({ userId }, "Parolă schimbată; sesiunile vechi au fost închise");
}

// ---------- Conturi create de BrandScope (festival, admin) ----------

/**
 * Link nou de activare (cele vechi nu mai merg). Întoarce linkul în clar: îl trimite emailul,
 * iar scriptul din linia de comandă îl poate afișa celui care a creat contul.
 */
export async function issueActivationLink(userId: string): Promise<string> {
  return link("/activate", await issueEmailToken(userId, "ACTIVATE_ACCOUNT"));
}

/** Pentru pagina de activare: emailul (mascat) și organizația, dacă linkul e încă bun. */
export async function checkActivationToken(token: string): Promise<{ email: string; organization: string }> {
  const record = await findEmailToken(token, "ACTIVATE_ACCOUNT");
  const user = record ? await UserModel.findById(record.userId).select("email").lean() : null;
  if (!user) throw invalidToken("Linkul de activare a expirat sau a fost deja folosit. Cere echipei BrandScope unul nou.");
  return { email: maskEmail(user.email), organization: await organizationName(String(user._id)) };
}

/** Prima parolă a unui cont creat de BrandScope. Confirmă emailul și intră direct în cont. */
export async function activateAccount({ token, password }: ResetPasswordInput): Promise<SessionResult> {
  const invalid = () => invalidToken("Linkul de activare a expirat sau a fost deja folosit. Cere echipei BrandScope unul nou.");
  const record = await findEmailToken(token, "ACTIVATE_ACCOUNT");
  const user = record ? await UserModel.findById(record.userId).select("email").lean() : null;
  if (!record || !user) throw invalid();
  await assertPasswordAllowed(password, user.email);
  const passwordHash = await hashSecret(password);
  if (!(await consumeEmailToken(token, "ACTIVATE_ACCOUNT"))) throw invalid();
  await setPassword(String(user._id), passwordHash, { verifyEmail: true });
  return startSession(String(user._id));
}

/** „marketing@cartofiseria.ro” → „ma*******@cartofiseria.ro”. */
export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${"*".repeat(Math.max(local.length - visible.length, 1))}@${domain}`;
}
