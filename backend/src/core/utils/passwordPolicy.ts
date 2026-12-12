import { createHash } from "node:crypto";
import { z } from "zod";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { validationError } from "../errors/httpErrors.js";
import { MAX_SECRET_BYTES } from "./password.js";

export const PASSWORD_MIN_LENGTH = 10;

/** Câteva dintre cele mai folosite parole (în minuscule). Lista completă vine din Have I Been Pwned, dacă e pornit. */
const COMMON_PASSWORDS = new Set([
  "1234567890", "12345678910", "0123456789", "qwertyuiop", "qwerty1234", "1q2w3e4r5t", "password12",
  "password123", "parola1234", "parola12345", "iloveyou12", "abcdefghij", "1111111111", "0000000000",
  "brandscope", "brandscope1", "brandscope123", "asdfghjkl1", "qwerty12345", "romania123",
]);

/** Regulile care se pot verifica pe loc (în schema zod a formularului). */
export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Parola trebuie să aibă cel puțin ${PASSWORD_MIN_LENGTH} caractere.`)
  .refine((v) => Buffer.byteLength(v, "utf8") <= MAX_SECRET_BYTES, {
    message: "Parola e prea lungă (maxim 72 de octeți; diacriticele ocupă câte 2).",
  })
  .refine((v) => v.trim().length === v.length, { message: "Parola nu poate începe sau se termina cu spațiu." })
  .refine((v) => new Set(v).size >= 4, { message: "Parola are prea puține caractere diferite." })
  .refine((v) => !COMMON_PASSWORDS.has(v.toLowerCase()), { message: "Parola e prea des folosită. Alege alta." });

/**
 * Verificări care au nevoie de context: parola nu conține emailul și (opțional) nu apare
 * în listele publice de parole furate. Aruncă VALIDATION_ERROR pe câmpul dat.
 */
export async function assertPasswordAllowed(password: string, email: string, field = "password"): Promise<void> {
  const lower = password.toLowerCase();
  const local = email.split("@")[0]?.toLowerCase() ?? "";
  if (lower === email.toLowerCase() || (local.length >= 4 && lower.includes(local))) {
    throw validationError([{ path: field, message: "Parola nu poate conține adresa de email." }]);
  }
  if (await isBreached(password)) {
    throw validationError([
      { path: field, message: "Parola apare în liste publice de parole furate. Alege alta." },
    ]);
  }
}

/**
 * Have I Been Pwned, metoda k-anonymity: trimitem doar primele 5 caractere din SHA-1,
 * nu parola și nici hash-ul întreg. Dacă serviciul nu răspunde, nu blocăm utilizatorul.
 */
async function isBreached(password: string): Promise<boolean> {
  if (!env.PASSWORD_BREACH_CHECK) return false;
  const sha1 = createHash("sha1").update(password).digest("hex").toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);
  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true", "User-Agent": "brandscope-backend" },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return false;
    const body = await res.text();
    return body.split("\n").some((line) => {
      const [hashSuffix, count] = line.trim().split(":");
      return hashSuffix === suffix && Number(count) > 0;
    });
  } catch (err) {
    logger.warn({ err: (err as Error).message }, "Verificarea parolelor compromise nu a răspuns");
    return false;
  }
}
