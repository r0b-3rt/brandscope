import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { env } from "../../src/config/env.js";
import { generateGroundedText } from "../../src/integrations/ai/llm.client.js";

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class { models = { generateContent }; },
}));

const schema = z.object({ text: z.string() });
const config = {
  DATA_MODE: env.DATA_MODE,
  GEMINI_MODEL: env.GEMINI_MODEL,
  GEMINI_API_KEY: env.GEMINI_API_KEY,
};

describe("text Gemini (primul ales) bazat pe datele trimise", () => {
  beforeEach(() => {
    generateContent.mockReset();
    Object.assign(env, { DATA_MODE: "live", GEMINI_MODEL: "test", GEMINI_API_KEY: "test" });
  });

  afterEach(() => Object.assign(env, config));

  it("reîncearcă atunci când răspunsul conține o valoare inventată", async () => {
    generateContent.mockResolvedValueOnce({ text: '{"text":"Clipul a obținut 200000 de vizualizări."}' })
      .mockResolvedValueOnce({ text: '{"text":"Clipul a primit nota 8 din 10."}' });
    const output = await generateGroundedText(schema, "Redactează.", { score: 8, max: 10 }, ({ text }) => [text]);
    expect(output).toEqual({ text: "Clipul a primit nota 8 din 10." });
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("lasă apelantul să folosească șablonul după două răspunsuri invalide", async () => {
    generateContent.mockResolvedValue({ text: '{"text":"Clipul a obținut 200000 de vizualizări."}' });
    await expect(generateGroundedText(schema, "Redactează.", {}, ({ text }) => [text])).resolves.toBeNull();
    expect(generateContent).toHaveBeenCalledTimes(2);
  });
});
