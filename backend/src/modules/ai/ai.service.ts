import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { geminiConfig } from "../../integrations/ai/gemini.config.js";
import { setTimeout as wait } from "node:timers/promises";
import { analyzeWithGemini, geminiErrorStatus, geminiFailureMessage, isTransientGeminiError } from "../../integrations/ai/vision.client.js";
import { storagePath, videoHash } from "../../integrations/storage/storage.js";
import { validateVideoAnalysis } from "./ai.schema.js";
import type { VideoAnalysis, VideoBrief } from "./ai.types.js";

type FixtureKind = "mock" | "saved";

export function videoBriefKey(requirements: VideoBrief): string {
  const brief = [...requirements].sort((a, b) => a.id.localeCompare(b.id))
    .map(({ id, type, text }) => [id, type, text]);
  return createHash("sha256").update(JSON.stringify(brief)).digest("hex");
}

function fixturePath(kind: FixtureKind, hash: string, requirements: VideoBrief) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error("Hash video invalid.");
  return storagePath(`demo/${kind}/${hash}-${videoBriefKey(requirements)}.json`);
}

async function readAnalysis(kind: FixtureKind, hash: string, requirements: VideoBrief, durationSec: number) {
  try {
    const file = await readFile(fixturePath(kind, hash, requirements), "utf8");
    return validateVideoAnalysis(JSON.parse(file), requirements.map(({ id }) => id), durationSec);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      logger.warn({ kind }, "Rezultatul video local nu a trecut validarea.");
    }
    return null;
  }
}

export async function writeAnalysis(kind: FixtureKind, hash: string, requirements: VideoBrief, data: VideoAnalysis) {
  await mkdir(storagePath(`demo/${kind}`), { recursive: true, mode: 0o700 });
  const file = fixturePath(kind, hash, requirements);
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, JSON.stringify(data), { mode: 0o600 });
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }
}

export async function analyzePreparedVideo(
  file: string, hash: string, durationSec: number, requirements: VideoBrief,
): Promise<{
  source: "AI" | "MOCK" | "SAVED"; model: string | null; result: VideoAnalysis;
} | {
  source: "TEMPLATE"; model: null; result: null; error: string;
}> {
  const gemini = geminiConfig();
  // Fără cheie Gemini: doar rezultatele de exemplu (modul demo).
  if (!gemini) {
    const mock = env.DATA_MODE === "mock" ? await readAnalysis("mock", hash, requirements, durationSec) : null;
    if (mock) return { source: "MOCK", model: null, result: mock };
    return {
      source: "TEMPLATE", model: null, result: null,
      error: env.DATA_MODE === "mock"
        ? "Modul demo are analiză doar pentru clipurile și briefurile de exemplu."
        : "Analiza Gemini nu este configurată.",
    };
  }

  let result: VideoAnalysis;
  try {
    // O eroare trecătoare (limită, server ocupat) la orice pas, inclusiv la urcarea fișierului: încă o încercare după o pauză.
    result = await analyzeWithGemini(gemini, file, durationSec, requirements).catch(async (error: unknown) => {
      if (!isTransientGeminiError(error)) throw error;
      logger.info({ status: geminiErrorStatus(error) }, "Gemini ocupat; reîncerc analiza.");
      await wait(env.NODE_ENV === "test" ? 0 : 20_000);
      return analyzeWithGemini(gemini, file, durationSec, requirements);
    });
  } catch (error) {
    logger.warn({ errorType: (error as Error).name, status: geminiErrorStatus(error), error: (error as Error).message?.slice(0, 500) }, "Analiza Gemini a eșuat.");
    // Plasa de siguranță: ultimul rezultat Gemini bun pentru același clip și brief, apoi exemplul din modul demo.
    const saved = await readAnalysis("saved", hash, requirements, durationSec);
    if (saved) return { source: "SAVED", model: null, result: saved };
    const mock = env.DATA_MODE === "mock" ? await readAnalysis("mock", hash, requirements, durationSec) : null;
    if (mock) return { source: "MOCK", model: null, result: mock };
    return { source: "TEMPLATE", model: null, result: null, error: geminiFailureMessage(error) };
  }
  const { model } = gemini;

  try {
    const demoHashes = await Promise.all(["v1.mp4", "v2.mp4"].map((name) =>
      videoHash(storagePath(`demo/${name}`)).catch(() => null)));
    if (demoHashes.includes(hash)) await writeAnalysis("saved", hash, requirements, result);
  } catch {
    logger.warn("Analiza pentru clipul demo nu a putut fi salvată local.");
  }
  return { source: "AI", model, result };
}
