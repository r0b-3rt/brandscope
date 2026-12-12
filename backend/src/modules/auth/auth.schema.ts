import { z } from "zod";
import { newPasswordSchema } from "../../core/utils/passwordPolicy.js";

const email = z.string().trim().toLowerCase().pipe(z.email("Adresa de email nu e validă.")).pipe(z.string().max(254));
const token = z.string().trim().min(20, "Linkul nu e valid.").max(200, "Linkul nu e valid.");
/** Parola existentă: fără reguli de format (conturile vechi și festivalul au alte reguli). */
const existingPassword = (message: string) => z.string().min(1, message).max(200);

export const signupSchema = z.object({
  email,
  password: newPasswordSchema,
  /** Doar sponsori și influenceri. Festivalul se creează din linia de comandă. */
  type: z.enum(["BRAND", "CREATOR"], "Alege tipul contului: BRAND sau CREATOR."),
  organizationName: z.string().trim().min(2, "Numele trebuie să aibă cel puțin 2 caractere.").max(120),
  niche: z.string().trim().max(60).optional(),
});

export const loginSchema = z.object({
  email,
  password: existingPassword("Scrie parola."),
});

export const tokenSchema = z.object({ token });
export const emailOnlySchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token,
  password: newPasswordSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: existingPassword("Scrie parola actuală."),
    newPassword: newPasswordSchema,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    path: ["newPassword"],
    message: "Parola nouă trebuie să fie diferită de cea actuală.",
  });

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
