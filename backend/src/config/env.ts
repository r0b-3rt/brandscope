import "dotenv/config";
import { z } from "zod";

const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalString = z.preprocess(emptyToUndefined, z.string().optional());
/**
 * Chei și nume copiate în panoul găzduirii: fără spații sau rânduri noi la capete și fără ghilimele
 * puse din greșeală în jurul valorii (`"sk-ant-..."`), care altfel fac cheia „invalidă”.
 */
const pastedString = z.preprocess(
  (v) => typeof v === "string" ? emptyToUndefined(v.trim().replace(/^(["'])(.*)\1$/s, "$2").trim()) : v,
  z.string().optional(),
);

const hex32Bytes = z
  .string()
  .regex(/^[0-9a-fA-F]{64}$/, "trebuie să fie 64 de caractere hex (32 de octeți)");

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CLIENT_URL: z.url().default("http://localhost:5173"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  DATA_MODE: z.enum(["mock", "live"]).default("mock"),

  MONGO_URI: z.string().regex(/^mongodb(\+srv)?:\/\//, "trebuie să înceapă cu mongodb:// sau mongodb+srv://"),
  // Opțional până la etapa cu joburi în fundal (analiză video, rapoarte).
  REDIS_URL: z.preprocess(
    emptyToUndefined,
    z.string().regex(/^rediss?:\/\//, "trebuie să înceapă cu redis:// sau rediss://").optional(),
  ),

  JWT_SECRET: hex32Bytes,
  TOKEN_ENCRYPTION_KEY: hex32Bytes,

  SMTP_HOST: optionalString,
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: optionalString,
  SMTP_PASS: optionalString,
  /**
   * Trimitere prin API-ul Gmail (HTTPS, portul 443) în loc de SMTP. Pentru găzduiri care blochează SMTP
   * (ex. Railway pe planurile de bază). Valorile vin din Google Cloud (client OAuth) și OAuth Playground.
   */
  GMAIL_CLIENT_ID: optionalString,
  GMAIL_CLIENT_SECRET: optionalString,
  GMAIL_REFRESH_TOKEN: optionalString,
  MAIL_FROM: z.string().default("BrandScope <no-reply@brandscope.local>"),
  /** Verifică parolele noi în Have I Been Pwned (trimite doar 5 caractere din SHA-1). */
  PASSWORD_BREACH_CHECK: z.preprocess(
    (v) => (typeof v === "string" ? ["1", "true", "on", "yes"].includes(v.trim().toLowerCase()) : v),
    z.boolean().default(false),
  ),

  STORAGE_DIR: optionalString,
  /** Pagina pe care Playwright o transformă în PDF. `{id}` și `{token}` se înlocuiesc.
   *  Gol = pagina minimă servită de backend (`/api/print/reports/{id}?token={token}`). */
  PDF_PRINT_URL: optionalString,
  /** Chromium folosit pentru PDF. Gol = căutat automat (Playwright, apoi sistem). */
  PLAYWRIGHT_CHROMIUM_PATH: optionalString,
  /** Gemini (aistudio.google.com): analiza clipurilor (vede și aude clipul) și textele. */
  GEMINI_API_KEY: pastedString,
  GEMINI_MODEL: pastedString,
  /** Model pentru texte (ciorne, narațiuni). Gol = același cu GEMINI_MODEL. */
  GEMINI_TEXT_MODEL: pastedString,
  /** Cheia Claude (console.anthropic.com). Gol = AI oprit, doar rezultatele de exemplu. */
  ANTHROPIC_API_KEY: pastedString,
  /** Modelul Claude: editarea video cerută de brand; rezervă pentru analiză și texte când Gemini lipsește sau pică. */
  CLAUDE_MODEL: z.preprocess((v) => typeof v === "string" ? emptyToUndefined(v.trim()) : v, z.string().default("claude-opus-5-5")),
  /** Cât „gândește” modelul: low, medium, high, xhigh, max. */
  CLAUDE_EFFORT: z.preprocess(
    (v) => typeof v === "string" ? emptyToUndefined(v.trim().toLowerCase()) : v,
    z.enum(["low", "medium", "high", "xhigh", "max"]).default("medium"),
  ),

  TIKTOK_CLIENT_KEY: optionalString,
  TIKTOK_CLIENT_SECRET: optionalString,
  TIKTOK_REDIRECT_URI: z.preprocess(emptyToUndefined, z.url().optional()),

  YOUTUBE_API_KEY: optionalString,
});

export type Env = z.infer<typeof envSchema>;

export class EnvError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Configurație invalidă în backend/.env:\n${issues.map((i) => `  - ${i}`).join("\n")}`);
    this.name = "EnvError";
  }
}

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new EnvError(
      result.error.issues.map((issue) => `${issue.path.join(".") || "(rădăcină)"}: ${issue.message}`),
    );
  }
  const env = result.data;
  if (env.NODE_ENV === "production" && env.JWT_SECRET === env.TOKEN_ENCRYPTION_KEY) {
    throw new EnvError(["JWT_SECRET și TOKEN_ENCRYPTION_KEY trebuie să fie diferite"]);
  }
  // În producție emailurile (confirmare, resetare parolă) trebuie să plece de-adevăratelea,
  // altfel linkurile ar ajunge în loguri.
  const gmailApi = env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET && env.GMAIL_REFRESH_TOKEN;
  if (env.NODE_ENV === "production" && !env.SMTP_HOST && !gmailApi) {
    throw new EnvError([
      "în producție e nevoie de SMTP_HOST sau de GMAIL_CLIENT_ID + GMAIL_CLIENT_SECRET + GMAIL_REFRESH_TOKEN (emailurile de confirmare și resetare)",
    ]);
  }
  return env;
}

function loadEnv(): Env {
  try {
    return parseEnv(process.env);
  } catch (err) {
    // La pornire afișăm doar lista clară de probleme, fără stack trace.
    if (err instanceof EnvError && process.env.NODE_ENV !== "test") {
      console.error(err.message);
      process.exit(1);
    }
    throw err;
  }
}

export const env: Env = loadEnv();
export const isProduction = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";
