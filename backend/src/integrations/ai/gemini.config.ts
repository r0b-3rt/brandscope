import { env } from "../../config/env.js";

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

/**
 * AI-ul e pornit când există cheia și modelul, independent de `DATA_MODE`
 * (care decide doar ce date de exemplu se afișează). Citit la fiecare apel, ca testele să-l poată schimba.
 *
 * - `video`: analiza clipurilor, în fundal; contează precizia, nu viteza (`GEMINI_MODEL`).
 * - `text`: ciorne de mesaje, narațiunea rapoartelor, recomandări; utilizatorul așteaptă pe ecran,
 *   deci poate folosi un model mai rapid (`GEMINI_TEXT_MODEL`, implicit același cu `GEMINI_MODEL`).
 */
export function geminiConfig(task: "video" | "text" = "video"): GeminiConfig | null {
  const { GEMINI_API_KEY: apiKey, GEMINI_MODEL: videoModel, GEMINI_TEXT_MODEL: textModel } = env;
  const model = task === "text" ? textModel || videoModel : videoModel;
  return apiKey && model ? { apiKey, model } : null;
}
