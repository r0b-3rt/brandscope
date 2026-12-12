import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.js";
import { AUTH_COOKIE } from "../../src/config/constants.js";
import { authenticate } from "../../src/core/middleware/authenticate.js";
import { authorize, requireOwner, requireStats } from "../../src/core/middleware/authorize.js";
import { errorHandler } from "../../src/core/middleware/errorHandler.js";
import { createRateLimiter } from "../../src/core/middleware/rateLimiter.js";
import { signSession } from "../../src/core/utils/jwt.js";
import { sendVerificationEmail } from "../../src/integrations/email/mailer.js";
import { ContactMessageModel, EmailTokenModel, UserModel } from "../../src/models/index.js";
import {
  addFestivalMember,
  createFestivalAccount,
} from "../../src/modules/organizations/festivalAccounts.service.js";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";
import express from "express";
import cookieParser from "cookie-parser";

vi.mock("../../src/integrations/email/mailer.js", () => ({
  smtpConfigured: false,
  sendVerificationEmail: vi.fn(async () => undefined),
}));

const available = await mongoAvailable();
const app = createApp();

function lastVerificationToken(): string {
  const calls = vi.mocked(sendVerificationEmail).mock.calls;
  const link = calls.at(-1)?.[2];
  if (!link) throw new Error("Nu s-a trimis niciun link");
  return new URL(link).searchParams.get("token")!;
}

function sessionCookie(res: request.Response): string {
  const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
  const cookie = raw?.find((c) => c.startsWith(`${AUTH_COOKIE}=`));
  if (!cookie) throw new Error("Lipsește cookie-ul de sesiune");
  return cookie.split(";")[0]!;
}

const sponsor = {
  email: "marketing@cartofiseria.ro",
  password: "parola-sigura-123",
  type: "BRAND",
  organizationName: "Cartofiseria",
  niche: "food",
};

