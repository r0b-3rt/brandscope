import type { Types } from "mongoose";
import { isProduction } from "../../config/env.js";
import { conflict, notFound } from "../../core/errors/httpErrors.js";
import { randomToken } from "../../core/utils/crypto.js";
import { hashSecret } from "../../core/utils/password.js";
import { sendAccountActivationEmail, sendInBackground, smtpConfigured } from "../../integrations/email/mailer.js";
import { ACTIVATION_TTL_DAYS, issueActivationLink } from "../auth/auth.service.js";
import { UserModel } from "../users/users.model.js";
import { MembershipModel } from "./memberships.model.js";
import { OrganizationModel } from "./organizations.model.js";

/**
 * Conturile fără înscriere publică:
 * - adminii BrandScope (din linia de comandă: `npm run create-admin`);
 * - festivalurile: un admin BrandScope creează festivalul cu emailul adminului de festival;
 *   apoi adminul festivalului își adaugă singur colegii (din contul lui).
 *
 * Nimeni nu stabilește parola altcuiva: fiecare cont nou primește pe email un link de activare
 * și își alege singur parola. Până atunci contul e inactiv.
 */

export interface InvitedAccount {
  email: string;
  organizationId: string;
  organizationName: string;
  role: "OWNER" | "MEMBER";
  /**
   * Linkul de activare: îl afișează scripturile din linia de comandă și, în dezvoltare fără email configurat,
   * îl întoarce API-ul (ca să poată fi testat). În producție, API-ul nu îl întoarce: ajunge doar pe email.
   */
  activationLink?: string;
}

type OrgRef = { _id: Types.ObjectId; name: string; type: "FESTIVAL" | "ADMIN" };

const normalizeEmail = (email: string) => email.trim().toLowerCase();
const taken = (email: string) => conflict(`Există deja un cont cu emailul ${email}.`);

/** Utilizator nou, fără parolă (hash-ul unui secret aruncat) și inactiv până la activare, în organizația dată. */
async function invite(org: OrgRef, rawEmail: string, role: "OWNER" | "MEMBER", canViewStats: boolean, revealLink: boolean): Promise<InvitedAccount> {
  const email = normalizeEmail(rawEmail);
  if (await UserModel.exists({ email })) throw taken(email);
  const user = await UserModel.create({ email, passwordHash: await hashSecret(randomToken()), emailVerified: false })
    .catch((err: { code?: number }) => { throw err.code === 11000 ? taken(email) : err; });
  try {
    await MembershipModel.create({ userId: user._id, organizationId: org._id, role, canViewStats });
  } catch (err) {
    await UserModel.deleteOne({ _id: user._id });
    throw err;
  }
  return {
    email, organizationId: String(org._id), organizationName: org.name, role,
    activationLink: await sendActivation(user._id, email, org, role, revealLink),
  };
}

async function sendActivation(userId: Types.ObjectId, email: string, org: OrgRef, role: "OWNER" | "MEMBER", revealLink: boolean) {
  const link = await issueActivationLink(String(userId));
  const kind = org.type === "ADMIN" ? "admin BrandScope" : role === "OWNER" ? "admin de festival" : "coleg la festival";
  sendInBackground(sendAccountActivationEmail(email, { organization: org.name, kind, link, days: ACTIVATION_TTL_DAYS }), "account-activation");
  return revealLink || (!smtpConfigured && !isProduction) ? link : undefined;
}

// ---------- Festivaluri (le creează un admin BrandScope) ----------

export interface FestivalInput {
  name: string;
  /** Adminul festivalului (OWNER): își adaugă apoi singur colegii. */
  adminEmail: string;
  startsAt?: Date | null;
  endsAt?: Date | null;
}

export async function createFestival(input: FestivalInput, revealLink = false): Promise<InvitedAccount> {
  if (await UserModel.exists({ email: normalizeEmail(input.adminEmail) })) throw taken(normalizeEmail(input.adminEmail));
  const org = await OrganizationModel.create({
    type: "FESTIVAL", name: input.name.trim(), startsAt: input.startsAt ?? null, endsAt: input.endsAt ?? null,
  });
  try {
    return await invite({ _id: org._id, name: org.name, type: "FESTIVAL" }, input.adminEmail, "OWNER", true, revealLink);
  } catch (err) {
    await OrganizationModel.deleteOne({ _id: org._id });
    throw err;
  }
}

/** Festivalurile, cu oamenii lor și dacă și-au activat contul. */
export async function listFestivals() {
  const festivals = await OrganizationModel.find({ type: "FESTIVAL" }).sort({ createdAt: -1 }).lean();
  const memberships = await MembershipModel.find({ organizationId: { $in: festivals.map((f) => f._id) } }).sort({ createdAt: 1 }).lean();
  const users = new Map((await UserModel.find({ _id: { $in: memberships.map((m) => m.userId) } }).select("email emailVerified").lean())
    .map((u) => [String(u._id), u]));
  return festivals.map((f) => ({
    id: String(f._id), name: f.name, startsAt: f.startsAt ?? null, endsAt: f.endsAt ?? null,
    createdAt: (f as { createdAt?: Date }).createdAt ?? null,
    members: memberships.filter((m) => m.organizationId.equals(f._id)).map((m) => {
      const user = users.get(String(m.userId));
      return { email: user?.email ?? null, role: m.role, activated: Boolean(user?.emailVerified) };
    }),
  }));
}

/** Link nou de activare pentru adminul festivalului, dacă nu și-a activat încă contul (cel vechi nu mai merge). */
export async function resendFestivalActivation(festivalId: string, revealLink = false) {
  const festival = await OrganizationModel.findOne({ _id: festivalId, type: "FESTIVAL" }).lean();
  if (!festival) throw notFound("Festivalul nu există.");
  const owner = await MembershipModel.findOne({ organizationId: festival._id, role: "OWNER" }).sort({ createdAt: 1 }).lean();
  const user = owner ? await UserModel.findById(owner.userId).select("email emailVerified").lean() : null;
  if (!user) throw notFound("Festivalul nu are admin.");
  if (user.emailVerified) throw conflict("Adminul festivalului și-a activat deja contul. Dacă a uitat parola, folosește „Am uitat parola”.");
  const org: OrgRef = { _id: festival._id, name: festival.name, type: "FESTIVAL" };
  return { email: user.email, activationLink: await sendActivation(user._id, user.email, org, "OWNER", revealLink) };
}

// ---------- Colegii festivalului (îi adaugă adminul festivalului) ----------

export async function addFestivalMember(festivalId: string, input: { email: string; canViewStats?: boolean }, revealLink = false) {
  const festival = await OrganizationModel.findOne({ _id: festivalId, type: "FESTIVAL" }).lean();
  if (!festival) throw notFound("Festivalul nu există.");
  return invite({ _id: festival._id, name: festival.name, type: "FESTIVAL" }, input.email, "MEMBER", input.canViewStats ?? true, revealLink);
}

// ---------- Adminii BrandScope (doar din linia de comandă) ----------

/** Admin nou în echipa BrandScope (o singură organizație ADMIN, creată la primul admin). */
export async function createAdmin(email: string, revealLink = false): Promise<InvitedAccount> {
  const team = await OrganizationModel.findOne({ type: "ADMIN" }).sort({ createdAt: 1 })
    ?? await OrganizationModel.create({ type: "ADMIN", name: "BrandScope" });
  return invite({ _id: team._id, name: team.name, type: "ADMIN" }, email, "OWNER", true, revealLink);
}
