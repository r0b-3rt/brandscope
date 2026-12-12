import { AppError } from "./AppError.js";
import { ErrorCode } from "./errorCodes.js";

export const badRequest = (message = "Cerere invalidă.", details?: unknown) =>
  new AppError(400, ErrorCode.BAD_REQUEST, message, details);
export const validationError = (details: unknown, message = "Datele trimise nu sunt valide.") =>
  new AppError(400, ErrorCode.VALIDATION_ERROR, message, details);
export const unauthorized = (message = "Trebuie să fii autentificat.") =>
  new AppError(401, ErrorCode.UNAUTHORIZED, message);
export const forbidden = (message = "Nu ai acces la această acțiune.") =>
  new AppError(403, ErrorCode.FORBIDDEN, message);
export const notFound = (message = "Resursa nu există.") => new AppError(404, ErrorCode.NOT_FOUND, message);
export const conflict = (message: string) => new AppError(409, ErrorCode.CONFLICT, message);
export const tooManyRequests = (message = "Prea multe cereri. Încearcă din nou mai târziu.") =>
  new AppError(429, ErrorCode.RATE_LIMITED, message);
export const serviceUnavailable = (message = "Serviciul nu este disponibil momentan.") =>
  new AppError(503, ErrorCode.SERVICE_UNAVAILABLE, message);
export const accountLocked = (minutes: number) =>
  new AppError(423, ErrorCode.ACCOUNT_LOCKED, `Cont blocat temporar după prea multe încercări greșite. Încearcă din nou peste ${minutes} ${minutes === 1 ? "minut" : "minute"}.`);
export const emailNotVerified = () =>
  new AppError(403, ErrorCode.EMAIL_NOT_VERIFIED, "Confirmă-ți adresa de email din linkul primit, apoi intră în cont.");
