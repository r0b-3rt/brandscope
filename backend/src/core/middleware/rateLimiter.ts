import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { isTest } from "../../config/env.js";
import { tooManyRequests } from "../errors/httpErrors.js";
import { MongoRateLimitStore } from "./rateLimitStore.js";

interface LimiterOptions {
  windowMinutes: number;
  max: number;
  message?: string;
  /** Pentru teste: limitatorul se aplică și când NODE_ENV=test. */
  enabledInTest?: boolean;
  /** Numele contorului în MongoDB. Fără nume, contorul stă în memoria procesului. */
  name?: string;
  /** Implicit IP-ul. */
  keyGenerator?: (req: Request) => string;
  /** Numără doar cererile eșuate (ex: parolă greșită). */
  skipSuccessfulRequests?: boolean;
}

export function createRateLimiter({
  windowMinutes,
  max,
  message,
  enabledInTest = false,
  name,
  keyGenerator,
  skipSuccessfulRequests = false,
}: LimiterOptions) {
  return rateLimit({
    windowMs: windowMinutes * 60_000,
    limit: max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => isTest && !enabledInTest,
    skipSuccessfulRequests,
    // Contoarele în MongoDB rezistă la restart și la mai multe instanțe. În teste, memorie.
    ...(name && !isTest ? { store: new MongoRateLimitStore(name) } : {}),
    // Dacă baza nu răspunde, nu blocăm toată aplicația.
    passOnStoreError: true,
    ...(keyGenerator ? { keyGenerator } : {}),
    handler: (_req, _res, next) => next(tooManyRequests(message)),
  });
}

const ip = (req: Request) => ipKeyGenerator(req.ip ?? "necunoscut");
const bodyEmail = (req: Request) => {
  const email = (req.body as { email?: unknown } | undefined)?.email;
  return typeof email === "string" ? email.trim().toLowerCase().slice(0, 254) : "";
};

/** Per IP: protejează împotriva încercărilor în masă de pe aceeași adresă. */
export const loginIpLimiter = createRateLimiter({
  name: "login-ip",
  windowMinutes: 15,
  max: 30,
  message: "Prea multe încercări de autentificare. Încearcă din nou peste 15 minute.",
});

/**
 * Per IP + email, doar încercările greșite. Nu blocăm contul în sine (altfel oricine
 * ar putea bloca contul altcuiva), ci doar combinația atacator + cont.
 */
export const loginAccountLimiter = createRateLimiter({
  name: "login-account",
  windowMinutes: 15,
  max: 5,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ip(req)}|${bodyEmail(req)}`,
  message: "Prea multe parole greșite pentru acest cont. Încearcă din nou peste 15 minute sau resetează parola.",
});

export const signupLimiter = createRateLimiter({ name: "signup-ip", windowMinutes: 60, max: 10 });

/** Emailurile (confirmare, resetare): per IP și per adresă, ca nimeni să nu poată bombarda o căsuță. */
const EMAIL_LIMIT_MESSAGE = "Ai cerut prea multe emailuri. Încearcă din nou peste o oră.";
export const emailIpLimiter = createRateLimiter({
  name: "email-ip",
  windowMinutes: 60,
  max: 10,
  message: EMAIL_LIMIT_MESSAGE,
});
export const emailAddressLimiter = createRateLimiter({
  name: "email-address",
  windowMinutes: 60,
  max: 5,
  keyGenerator: (req) => bodyEmail(req) || ip(req),
  message: EMAIL_LIMIT_MESSAGE,
});

/** Încercări de a folosi un token de resetare (ghicirea lui e oricum imposibilă practic). */
export const tokenLimiter = createRateLimiter({ name: "token-ip", windowMinutes: 15, max: 20 });

/** Schimbarea parolei din cont: per utilizator, doar încercările greșite. */
export const changePasswordLimiter = createRateLimiter({
  name: "change-password",
  windowMinutes: 15,
  max: 5,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => req.auth?.userId ?? ip(req),
  message: "Prea multe încercări. Încearcă din nou peste 15 minute.",
});

export const contactLimiter = createRateLimiter({ name: "contact-ip", windowMinutes: 60, max: 5 });
