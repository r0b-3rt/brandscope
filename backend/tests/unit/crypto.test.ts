import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, readableCode, sha256 } from "../../src/core/utils/crypto.js";
import { signSession, verifySession } from "../../src/core/utils/jwt.js";

describe("crypto", () => {
  it("AES-256-GCM: criptează, decriptează, refuză date modificate", () => {
    const enc = encryptSecret("tiktok-access-token");
    expect(enc).not.toContain("tiktok");
    expect(encryptSecret("tiktok-access-token")).not.toBe(enc); // IV aleator
    expect(decryptSecret(enc)).toBe("tiktok-access-token");
    const [iv, tag, data] = enc.split(".");
    const bytes = Buffer.from(data!, "base64url");
    bytes[0] = bytes[0]! ^ 0xff;
    const tampered = [iv, tag, bytes.toString("base64url")].join(".");
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it("cod de acces lizibil și sha256 stabil", () => {
    expect(readableCode()).toMatch(/^[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){3}$/);
    expect(sha256("a")).toBe(sha256("a"));
    expect(sha256("a")).toHaveLength(64);
  });

  it("JWT: semnat, verificat, refuzat dacă e modificat", () => {
    const token = signSession({ sub: "u1", org: "o1" });
    expect(verifySession(token)).toMatchObject({ sub: "u1", org: "o1", ver: 0 });
    expect(verifySession(token)?.sid).toEqual(expect.any(String));
    expect(verifySession(signSession({ sub: "u1", org: "o1", ver: 3 }))?.ver).toBe(3);
    expect(verifySession(token.slice(0, -3) + "abc")).toBeNull();
    expect(verifySession("gunoi")).toBeNull();
  });
});
