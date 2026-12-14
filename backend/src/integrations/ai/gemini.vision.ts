import { setTimeout as delay } from "node:timers/promises";
import { GoogleGenAI, createPartFromUri, createUserContent } from "@google/genai";
import { z } from "zod";
import { logger } from "../../config/logger.js";
import { validateVideoAnalysis, videoAnalysisSchema } from "../../modules/ai/ai.schema.js";
import type { VideoAnalysis, VideoBrief } from "../../modules/ai/ai.types.js";
import { VIDEO_ANALYSIS_SYSTEM } from "../../modules/ai/prompts.js";

export async function analyzeWithGemini(
  config: { apiKey: string; model: string }, file: string, durationSec: number, requirements: VideoBrief,
): Promise<VideoAnalysis> {
  const client = new GoogleGenAI({ apiKey: config.apiKey, httpOptions: { timeout: 90_000 } });
  let fileName: string | undefined;
  try {
    let remote = await client.files.upload({ file, config: { mimeType: "video/mp4" } });
    fileName = remote.name;
    if (!fileName) throw new Error("Fișierul Gemini nu are identificator.");

    const deadline = Date.now() + 90_000;
    while ((!remote.state || remote.state === "PROCESSING" || remote.state === "STATE_UNSPECIFIED") && Date.now() < deadline) {
      await delay(2000);
      remote = await client.files.get({ name: fileName });
    }
    if (remote.state !== "ACTIVE" || !remote.uri || !remote.mimeType) {
      throw new Error("Fișierul Gemini nu este disponibil pentru analiză.");
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await client.models.generateContent({
          model: config.model,
          contents: createUserContent([
            createPartFromUri(remote.uri, remote.mimeType),
            JSON.stringify({ durationSec, requirements }),
          ]),
          config: {
            systemInstruction: VIDEO_ANALYSIS_SYSTEM,
            responseMimeType: "application/json",
            responseJsonSchema: z.toJSONSchema(videoAnalysisSchema),
            temperature: 0.1,
          },
        });
        return validateVideoAnalysis(JSON.parse(response.text ?? ""), requirements.map(({ id }) => id), durationSec);
      } catch (error) {
        if (attempt === 1) throw error;
        // limită depășită sau server ocupat: mai așteptăm puțin înainte de a doua încercare
        if (isTransientGeminiError(error)) await delay(8000);
      }
    }
    throw new Error("Analiza Gemini nu este disponibilă.");
  } finally {
    if (fileName) {
      await client.files.delete({ name: fileName, config: { httpOptions: { timeout: 5000 } } }).catch(() => {
        logger.warn("Ștergerea fișierului Gemini nu a putut fi confirmată.");
      });
    }
  }
}

/** Status HTTP al unei erori Gemini (SDK-ul pune `status`; altfel îl căutăm în mesaj). */
export function geminiErrorStatus(error: unknown): number | null {
  const status = (error as { status?: unknown })?.status;
  if (typeof status === "number") return status;
  const match = /\b(400|401|403|404|429|500|503)\b/.exec(String((error as Error)?.message ?? ""));
  return match ? Number(match[1]) : null;
}

export function isTransientGeminiError(error: unknown): boolean {
  const status = geminiErrorStatus(error);
  return status === 429 || status === 500 || status === 503 || /RESOURCE_EXHAUSTED|UNAVAILABLE|overloaded/i.test(String((error as Error)?.message ?? ""));
}

/** Motivul scurt primit de la Google (fără date sensibile: Google nu pune cheia în mesaj). */
function googleReason(error: unknown): string {
  const raw = String((error as Error)?.message ?? "");
  let reason = raw;
  try {
    const parsed = JSON.parse(raw.slice(raw.indexOf("{"))) as { error?: { message?: string; status?: string } };
    reason = [parsed.error?.status, parsed.error?.message].filter(Boolean).join(": ") || raw;
  } catch { /* mesaj simplu, nu JSON */ }
  reason = reason.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[cheie]").replace(/\s+/g, " ").trim();
  return reason.length > 160 ? `${reason.slice(0, 157)}…` : reason;
}

/** Mesajul pentru utilizator, după cauza erorii Gemini, cu motivul exact de la Google între paranteze. */
export function geminiFailureMessage(error: unknown): string {
  const status = geminiErrorStatus(error);
  const text = String((error as Error)?.message ?? "");
  const why = googleReason(error);
  const tail = why ? ` (Google: ${status ? `${status} ` : ""}${why})` : "";
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(text)) {
    return `Limita gratuită a AI-ului (Gemini) a fost atinsă pentru moment. Urcă din nou același clip peste câteva minute.${tail}`;
  }
  if (status === 404 || /not found|is not supported/i.test(text)) return `Modelul AI setat pe server (GEMINI_MODEL) nu există.${tail}`;
  if (/API_KEY_INVALID|API key not valid|API key expired/i.test(text) || status === 401) {
    return `Google nu acceptă cheia AI (GEMINI_API_KEY) de pe server.${tail}`;
  }
  if (status === 403) return `Google a refuzat accesul la AI de pe acest server.${tail}`;
  if (status === 500 || status === 503 || /UNAVAILABLE|overloaded/i.test(text)) return `Serverele AI sunt ocupate acum. Urcă din nou același clip peste un minut.${tail}`;
  return `Gemini nu a returnat o analiză validă. Urcă din nou același clip ca să reîncerci.${tail}`;
}
