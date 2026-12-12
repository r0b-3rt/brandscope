import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email("Adresa de email nu e validă.")).pipe(z.string().max(254));

// bcrypt folosește doar primii 72 de octeți.
const password = z
  .string()
  .min(8, "Parola trebuie să aibă cel puțin 8 caractere.")
  .max(72, "Parola poate avea cel mult 72 de caractere.");

export const signupSchema = z.object({
  email,
  password,
  /** Doar sponsori și influenceri. Festivalul se creează din linia de comandă. */
  type: z.enum(["BRAND", "CREATOR"], "Alege tipul contului: BRAND sau CREATOR."),
  organizationName: z.string().trim().min(2, "Numele trebuie să aibă cel puțin 2 caractere.").max(120),
  niche: z.string().trim().max(60).optional(),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Scrie parola.").max(200),
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(20, "Linkul nu e valid.").max(200),
});

export const resendVerificationSchema = z.object({ email });

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
