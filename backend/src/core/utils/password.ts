import bcrypt from "bcryptjs";

const ROUNDS = 10;

export function hashSecret(plain: string): Promise<string> {
  return bcrypt.hash(plain, ROUNDS);
}

export function compareSecret(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// Hash fix folosit când emailul nu există, ca timpul de răspuns să fie același.
const DUMMY_HASH = bcrypt.hashSync("brandscope-dummy-password", ROUNDS);
export function compareWithDummy(plain: string): Promise<boolean> {
  return bcrypt.compare(plain, DUMMY_HASH);
}
