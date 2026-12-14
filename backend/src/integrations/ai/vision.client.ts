import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm } from "node:fs/promises";
import type { BetaContentBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { validateVideoAnalysis, videoAnalysisSchema } from "../../modules/ai/ai.schema.js";
import type { VideoAnalysis, VideoBrief } from "../../modules/ai/ai.types.js";
import { VIDEO_FRAMES_ANALYSIS_SYSTEM } from "../../modules/ai/prompts.js";
import { extractFrames } from "../ffmpeg/video.js";
import { storagePath } from "../storage/storage.js";
import { type ClaudeConfig, askClaude, isTransientClaudeError } from "./claude.js";

/** Cadrele clipului ca imagini, fiecare precedat de secunda lui (Claude nu primește video sau sunet). */
export async function frameBlocks(file: string, durationSec: number, directory: string, maxFrames?: number) {
  const frames = await extractFrames(file, durationSec, directory, maxFrames);
  if (!frames.length) throw new Error("Nu s-au putut extrage cadre din clip.");
  const blocks: BetaContentBlockParam[] = [];
  for (const frame of frames) {
    blocks.push({ type: "text", text: `Cadru la secunda ${frame.second}:` });
    blocks.push({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: (await readFile(frame.file)).toString("base64") },
    });
  }
  return blocks;
}

/** Folder temporar sub storage/tmp, șters după folosire. */
export async function withTempDir<T>(work: (directory: string) => Promise<T>): Promise<T> {
  const directory = storagePath(`tmp/ai-${randomUUID()}`);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  try {
    return await work(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export async function analyzeWithClaude(
  config: ClaudeConfig, file: string, durationSec: number, requirements: VideoBrief,
): Promise<VideoAnalysis> {
  return withTempDir(async (directory) => {
    const frames = await frameBlocks(file, durationSec, directory);
    const content: BetaContentBlockParam[] = [
      ...frames,
      { type: "text", text: JSON.stringify({ durationSec: Math.round(durationSec * 10) / 10, requirements }) },
    ];
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await askClaude(config, videoAnalysisSchema, { system: VIDEO_FRAMES_ANALYSIS_SYSTEM, content, timeoutMs: 180_000 });
        return validateVideoAnalysis(result, requirements.map(({ id }) => id), durationSec);
      } catch (error) {
        // un răspuns care nu trece validarea mai primește o încercare; erorile de rețea / limită le tratează apelantul
        if (attempt === 1 || isTransientClaudeError(error)) throw error;
      }
    }
  });
}
