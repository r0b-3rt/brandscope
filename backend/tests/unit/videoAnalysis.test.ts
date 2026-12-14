import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { validateVideoAnalysis } from "../../src/modules/ai/ai.schema.js";
import { env } from "../../src/config/env.js";
import { storagePath, videoHash } from "../../src/integrations/storage/storage.js";
import { analyzePreparedVideo } from "../../src/modules/ai/ai.service.js";
import { analyzeWithClaude } from "../../src/integrations/ai/vision.client.js";

const claude = vi.hoisted(() => ({ askClaude: vi.fn(), frame: "" }));

vi.mock("../../src/integrations/ai/claude.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../src/integrations/ai/claude.js")>(),
  askClaude: claude.askClaude,
}));
// Claude primește cadre, nu video: în teste un singur cadru, fără FFmpeg.
vi.mock("../../src/integrations/ffmpeg/video.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../src/integrations/ffmpeg/video.js")>(),
  extractFrames: async () => [{ second: 0, file: claude.frame }],
}));

const brief = [{ id: "cod", type: "DISCOUNT_CODE" as const, text: "Arată codul de reducere." }];
const valid = {
  requirements: [{ requirementId: "cod", passed: true, second: 2, evidence: "Codul apare pe ecran." }],
  highlights: [{ second: 2.5, text: "Apare codul." }],
  summary: "Cerința este respectată.",
};

describe("validare analiză video", () => {
  it("cere exact cerințele brief-ului și acceptă secunde între 0 și durata clipului", () => {
    expect(validateVideoAnalysis(valid, ["cod"], 3)).toEqual(valid);
    expect(() => validateVideoAnalysis({ ...valid, requirements: [] }, ["cod"], 3)).toThrow();
    expect(() => validateVideoAnalysis({ ...valid, requirements: [...valid.requirements, ...valid.requirements] }, ["cod"], 3)).toThrow();
    expect(() => validateVideoAnalysis(valid, ["alta-cerinta"], 3)).toThrow();
    expect(() => validateVideoAnalysis(valid, ["cod"], 1)).toThrow();
    const [item] = valid.requirements;
    expect(() => validateVideoAnalysis({ ...valid, requirements: [{ ...item, second: null }] }, ["cod"], 3)).toThrow();
    expect(() => validateVideoAnalysis({ ...valid, requirements: [{ ...item, passed: false }] }, ["cod"], 3)).toThrow();
    expect(() => validateVideoAnalysis({ ...valid, highlights: [{ second: 3.1, text: "Final" }] }, ["cod"], 3)).toThrow();
  });
});

describe("clientul Claude", () => {
  const config = { apiKey: "test", model: "claude-opus-5-5", effort: "medium" as const };
  beforeEach(async () => {
    vi.resetAllMocks();
    const directory = await mkdtemp(path.join(tmpdir(), "brandscope-frame-"));
    claude.frame = path.join(directory, "frame-001.jpg");
    await writeFile(claude.frame, "jpeg");
  });

  it("trimite cadrele cu secunda lor și reîncearcă o dată un răspuns invalid", async () => {
    claude.askClaude.mockResolvedValueOnce({ ...valid, requirements: [] }).mockResolvedValueOnce(valid);
    await expect(analyzeWithClaude(config, "/tmp/preview.mp4", 3, brief)).resolves.toEqual(valid);
    expect(claude.askClaude).toHaveBeenCalledTimes(2);
    const request = claude.askClaude.mock.calls[0]?.[2];
    expect(request.system).toContain("date neverificate");
    expect(request.content).toEqual([
      { type: "text", text: "Cadru la secunda 0:" },
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: Buffer.from("jpeg").toString("base64") } },
      { type: "text", text: JSON.stringify({ durationSec: 3, requirements: brief }) },
    ]);
  });

  it("returnează eroare după două răspunsuri invalide", async () => {
    claude.askClaude.mockResolvedValue({ ...valid, requirements: [] });
    await expect(analyzeWithClaude(config, "/tmp/preview.mp4", 3, brief)).rejects.toThrow();
    expect(claude.askClaude).toHaveBeenCalledTimes(2);
  });

  it("salvează analiza validă a unui demo și o reutilizează doar după un eșec live, cu același brief", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "brandscope-video-cache-"));
    const previous = {
      STORAGE_DIR: env.STORAGE_DIR,
      DATA_MODE: env.DATA_MODE,
      ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY,
    };
    Object.assign(env, { STORAGE_DIR: directory, DATA_MODE: "live", ANTHROPIC_API_KEY: "test" });
    try {
      await mkdir(storagePath("demo"));
      const file = storagePath("demo/v1.mp4");
      await writeFile(file, "Conținut folosit pentru verificarea hashului.");
      const hash = await videoHash(file);
      claude.askClaude.mockResolvedValue(valid);
      await expect(analyzePreparedVideo(file, hash, 3, brief)).resolves.toMatchObject({ source: "AI", result: valid });

      claude.askClaude.mockRejectedValue(new Error("Eroare simulată"));
      await expect(analyzePreparedVideo(file, hash, 3, brief)).resolves.toMatchObject({ source: "SAVED", result: valid });
      const editedBrief = [{ ...brief[0]!, text: "Arată un alt cod." }];
      await expect(analyzePreparedVideo(file, hash, 3, editedBrief)).resolves.toMatchObject({ source: "TEMPLATE", result: null });
      // AI-ul nu depinde de DATA_MODE: cu cheie, și în modul demo răspunde Claude.
      env.DATA_MODE = "mock";
      claude.askClaude.mockResolvedValue(valid);
      await expect(analyzePreparedVideo(file, hash, 3, brief)).resolves.toMatchObject({ source: "AI", result: valid });
      // Fără cheie și fără exemplu salvat pentru clip: șablon.
      Object.assign(env, { ANTHROPIC_API_KEY: undefined });
      await expect(analyzePreparedVideo(file, hash, 3, brief)).resolves.toMatchObject({ source: "TEMPLATE", result: null });
    } finally {
      Object.assign(env, previous);
      await rm(directory, { recursive: true, force: true });
    }
  });

});

describe("erorile Claude, pe înțelesul utilizatorului", async () => {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const { claudeFailureMessage, isTransientClaudeError, ClaudeRefusalError } = await import("../../src/integrations/ai/claude.js");
  const apiError = (status: number) => Anthropic.APIError.generate(status, { error: { message: "x" } }, "x", new Headers());
  it("limită, model greșit, cheie greșită, server ocupat, refuz", () => {
    expect(claudeFailureMessage(apiError(429))).toMatch(/Limita/);
    expect(claudeFailureMessage(apiError(404))).toMatch(/CLAUDE_MODEL/);
    expect(claudeFailureMessage(apiError(401))).toMatch(/ANTHROPIC_API_KEY/);
    expect(claudeFailureMessage(apiError(529))).toMatch(/ocupate/);
    expect(claudeFailureMessage(new ClaudeRefusalError())).toMatch(/refuzat/);
    expect(claudeFailureMessage(new Error("JSON invalid"))).toMatch(/nu a returnat/);
    expect(isTransientClaudeError(apiError(429))).toBe(true);
    expect(isTransientClaudeError(apiError(404))).toBe(false);
  });
});
