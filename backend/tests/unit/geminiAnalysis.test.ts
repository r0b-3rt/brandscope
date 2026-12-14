import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { validateVideoAnalysis } from "../../src/modules/ai/ai.schema.js";
import { env } from "../../src/config/env.js";
import { storagePath, videoHash } from "../../src/integrations/storage/storage.js";
import { analyzePreparedVideo } from "../../src/modules/ai/ai.service.js";
import { analyzeWithGemini } from "../../src/integrations/ai/gemini.vision.js";

const gemini = vi.hoisted(() => ({
  upload: vi.fn(),
  get: vi.fn(),
  delete: vi.fn(),
  generateContent: vi.fn(),
}));

const claude = vi.hoisted(() => ({ askClaude: vi.fn(), frame: "" }));
vi.mock("../../src/integrations/ai/claude.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../src/integrations/ai/claude.js")>(),
  askClaude: claude.askClaude,
}));
vi.mock("../../src/integrations/ffmpeg/video.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../src/integrations/ffmpeg/video.js")>(),
  extractFrames: async () => [{ second: 0, file: claude.frame }],
}));

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  return {
    ...actual,
    GoogleGenAI: class {
      files = { upload: gemini.upload, get: gemini.get, delete: gemini.delete };
      models = { generateContent: gemini.generateContent };
    },
  };
});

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

describe("clientul Gemini", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    gemini.upload.mockResolvedValue({
      name: "files/test", uri: "https://example.test/video", mimeType: "video/mp4", state: "ACTIVE",
    });
    gemini.delete.mockResolvedValue({});
  });

  it("reîncearcă răspunsul invalid o dată și șterge fișierul remote", async () => {
    gemini.generateContent.mockResolvedValueOnce({ text: "JSON invalid" })
      .mockResolvedValueOnce({ text: JSON.stringify(valid) });
    await expect(analyzeWithGemini({ apiKey: "test", model: "test" }, "/tmp/preview.mp4", 3, brief)).resolves.toEqual(valid);
    expect(gemini.upload).toHaveBeenCalledOnce();
    expect(gemini.generateContent).toHaveBeenCalledTimes(2);
    expect(gemini.generateContent.mock.calls[0]?.[0]).toMatchObject({
      contents: { parts: [{ fileData: { fileUri: "https://example.test/video" } }, { text: JSON.stringify({ durationSec: 3, requirements: brief }) }] },
      config: { responseMimeType: "application/json", systemInstruction: expect.stringContaining("date neverificate") },
    });
    expect(gemini.delete).toHaveBeenCalledWith(expect.objectContaining({ name: "files/test" }));
  });

  it("returnează eroare după două răspunsuri invalide și curăță fișierul", async () => {
    gemini.generateContent.mockResolvedValue({ text: JSON.stringify({ ...valid, requirements: [] }) });
    await expect(analyzeWithGemini({ apiKey: "test", model: "test" }, "/tmp/preview.mp4", 3, brief)).rejects.toThrow();
    expect(gemini.generateContent).toHaveBeenCalledTimes(2);
    expect(gemini.delete).toHaveBeenCalledOnce();
  });

  it("salvează analiza validă a unui demo și o reutilizează doar după un eșec live, cu același brief", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "brandscope-video-cache-"));
    const previous = {
      STORAGE_DIR: env.STORAGE_DIR,
      DATA_MODE: env.DATA_MODE,
      GEMINI_API_KEY: env.GEMINI_API_KEY,
      GEMINI_MODEL: env.GEMINI_MODEL,
    };
    Object.assign(env, { STORAGE_DIR: directory, DATA_MODE: "live", GEMINI_API_KEY: "test", GEMINI_MODEL: "test" });
    try {
      await mkdir(storagePath("demo"));
      const file = storagePath("demo/v1.mp4");
      await writeFile(file, "Conținut folosit pentru verificarea hashului.");
      const hash = await videoHash(file);
      gemini.generateContent.mockResolvedValue({ text: JSON.stringify(valid) });
      await expect(analyzePreparedVideo(file, hash, 3, brief)).resolves.toMatchObject({ source: "AI", result: valid });

      gemini.generateContent.mockRejectedValue(new Error("Eroare simulată"));
      await expect(analyzePreparedVideo(file, hash, 3, brief)).resolves.toMatchObject({ source: "SAVED", result: valid });
      const editedBrief = [{ ...brief[0]!, text: "Arată un alt cod." }];
      await expect(analyzePreparedVideo(file, hash, 3, editedBrief)).resolves.toMatchObject({ source: "TEMPLATE", result: null });
      // AI-ul nu depinde de DATA_MODE: cu cheie, și în modul demo răspunde Gemini.
      env.DATA_MODE = "mock";
      gemini.generateContent.mockResolvedValue({ text: JSON.stringify(valid) });
      await expect(analyzePreparedVideo(file, hash, 3, brief)).resolves.toMatchObject({ source: "AI", result: valid });
      // Fără cheie și fără exemplu salvat pentru clip: șablon.
      Object.assign(env, { GEMINI_API_KEY: undefined, GEMINI_MODEL: undefined });
      await expect(analyzePreparedVideo(file, hash, 3, brief)).resolves.toMatchObject({ source: "TEMPLATE", result: null });
    } finally {
      Object.assign(env, previous);
      await rm(directory, { recursive: true, force: true });
    }
  });

});

