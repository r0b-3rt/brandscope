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