describe.runIf(available)("auth", () => {
  beforeAll(() => connectTestDb("auth"));
  afterAll(() => dropTestDb());
  beforeEach(() => vi.mocked(sendVerificationEmail).mockClear());

  it("sign-up → login refuzat până la confirmare → verificare → me", async () => {
    const signup = await request(app).post("/api/auth/signup").send(sponsor);
    expect(signup.status).toBe(201);
    expect(sendVerificationEmail).toHaveBeenCalledOnce();
    const user = await UserModel.findOne({ email: sponsor.email });
    expect(user?.emailVerified).toBe(false);

    const early = await request(app).post("/api/auth/login").send({ email: sponsor.email, password: sponsor.password });
    expect(early.status).toBe(403);
    expect(early.body.error.code).toBe("EMAIL_NOT_VERIFIED");

    // Tokenul e salvat doar ca hash.
    const token = lastVerificationToken();
    const stored = await EmailTokenModel.findOne({ userId: user!._id });
    expect(stored?.tokenHash).not.toBe(token);

    const verify = await request(app).post("/api/auth/verify-email").send({ token });
    expect(verify.status).toBe(200);
    expect(verify.body.data.organization).toMatchObject({ type: "BRAND", name: "Cartofiseria", niche: "food" });
    const cookie = sessionCookie(verify);
    expect(verify.headers["set-cookie"]![0]).toMatch(/HttpOnly/i);
    expect(verify.headers["set-cookie"]![0]).toMatch(/SameSite=Lax/i);

    // Linkul se poate folosi o singură dată.
    const again = await request(app).post("/api/auth/verify-email").send({ token });
    expect(again.status).toBe(400);

    const me = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expect(me.status).toBe(200);
    expect(me.body.data).toMatchObject({ user: { email: sponsor.email }, role: "OWNER", canViewStats: true });
    expect(JSON.stringify(me.body)).not.toContain("passwordHash");
  });

  it("emailul se compară fără litere mari/mici; email dublat → 409", async () => {
    const dup = await request(app)
      .post("/api/auth/signup")
      .send({ ...sponsor, email: "MARKETING@Cartofiseria.ro" });
    expect(dup.status).toBe(409);
  });

  it("validare: tip FESTIVAL refuzat la sign-up, parolă scurtă", async () => {
    const res = await request(app)
      .post("/api/auth/signup")
      .send({ ...sponsor, email: "x@y.ro", type: "FESTIVAL", password: "scurt" });
    expect(res.status).toBe(400);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(["type", "password"]));
  });

  it("login + logout", async () => {
    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: sponsor.email.toUpperCase(), password: sponsor.password });
    expect(login.status).toBe(200);
    const logout = await request(app).post("/api/auth/logout").set("Cookie", sessionCookie(login));
    expect(logout.status).toBe(200);
    expect(String(logout.headers["set-cookie"])).toMatch(new RegExp(`${AUTH_COOKIE}=;`));
  });

  it("me fără sesiune sau cu token falsificat → 401", async () => {
    expect((await request(app).get("/api/auth/me")).status).toBe(401);
    const forged = await request(app).get("/api/auth/me").set("Cookie", `${AUTH_COOKIE}=abc.def.ghi`);
    expect(forged.status).toBe(401);
    expect(forged.body.error.code).toBe("UNAUTHORIZED");
  });

  it("5 parole greșite → cont blocat 15 minute, chiar și cu parola corectă", async () => {
    const wrong = { email: sponsor.email, password: "gresita-gresita" };
    for (let i = 1; i <= 4; i++) {
      expect((await request(app).post("/api/auth/login").send(wrong)).status).toBe(401);
    }
    const fifth = await request(app).post("/api/auth/login").send(wrong);
    expect(fifth.status).toBe(423);
    expect(fifth.body.error.code).toBe("ACCOUNT_LOCKED");
    expect(fifth.body.error.message).toContain("15 minute");

    const correct = await request(app).post("/api/auth/login").send({ email: sponsor.email, password: sponsor.password });
    expect(correct.status).toBe(423);

    // După expirare intră și contorul se resetează.
    await UserModel.updateOne({ email: sponsor.email }, { lockedUntil: new Date(Date.now() - 1000) });
    const after = await request(app).post("/api/auth/login").send({ email: sponsor.email, password: sponsor.password });
    expect(after.status).toBe(200);
    const user = await UserModel.findOne({ email: sponsor.email });
    expect(user?.failedLogins).toBe(0);
    expect(user?.lockedUntil).toBeNull();
  });

  it("email inexistent → același 401 ca la parolă greșită", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "nimeni@x.ro", password: "orice-parola" });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe("Email sau parolă greșită.");
  });

  it("retrimitere: răspuns identic; trimite doar pentru conturi neconfirmate; linkul vechi nu mai merge", async () => {
    await request(app)
      .post("/api/auth/signup")
      .send({ ...sponsor, email: "iulia@scs.ro", type: "CREATOR", organizationName: "Iulia SCS" });
    const first = lastVerificationToken();

    const resend = await request(app).post("/api/auth/resend-verification").send({ email: "iulia@scs.ro" });
    const unknown = await request(app).post("/api/auth/resend-verification").send({ email: "nimeni@x.ro" });
    const verified = await request(app).post("/api/auth/resend-verification").send({ email: sponsor.email });
    expect(resend.body).toEqual(unknown.body);
    expect(verified.body).toEqual(unknown.body);
    expect(sendVerificationEmail).toHaveBeenCalledTimes(2); // sign-up + o retrimitere

    expect((await request(app).post("/api/auth/verify-email").send({ token: first })).status).toBe(400);
    const ok = await request(app).post("/api/auth/verify-email").send({ token: lastVerificationToken() });
    expect(ok.status).toBe(200);
    expect(ok.body.data.organization.type).toBe("CREATOR");
  });

  it("link expirat → 400", async () => {
    await request(app).post("/api/auth/signup").send({ ...sponsor, email: "expirat@x.ro" });
    const token = lastVerificationToken();
    await EmailTokenModel.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
    const res = await request(app).post("/api/auth/verify-email").send({ token });
    expect(res.status).toBe(400);
  });

  it("festival: cont din linia de comandă, login cu cod, coleg fără statistici", async () => {
    const owner = await createFestivalAccount("Org@BeachPlease.ro", "Beach, Please!");
    expect(owner.accessCode).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
    const stored = await UserModel.findOne({ email: "org@beachplease.ro" }).select("+passwordHash");
    expect(stored?.passwordHash).not.toContain(owner.accessCode);

    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: "org@beachplease.ro", password: owner.accessCode });
    expect(login.status).toBe(200);
    expect(login.body.data).toMatchObject({ organization: { type: "FESTIVAL" }, role: "OWNER" });

    const member = await addFestivalMember("coleg@beachplease.ro", undefined, false);
    expect(member.organizationId).toBe(owner.organizationId);
    const memberLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "coleg@beachplease.ro", password: member.accessCode });
    expect(memberLogin.body.data).toMatchObject({ role: "MEMBER", canViewStats: false });

    await expect(createFestivalAccount("org@beachplease.ro", "Altul")).rejects.toThrow(/Există deja/);
  });

  it("authorize / requireOwner / requireStats: 403 pe tip sau rol greșit", async () => {
    const guarded = express();
    guarded.use(cookieParser());
    guarded.get("/brand", authenticate, authorize("BRAND"), (_req, res) => void res.json({ data: "ok" }));
    guarded.get("/festival", authenticate, authorize("FESTIVAL"), (_req, res) => void res.json({ data: "ok" }));
    guarded.get("/owner", authenticate, requireOwner, (_req, res) => void res.json({ data: "ok" }));
    guarded.get("/stats", authenticate, requireStats, (_req, res) => void res.json({ data: "ok" }));
    guarded.use(errorHandler);

    const brand = await request(app).post("/api/auth/login").send({ email: sponsor.email, password: sponsor.password });
    const brandCookie = sessionCookie(brand);
    expect((await request(guarded).get("/brand").set("Cookie", brandCookie)).status).toBe(200);
    expect((await request(guarded).get("/festival").set("Cookie", brandCookie)).status).toBe(403);

    const member = await addFestivalMember("coleg2@beachplease.ro", "Beach, Please!", false);
    const memberLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "coleg2@beachplease.ro", password: member.accessCode });
    const memberCookie = sessionCookie(memberLogin);
    expect((await request(guarded).get("/festival").set("Cookie", memberCookie)).status).toBe(200);
    expect((await request(guarded).get("/owner").set("Cookie", memberCookie)).status).toBe(403);
    expect((await request(guarded).get("/stats").set("Cookie", memberCookie)).status).toBe(403);

    // Sesiune semnată corect, dar pentru o organizație din care utilizatorul nu face parte.
    const user = await UserModel.findOne({ email: sponsor.email });
    const foreign = signSession({ sub: String(user!._id), org: member.organizationId });
    expect((await request(guarded).get("/festival").set("Cookie", `${AUTH_COOKIE}=${foreign}`)).status).toBe(401);
  });

  it("contact: salvează mesajul; validează câmpurile", async () => {
    const ok = await request(app)
      .post("/api/contact")
      .send({ name: "Ana", email: "ana@x.ro", message: "Vreau o demonstrație pentru festivalul nostru." });
    expect(ok.status).toBe(201);
    expect(await ContactMessageModel.countDocuments()).toBe(1);

    const bad = await request(app).post("/api/contact").send({ name: "A", email: "nu", message: "scurt" });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details).toHaveLength(3);
  });
});

describe("rate limit", () => {
  it("după limită răspunde 429 cu mesaj în română", async () => {
    const limited = express();
    limited.post("/x", createRateLimiter({ windowMinutes: 1, max: 2, enabledInTest: true }), (_req, res) => {
      res.json({ data: "ok" });
    });
    limited.use(errorHandler);
    expect((await request(limited).post("/x")).status).toBe(200);
    expect((await request(limited).post("/x")).status).toBe(200);
    const third = await request(limited).post("/x");
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe("RATE_LIMITED");
  });
});
