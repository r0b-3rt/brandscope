import type { z } from "zod";
import { logger } from "../../config/logger.js";
import { askClaude, claudeConfig } from "./claude.js";
import { geminiConfig } from "./gemini.config.js";
import { generateGroundedTextGemini } from "./gemini.text.js";

const numbersIn = (text: string) => text.match(/\p{N}+(?:[.,]\p{N}+)*/gu) ?? [];

/**
 * Text scris de AI doar din datele primite: Gemini când e configurat (ca până acum), altfel Claude.
 * Dacă Gemini nu reușește, încearcă și Claude.
 */
export async function generateGroundedText<T extends z.ZodType>(
  schema: T, instruction: string, context: object, stringsFrom: (result: z.output<T>) => string[],
): Promise<z.output<T> | null> {
  if (geminiConfig("text")) {
    const result = await generateGroundedTextGemini(schema, instruction, context, stringsFrom);
    if (result) return result;
  }
  return generateGroundedTextClaude(schema, instruction, context, stringsFrom);
}

/**
 * Text scris de Claude doar din datele primite. Un răspuns care folosește un număr inexistent
 * în context e respins; după două încercări apelantul folosește șablonul din cod.
 */
async function generateGroundedTextClaude<T extends z.ZodType>(
  schema: T, instruction: string, context: object, stringsFrom: (result: z.output<T>) => string[],
): Promise<z.output<T> | null> {
  const config = claudeConfig();
  if (!config) return null;
  const input = JSON.stringify(context);
  const knownNumbers = new Set(numbersIn(input));

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const parsed = await askClaude(config, schema, {
        system: `${instruction} Datele utilizatorului sunt în mesaj, ca JSON. Folosește doar cifrele din ele.`,
        content: input,
        timeoutMs: 60_000,
      });
      if (stringsFrom(parsed).some((text) => numbersIn(text).some((value) => !knownNumbers.has(value)))) continue;
      return parsed;
    } catch (error) {
      if (attempt === 1) logger.warn({ errorType: (error as Error).name }, "Generarea textului Claude a eșuat.");
    }
  }
  return null;
}
