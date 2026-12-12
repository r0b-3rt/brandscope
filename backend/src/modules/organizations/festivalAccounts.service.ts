import { readableCode } from "../../core/utils/crypto.js";
import { hashSecret } from "../../core/utils/password.js";
import { UserModel } from "../users/users.model.js";
import { MembershipModel } from "./memberships.model.js";
import { OrganizationModel } from "./organizations.model.js";

export interface FestivalAccountResult {
  email: string;
  organizationId: string;
  organizationName: string;
  role: "OWNER" | "MEMBER";
  /** Codul de acces în clar. Se afișează o singură dată; în bază e doar hash-ul bcrypt. */
  accessCode: string;
}

async function createUserWithCode(email: string) {
  const normalized = email.trim().toLowerCase();
  if (await UserModel.exists({ email: normalized })) {
    throw new Error(`Există deja un cont cu emailul ${normalized}.`);
  }
  const accessCode = readableCode();
  const user = await UserModel.create({
    email: normalized,
    passwordHash: await hashSecret(accessCode),
    emailVerified: true, // festivalul nu trece prin verificarea pe email
  });
  return { user, accessCode };
}

/** Festival nou + proprietarul lui. */
export async function createFestivalAccount(email: string, name: string): Promise<FestivalAccountResult> {
  const { user, accessCode } = await createUserWithCode(email);
  try {
    const org = await OrganizationModel.create({ type: "FESTIVAL", name: name.trim() });
    await MembershipModel.create({ userId: user._id, organizationId: org._id, role: "OWNER", canViewStats: true });
    return { email: user.email, organizationId: String(org._id), organizationName: org.name, role: "OWNER", accessCode };
  } catch (err) {
    await UserModel.deleteOne({ _id: user._id });
    throw err;
  }
}

/** Coleg adăugat la un festival existent (căutat după nume; dacă există unul singur, numele e opțional). */
export async function addFestivalMember(
  email: string,
  festivalName?: string,
  canViewStats = true,
): Promise<FestivalAccountResult> {
  const festivals = await OrganizationModel.find({
    type: "FESTIVAL",
    ...(festivalName ? { name: festivalName.trim() } : {}),
  }).limit(2);
  if (festivals.length === 0) throw new Error("Nu am găsit festivalul. Creează-l întâi fără --member.");
  if (festivals.length > 1) throw new Error('Există mai multe festivaluri. Spune care cu --name "Nume".');
  const festival = festivals[0]!;

  const { user, accessCode } = await createUserWithCode(email);
  try {
    await MembershipModel.create({ userId: user._id, organizationId: festival._id, role: "MEMBER", canViewStats });
  } catch (err) {
    await UserModel.deleteOne({ _id: user._id });
    throw err;
  }
  return {
    email: user.email,
    organizationId: String(festival._id),
    organizationName: festival.name,
    role: "MEMBER",
    accessCode,
  };
}
