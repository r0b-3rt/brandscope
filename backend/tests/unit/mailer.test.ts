import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "../../src/config/env.js";
import { resetGmailToken, sendPasswordResetEmail } from "../../src/integrations/email/mailer.js";

// Trimiterea prin API-ul Gmail (HTTPS), pentru găzduiri care blochează SMTP. Google e simulat.
describe("emailuri prin API-ul Gmail", () => {
  const saved = { ...env };
  afterEach(() => {
    resetGmailToken();
    Object.assign(env, saved);
    vi.unstubAllGlobals();
  });

  it("reînnoiește tokenul și trimite mesajul codat base64url la gmail.googleapis.com", async () => {
    Object.assign(env, {
      GMAIL_CLIENT_ID: "client", GMAIL_CLIENT_SECRET: "secret", GMAIL_REFRESH_TOKEN: "refresh",
      MAIL_FROM: "BrandScope <brandscope2026@gmail.com>",
    });
    const fetchMock = vi.fn(async (url: string) =>
      url.includes("oauth2")
        ? new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 })
        : new Response(JSON.stringify({ id: "m1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendPasswordResetEmail("ana@exemplu.ro", "https://site.ro/reset-password?token=abc", 60);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [tokenUrl, tokenInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(tokenUrl).toBe("https://oauth2.googleapis.com/token");
    expect(String(tokenInit.body)).toContain("grant_type=refresh_token");
    const [sendUrl, sendInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(sendUrl).toBe("https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
    expect((sendInit.headers as Record<string, string>).authorization).toBe("Bearer tok");
    const mime = Buffer.from(JSON.parse(String(sendInit.body)).raw, "base64url").toString("utf8");
    expect(mime).toContain("To: ana@exemplu.ro");
    expect(mime).toContain("brandscope2026@gmail.com");
    // corpul e codat (quoted-printable): scoatem întreruperile de rând și verificăm linkul
    expect(mime.replace(/=\r?\n/g, "")).toContain("reset-password?token=3Dabc");
  });

  it("aruncă o eroare clară când Google refuză", async () => {
    Object.assign(env, { GMAIL_CLIENT_ID: "c", GMAIL_CLIENT_SECRET: "s", GMAIL_REFRESH_TOKEN: "expirat" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 })));
    await expect(sendPasswordResetEmail("ana@exemplu.ro", "https://x", 60)).rejects.toThrow(/invalid_grant/);
  });
});
