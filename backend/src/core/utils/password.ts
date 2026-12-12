import bcrypt from "bcryptjs";

/** Costul bcrypt pentru hash-urile noi. Hash-urile mai vechi (cost mai mic) se refac la următorul login. */
export const BCRYPT_ROUNDS = 12;
/** bcrypt folosește doar primii 72 de octeți; diacriticele ocupă 2 octeți. */
export const MAX_SECRET_BYTES = 72;

export function hashSecret(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export function compareSecret(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** true când hash-ul e făcut cu un cost mai mic decât cel actual. */
export function needsRehash(hash: string): boolean {
  try {
    return bcrypt.getRounds(hash) < BCRYPT_ROUNDS;
  } catch {
    return false;
  }
}

// Hash fix folosit când emailul nu există, ca timpul de răspuns să fie același.
const DUMMY_HASH = bcrypt.hashSync("brandscope-dummy-password", BCRYPT_ROUNDS);
export function compareWithDummy(plain: string): Promise<boolean> {
  return bcrypt.compare(plain, DUMMY_HASH);
}
