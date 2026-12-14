import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { env } from "../../src/config/env.js";
import { generateGroundedText } from "../../src/integrations/ai/llm.client.js";

const { askClaude } = vi.hoisted(() => ({ askClaude: vi.fn() }));

vi.mock("../../src/integrations/ai/claude.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../src/integrations/ai/claude.js")>(),
  askClaude,
}));

const schema = z.object({ text: z.string() });
const config = {
  DATA_MODE: env.DATA_MODE,
  ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY,
};

describe("text Claude bazat pe datele trimise", () => {
  beforeEach(() => {
    askClaude.mockReset();
    Object.assign(env, { DATA_MODE: "live", ANTHROPIC_API_KEY: "test" });
  });

  afterEach(() => Object.assign(env, config));

  it("reîncearcă atunci când răspunsul conține o valoare inventată", async () => {
    askClaude.mockResolvedValueOnce({ text: "Clipul a obținut 200000 de vizualizări." })
      .mockResolvedValueOnce({ text: "Clipul a primit nota 8 din 10." });
    const output = await generateGroundedText(schema, "Redactează.", { score: 8, max: 10 }, ({ text }) => [text]);
    expect(output).toEqual({ text: "Clipul a primit nota 8 din 10." });
    expect(askClaude).toHaveBeenCalledTimes(2);
  });

  it("lasă apelantul să folosească șablonul după două răspunsuri invalide", async () => {
    askClaude.mockResolvedValue({ text: "Clipul a obținut 200000 de vizualizări." });
    await expect(generateGroundedText(schema, "Redactează.", {}, ({ text }) => [text])).resolves.toBeNull();
    expect(askClaude).toHaveBeenCalledTimes(2);
  });
});
