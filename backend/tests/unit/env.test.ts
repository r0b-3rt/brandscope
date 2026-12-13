import { describe, expect, it } from "vitest";
import { EnvError, parseEnv } from "../../src/config/env.js";

const valid = {
  MONGO_URI: "mongodb://localhost:27017/x",
  REDIS_URL: "redis://localhost:6379",
  JWT_SECRET: "1".repeat(64),
  TOKEN_ENCRYPTION_KEY: "2".repeat(64),
};

describe("parseEnv", () => {
  it("aplică valorile implicite", () => {
    const env = parseEnv(valid);
    expect(env.PORT).toBe(4000);
    expect(env.DATA_MODE).toBe("mock");
    expect(env.GEMINI_API_KEY).toBeUndefined();
  });

  it("tratează șirurile goale ca lipsă pentru cheile opționale", () => {
    const env = parseEnv({ ...valid, GEMINI_API_KEY: "", TIKTOK_REDIRECT_URI: "" });
    expect(env.GEMINI_API_KEY).toBeUndefined();
    expect(env.TIKTOK_REDIRECT_URI).toBeUndefined();
  });

  it("curăță cheile lipite cu ghilimele sau spații (altfel Google le refuză)", () => {
    const env = parseEnv({ ...valid, GEMINI_API_KEY: ' "AIza-cheie-test"\n', GEMINI_MODEL: " gemini-3.8-flash " });
    expect(env.GEMINI_API_KEY).toBe("AIza-cheie-test");
    expect(env.GEMINI_MODEL).toBe("gemini-3.8-flash");
    expect(parseEnv({ ...valid, GEMINI_API_KEY: '""' }).GEMINI_API_KEY).toBeUndefined();
  });

  it("respinge secretele lipsă sau scurte, cu mesaj în română", () => {
    expect(() => parseEnv({ ...valid, JWT_SECRET: "scurt" })).toThrow(EnvError);
    try {
      parseEnv({ ...valid, TOKEN_ENCRYPTION_KEY: undefined });
    } catch (err) {
      expect((err as EnvError).issues.join()).toContain("TOKEN_ENCRYPTION_KEY");
    }
  });

  it("respinge DATA_MODE necunoscut și URI greșit", () => {
    expect(() => parseEnv({ ...valid, DATA_MODE: "demo" })).toThrow(EnvError);
    expect(() => parseEnv({ ...valid, MONGO_URI: "postgres://x" })).toThrow(EnvError);
  });

  it("în producție cere secrete diferite", () => {
    expect(() =>
      parseEnv({ ...valid, NODE_ENV: "production", TOKEN_ENCRYPTION_KEY: valid.JWT_SECRET }),
    ).toThrow(EnvError);
  });
});
