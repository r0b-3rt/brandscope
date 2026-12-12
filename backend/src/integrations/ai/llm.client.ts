import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";

const numbersIn = (text: string) => text.match(/\p{N}+(?:[.,]\p{N}+)*/gu) ?? [];

export async function generateGroundedText<T extends z.ZodType>(
  schema: T, instruction: string, context: object, stringsFrom: (result: z.output<T>) => string[],
): Promise<z.output<T> | null> {
  const { DATA_MODE, GEMINI_API_KEY: apiKey, GEMINI_MODEL: model } = env;
  if (DATA_MODE !== "live" || !apiKey || !model) return null;
  const input = JSON.stringify(context);
  const knownNumbers = new Set(numbersIn(input));
  const client = new GoogleGenAI({ apiKey, httpOptions: { timeout: 20_000 } });

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await client.models.generateContent({
        model,
        contents: input,
        config: {
          systemInstruction: instruction,
          responseMimeType: "application/json",
          responseJsonSchema: z.toJSONSchema(schema),
          temperature: 0.3,
        },
      });
      const parsed = schema.parse(JSON.parse(result.text ?? ""));
      if (stringsFrom(parsed).some((text) => numbersIn(text).some((value) => !knownNumbers.has(value)))) continue;
      return parsed;
    } catch (error) {
      if (attempt === 1) logger.warn({ errorType: (error as Error).name }, "Generarea textului Gemini a eșuat.");
    }
  }
  return null;
}
