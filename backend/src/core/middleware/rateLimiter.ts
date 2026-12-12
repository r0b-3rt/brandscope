import { rateLimit } from "express-rate-limit";
import { isTest } from "../../config/env.js";
import { tooManyRequests } from "../errors/httpErrors.js";

interface LimiterOptions {
  windowMinutes: number;
  max: number;
  message?: string;
  /** Pentru teste: limitatorul se aplică și când NODE_ENV=test. */
  enabledInTest?: boolean;
}

export function createRateLimiter({ windowMinutes, max, message, enabledInTest = false }: LimiterOptions) {
  return rateLimit({
    windowMs: windowMinutes * 60_000,
    limit: max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => isTest && !enabledInTest,
    handler: (_req, _res, next) => next(tooManyRequests(message)),
  });
}

export const loginLimiter = createRateLimiter({
  windowMinutes: 15,
  max: 20,
  message: "Prea multe încercări de autentificare. Încearcă din nou peste 15 minute.",
});
export const signupLimiter = createRateLimiter({ windowMinutes: 60, max: 10 });
export const resendLimiter = createRateLimiter({
  windowMinutes: 60,
  max: 5,
  message: "Ai cerut prea multe emailuri. Încearcă din nou peste o oră.",
});
export const contactLimiter = createRateLimiter({ windowMinutes: 60, max: 5 });
