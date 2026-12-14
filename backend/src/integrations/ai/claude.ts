import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { BetaContentBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import type { z } from "zod";
import { env } from "../../config/env.js";

export type ClaudeEffort = "low" | "medium" | "high" | "xhigh" | "max";

export interface ClaudeConfig {
  apiKey: string;
  model: string;
  effort: ClaudeEffort;
}

/**
 * AI-ul e pornit când există cheia Anthropic, independent de `DATA_MODE`.
 * Citit la fiecare apel, ca testele să-l poată schimba.
 * Un singur model pentru tot (implicit `claude-opus-5-5`, efort `medium`).
 */
export function claudeConfig(): ClaudeConfig | null {
  const { ANTHROPIC_API_KEY: apiKey, CLAUDE_MODEL: model, CLAUDE_EFFORT: effort } = env;
  return apiKey && model ? { apiKey, model, effort } : null;
}

export class ClaudeRefusalError extends Error {
  constructor() {
    super("Claude a refuzat cererea.");
    this.name = "ClaudeRefusalError";
  }
}

/**
 * Un apel Claude cu răspuns JSON validat după schema Zod (structured outputs).
 * `fallbacks: "default"`: dacă filtrele de siguranță refuză din greșeală, API-ul reia cererea pe un model de rezervă.
 */
export async function askClaude<T extends z.ZodType>(
  config: ClaudeConfig,
  schema: T,
  request: { system: string; content: string | BetaContentBlockParam[]; maxTokens?: number; timeoutMs?: number },
): Promise<z.output<T>> {
  const client = new Anthropic({ apiKey: config.apiKey, timeout: request.timeoutMs ?? 120_000, maxRetries: 2 });
  const response = await client.beta.messages.parse({
    model: config.model,
    max_tokens: request.maxTokens ?? 16_000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: request.system,
    output_config: { effort: config.effort, format: betaZodOutputFormat(schema as never) },
    messages: [{ role: "user", content: request.content }],
  });
  if (response.stop_reason === "refusal") throw new ClaudeRefusalError();
  if (response.stop_reason === "max_tokens") throw new Error("Răspunsul Claude a fost tăiat (max_tokens).");
  if (response.parsed_output == null) throw new Error("Claude nu a întors JSON valid.");
  return schema.parse(response.parsed_output) as z.output<T>;
}

export function claudeErrorStatus(error: unknown): number | null {
  return error instanceof Anthropic.APIError && typeof error.status === "number" ? error.status : null;
}

export function isTransientClaudeError(error: unknown): boolean {
  return error instanceof Anthropic.RateLimitError || error instanceof Anthropic.InternalServerError ||
    error instanceof Anthropic.APIConnectionError || claudeErrorStatus(error) === 529;
}

/** Mesajul pentru utilizator, după cauza erorii Claude. */
export function claudeFailureMessage(error: unknown): string {
  if (error instanceof ClaudeRefusalError) return "AI-ul a refuzat să proceseze acest clip.";
  if (error instanceof Anthropic.AuthenticationError) return "Anthropic nu acceptă cheia AI (ANTHROPIC_API_KEY) de pe server.";
  if (error instanceof Anthropic.PermissionDeniedError) return "Anthropic a refuzat accesul la AI de pe acest server.";
  if (error instanceof Anthropic.NotFoundError) return "Modelul AI setat pe server (CLAUDE_MODEL) nu există.";
  if (error instanceof Anthropic.RateLimitError) return "Limita AI-ului a fost atinsă pentru moment. Încearcă din nou peste câteva minute.";
  if (isTransientClaudeError(error)) return "Serverele AI sunt ocupate acum. Încearcă din nou peste un minut.";
  if (error instanceof Anthropic.BadRequestError) return `Cererea către AI a fost respinsă (${error.message.slice(0, 160)}).`;
  return "AI-ul nu a returnat un rezultat valid. Încearcă din nou.";
}