describe("Gemini întâi, Claude ca rezervă", () => {
  it("când Gemini pică, analiza o face Claude pe cadre", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "brandscope-fallback-"));
    claude.frame = path.join(directory, "frame-001.jpg");
    await writeFile(claude.frame, "jpeg");
    const previous = { DATA_MODE: env.DATA_MODE, GEMINI_API_KEY: env.GEMINI_API_KEY, GEMINI_MODEL: env.GEMINI_MODEL, ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY };
    Object.assign(env, { DATA_MODE: "live", GEMINI_API_KEY: "test", GEMINI_MODEL: "gemini-test", ANTHROPIC_API_KEY: "test" });
    try {
      gemini.upload.mockResolvedValue({ name: "files/test", uri: "https://example.test/video", mimeType: "video/mp4", state: "ACTIVE" });
      gemini.delete.mockResolvedValue({});
      gemini.generateContent.mockResolvedValue({ text: "JSON invalid" });
      claude.askClaude.mockResolvedValue(valid);
      await expect(analyzePreparedVideo("/tmp/preview.mp4", "a".repeat(64), 3, brief))
        .resolves.toMatchObject({ source: "AI", model: "claude-opus-5-5", result: valid });
      expect(gemini.generateContent).toHaveBeenCalled();
      expect(claude.askClaude).toHaveBeenCalledOnce();
    } finally {
      Object.assign(env, previous);
      await rm(directory, { recursive: true, force: true });
    }
  });
});

describe("erorile Gemini, pe înțelesul utilizatorului", async () => {
  const { geminiFailureMessage, isTransientGeminiError } = await import("../../src/integrations/ai/gemini.vision.js");
  it("limită, model greșit, cheie greșită, server ocupat", () => {
    expect(geminiFailureMessage({ status: 429, message: "RESOURCE_EXHAUSTED" })).toMatch(/Limita gratuită/);
    expect(geminiFailureMessage({ status: 404, message: "models/gemini-x is not found" })).toMatch(/GEMINI_MODEL/);
    expect(geminiFailureMessage(new Error("API key not valid. Please pass a valid API key."))).toMatch(/GEMINI_API_KEY/);
    // motivul de la Google apare, fără cheie
    const denied = geminiFailureMessage({ status: 403, message: '{"error":{"code":403,"message":"Requests from this IP AIzaSyD-abcdefghijklmnopqrstuvwxyz12 are blocked.","status":"PERMISSION_DENIED"}}' });
    expect(denied).toMatch(/refuzat accesul.*PERMISSION_DENIED: Requests from this IP \[cheie\] are blocked/);
    expect(denied).not.toContain("AIza");
    expect(geminiFailureMessage({ status: 503, message: "The model is overloaded" })).toMatch(/ocupate/);
    expect(geminiFailureMessage(new Error("JSON invalid"))).toMatch(/nu a returnat/);
    expect(isTransientGeminiError({ status: 429 })).toBe(true);
    expect(isTransientGeminiError({ status: 404 })).toBe(false);
  });
});
