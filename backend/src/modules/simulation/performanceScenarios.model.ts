import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";

/**
 * Scenarii de performanță pentru postări, cât timp nu există date reale de la TikTok / Instagram
 * (modul `DATA_MODE=mock`). Fiecare postare primește un scenariu la „Am postat”, iar cifrele ei
 * (vizualizări, interacțiuni, click-uri, folosiri de cod) cresc în timp după el.
 */
const performanceScenarioSchema = new Schema(
  {
    /** Id stabil, ex. „viral”. */
    key: { type: String, required: true, unique: true, trim: true, maxlength: 40 },
    /** Ce vede utilizatorul în raport, ex. „A explodat”. */
    label: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    /** Vizualizările după 7 zile, ca multiplu al țintei din contract (1 = exact ținta). */
    reachFactor: { type: Number, required: true, min: 0.05, max: 20 },
    /** Cât de repede crește: în câte ore se atinge ~63% din vizualizări (mic = exploziv, mare = lent). */
    growthHours: { type: Number, required: true, min: 1, max: 400 },
    /** Ratele de interacțiune, ca parte din vizualizări (0,06 = 6%). */
    likeRate: { type: Number, required: true, min: 0, max: 1 },
    commentRate: { type: Number, required: true, min: 0, max: 1 },
    shareRate: { type: Number, required: true, min: 0, max: 1 },
    saveRate: { type: Number, required: true, min: 0, max: 1 },
    /** Procentul de comentarii pozitive (0–1). */
    sentimentPositive: { type: Number, required: true, min: 0, max: 1 },
    /** Click-uri pe linkul scurt, ca parte din vizualizări. */
    clickRate: { type: Number, required: true, min: 0, max: 1 },
    /** Folosiri ale codului de reducere, ca parte din click-uri. */
    codeConversion: { type: Number, required: true, min: 0, max: 1 },
    /** Cât de des e ales față de celelalte (0 = niciodată). */
    weight: { type: Number, required: true, min: 0, default: 1 },
  },
  { collection: "performanceScenarios", timestamps: true },
);

export type PerformanceScenario = InferSchemaType<typeof performanceScenarioSchema>;
export type PerformanceScenarioDocument = HydratedDocument<PerformanceScenario>;
export const PerformanceScenarioModel = model("PerformanceScenario", performanceScenarioSchema);
