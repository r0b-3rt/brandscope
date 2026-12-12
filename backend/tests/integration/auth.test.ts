import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.js";
import { AUTH_COOKIE } from "../../src/config/constants.js";
import { authenticate } from "../../src/core/middleware/authenticate.js";
import { authorize, requireOwner, requireStats } from "../../src/core/middleware/authorize.js";
import { errorHandler } from "../../src/core/middleware/errorHandler.js";
import { createRateLimiter } from "../../src/core/middleware/rateLimiter.js";
import { MongoRateLimitStore, RateLimitModel } from "../../src/core/middleware/rateLimitStore.js";
import { signSession } from "../../src/core/utils/jwt.js";
import {
  sendAccountExistsEmail,
  sendPasswordChangedEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
  sendAccountActivationEmail,
} from "../../src/integrations/email/mailer.js";
import { ContactMessageModel, EmailTokenModel, UserModel } from "../../src/models/index.js";
import { maskEmail } from "../../src/modules/auth/auth.service.js";
import { createAdmin } from "../../src/modules/organizations/festivalAccounts.service.js";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";

vi.mock("../../src/integrations/email/mailer.js", () => ({
  smtpConfigured: false,
  sendInBackground: (task: Promise<void>) => void task.catch(() => undefined),
  sendVerificationEmail: vi.fn(async () => undefined),
  sendPasswordResetEmail: vi.fn(async () => undefined),
  sendPasswordChangedEmail: vi.fn(async () => undefined),
  sendAccountExistsEmail: vi.fn(async () => undefined),
  sendAccountActivationEmail: vi.fn(async () => undefined),
}));

const available = await mongoAvailable();
const app = createApp();

function tokenFrom(link: string | undefined): string {
  if (!link) throw new Error("Nu s-a trimis niciun link");
  return new URL(link).searchParams.get("token")!;
}
const lastVerificationToken = () => tokenFrom(vi.mocked(sendVerificationEmail).mock.calls.at(-1)?.[2]);
const lastResetToken = () => tokenFrom(vi.mocked(sendPasswordResetEmail).mock.calls.at(-1)?.[1]);

function sessionCookie(res: request.Response): string {
  const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
  const cookie = raw?.find((c) => c.startsWith(`${AUTH_COOKIE}=`) && !c.startsWith(`${AUTH_COOKIE}=;`));
  if (!cookie) throw new Error("Lipsește cookie-ul de sesiune");
  return cookie.split(";")[0]!;
}

const me = (cookie: string) => request(app).get("/api/auth/me").set("Cookie", cookie);
const login = (email: string, password: string) => request(app).post("/api/auth/login").send({ email, password });

const sponsor = {
  email: "marketing@cartofiseria.ro",
  password: "cartofi-prajiti-2026",
  type: "BRAND",
  organizationName: "Cartofiseria",
  niche: "food",
};

/** Cont confirmat, gata de login. */
async function verifiedAccount(email: string, password = "o-parola-buna-77") {
  const before = vi.mocked(sendVerificationEmail).mock.calls.length;
  await request(app).post("/api/auth/signup").send({ ...sponsor, email, password });
  await vi.waitFor(() => expect(vi.mocked(sendVerificationEmail).mock.calls.length).toBe(before + 1));
  await request(app).post("/api/auth/verify-email").send({ token: lastVerificationToken() });
  return { email, password };
}

describe.runIf(available)("auth", () => {
  beforeAll(() => connectTestDb("auth"));
  afterAll(() => dropTestDb());
  beforeEach(() => vi.clearAllMocks());

  describe("sign-up și confirmarea emailului", () => {
    it("sign-up → login refuzat până la confirmare → verificare → me", async () => {
      const signup = await request(app).post("/api/auth/signup").send(sponsor);
      expect(signup.status).toBe(201);
      await vi.waitFor(() => expect(sendVerificationEmail).toHaveBeenCalledOnce());
      const user = await UserModel.findOne({ email: sponsor.email }).select("+passwordHash");
      expect(user?.emailVerified).toBe(false);
      expect(bcrypt.getRounds(user!.passwordHash)).toBe(12);

      const early = await login(sponsor.email, sponsor.password);
      expect(early.status).toBe(403);
      expect(early.body.error.code).toBe("EMAIL_NOT_VERIFIED");

      // Tokenul e salvat doar ca hash.
      const token = lastVerificationToken();
      const stored = await EmailTokenModel.findOne({ userId: user!._id });
      expect(stored?.purpose).toBe("VERIFY_EMAIL");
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
      expect(again.body.error.code).toBe("INVALID_TOKEN");

      const profile = await me(cookie);
      expect(profile.status).toBe(200);
      expect(profile.body.data).toMatchObject({ user: { email: sponsor.email }, role: "OWNER", canViewStats: true });
      expect(JSON.stringify(profile.body)).not.toContain("passwordHash");
    });

    it("email existent: același răspuns, fără cont nou; contul confirmat primește „Ai deja cont”", async () => {
      const fresh = await request(app).post("/api/auth/signup").send({ ...sponsor, email: "nou@firma.ro" });
      const dup = await request(app)
        .post("/api/auth/signup")
        .send({ ...sponsor, email: "MARKETING@Cartofiseria.ro", organizationName: "Altă firmă" });
      expect(dup.status).toBe(201);
      expect(dup.body).toEqual(fresh.body);
      expect(await UserModel.countDocuments({ email: sponsor.email })).toBe(1);
      await vi.waitFor(() => expect(sendAccountExistsEmail).toHaveBeenCalledOnce());
      expect(vi.mocked(sendAccountExistsEmail).mock.calls[0]![0]).toBe(sponsor.email);
    });

    it("email existent, dar neconfirmat: primește un link nou de confirmare", async () => {
      await request(app).post("/api/auth/signup").send({ ...sponsor, email: "neconfirmat@firma.ro" });
      await vi.waitFor(() => expect(sendVerificationEmail).toHaveBeenCalledOnce());
      const first = lastVerificationToken();

      await request(app).post("/api/auth/signup").send({ ...sponsor, email: "neconfirmat@firma.ro" });
      await vi.waitFor(() => expect(sendVerificationEmail).toHaveBeenCalledTimes(2));
      expect(sendAccountExistsEmail).not.toHaveBeenCalled();
      expect((await request(app).post("/api/auth/verify-email").send({ token: first })).status).toBe(400);
      expect((await request(app).post("/api/auth/verify-email").send({ token: lastVerificationToken() })).status).toBe(200);
    });

    it("validare: tip FESTIVAL refuzat, parolă scurtă, parolă comună, parolă cu emailul", async () => {
      const res = await request(app)
        .post("/api/auth/signup")
        .send({ ...sponsor, email: "x@y.ro", type: "FESTIVAL", password: "scurt" });
      expect(res.status).toBe(400);
      const paths = res.body.error.details.map((d: { path: string }) => d.path);
      expect(paths).toEqual(expect.arrayContaining(["type", "password"]));

      const common = await request(app).post("/api/auth/signup").send({ ...sponsor, email: "a@b.ro", password: "1234567890" });
      expect(common.status).toBe(400);

      const withEmail = await request(app)
        .post("/api/auth/signup")
        .send({ ...sponsor, email: "ionescu@firma.ro", password: "ionescu-2026!" });
      expect(withEmail.status).toBe(400);
      expect(withEmail.body.error.details[0]).toMatchObject({ path: "password" });

      // 72 de octeți: cu diacritice, 40 de caractere depășesc limita.
      const tooLong = await request(app).post("/api/auth/signup").send({ ...sponsor, email: "c@d.ro", password: "ă".repeat(40) });
      expect(tooLong.status).toBe(400);
      expect(await UserModel.countDocuments({ email: { $in: ["a@b.ro", "ionescu@firma.ro", "c@d.ro", "x@y.ro"] } })).toBe(0);
    });

    it("retrimitere: răspuns identic; trimite doar pentru conturi neconfirmate", async () => {
      await request(app)
        .post("/api/auth/signup")
        .send({ ...sponsor, email: "iulia@scs.ro", type: "CREATOR", organizationName: "Iulia SCS" });
      await vi.waitFor(() => expect(sendVerificationEmail).toHaveBeenCalledOnce());
      const first = lastVerificationToken();

      const resend = await request(app).post("/api/auth/resend-verification").send({ email: "iulia@scs.ro" });
      const unknown = await request(app).post("/api/auth/resend-verification").send({ email: "nimeni@x.ro" });
      const verified = await request(app).post("/api/auth/resend-verification").send({ email: sponsor.email });
      expect(resend.body).toEqual(unknown.body);
      expect(verified.body).toEqual(unknown.body);
      await vi.waitFor(() => expect(sendVerificationEmail).toHaveBeenCalledTimes(2)); // sign-up + o retrimitere

      expect((await request(app).post("/api/auth/verify-email").send({ token: first })).status).toBe(400);
      const ok = await request(app).post("/api/auth/verify-email").send({ token: lastVerificationToken() });
      expect(ok.status).toBe(200);
      expect(ok.body.data.organization.type).toBe("CREATOR");
    });

    it("link expirat → 400 INVALID_TOKEN", async () => {
      await request(app).post("/api/auth/signup").send({ ...sponsor, email: "expirat@x.ro" });
      await vi.waitFor(() => expect(sendVerificationEmail).toHaveBeenCalledOnce());
      await EmailTokenModel.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
      const res = await request(app).post("/api/auth/verify-email").send({ token: lastVerificationToken() });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVALID_TOKEN");
    });
  });

  describe("login și sesiuni", () => {
    it("login (email cu litere mari) + logout: tokenul vechi nu mai merge nici copiat", async () => {
      const res = await login(sponsor.email.toUpperCase(), sponsor.password);
      expect(res.status).toBe(200);
      const cookie = sessionCookie(res);
      const bearer = `Bearer ${cookie.split("=")[1]}`;
      expect((await request(app).get("/api/auth/me").set("Authorization", bearer)).status).toBe(200);

      const logout = await request(app).post("/api/auth/logout").set("Cookie", cookie);
      expect(logout.status).toBe(200);
      expect(String(logout.headers["set-cookie"])).toMatch(new RegExp(`${AUTH_COOKIE}=;`));
      expect((await me(cookie)).status).toBe(401);
      expect((await request(app).get("/api/auth/me").set("Authorization", bearer)).status).toBe(401);
    });

    it("logout-all: închide sesiunile de pe toate dispozitivele", async () => {
      const laptop = sessionCookie(await login(sponsor.email, sponsor.password));
      const phone = sessionCookie(await login(sponsor.email, sponsor.password));
      expect((await request(app).post("/api/auth/logout-all").set("Cookie", laptop)).status).toBe(200);
      expect((await me(laptop)).status).toBe(401);
      expect((await me(phone)).status).toBe(401);
      expect((await login(sponsor.email, sponsor.password)).status).toBe(200);
    });

    it("me fără sesiune sau cu token falsificat → 401", async () => {
      expect((await request(app).get("/api/auth/me")).status).toBe(401);
      const forged = await request(app).get("/api/auth/me").set("Cookie", `${AUTH_COOKIE}=abc.def.ghi`);
      expect(forged.status).toBe(401);
      expect(forged.body.error.code).toBe("UNAUTHORIZED");
    });

    it("parole greșite nu blochează contul (altfel oricine l-ar putea bloca)", async () => {
      for (let i = 0; i < 7; i++) expect((await login(sponsor.email, "gresita-gresita")).status).toBe(401);
      expect((await login(sponsor.email, sponsor.password)).status).toBe(200);
    });

    it("email inexistent → același 401 ca la parolă greșită", async () => {
      const unknown = await login("nimeni@x.ro", "orice-parola");
      const wrong = await login(sponsor.email, "orice-parola");
      expect(unknown.status).toBe(401);
      expect(unknown.body).toEqual(wrong.body);
    });

    it("hash vechi (cost 10) e refăcut automat la login", async () => {
      await UserModel.updateOne({ email: sponsor.email }, { passwordHash: bcrypt.hashSync(sponsor.password, 10) });
      expect((await login(sponsor.email, sponsor.password)).status).toBe(200);
      const user = await UserModel.findOne({ email: sponsor.email }).select("+passwordHash");
      expect(bcrypt.getRounds(user!.passwordHash)).toBe(12);
    });
  });

  describe("am uitat parola", () => {
    it("răspuns identic pentru email existent și inexistent; email doar pentru cel existent", async () => {
      const known = await request(app).post("/api/auth/forgot-password").send({ email: sponsor.email });
      const unknown = await request(app).post("/api/auth/forgot-password").send({ email: "nimeni@x.ro" });
      expect(known.status).toBe(200);
      expect(known.body).toEqual(unknown.body);
      await vi.waitFor(() => expect(sendPasswordResetEmail).toHaveBeenCalledOnce());
      expect(vi.mocked(sendPasswordResetEmail).mock.calls[0]![0]).toBe(sponsor.email);
      expect(vi.mocked(sendPasswordResetEmail).mock.calls[0]![1]).toContain("/reset-password?token=");
    });

    it("flux complet: verificare link → parolă slabă refuzată → resetare → sesiunile vechi închise", async () => {
      const oldSession = sessionCookie(await login(sponsor.email, sponsor.password));
      await request(app).post("/api/auth/forgot-password").send({ email: sponsor.email });
      await vi.waitFor(() => expect(sendPasswordResetEmail).toHaveBeenCalledOnce());
      const token = lastResetToken();

      const check = await request(app).post("/api/auth/reset-password/check").send({ token });
      expect(check.status).toBe(200);
      expect(check.body.data.email).toBe(maskEmail(sponsor.email));

      // Parola slabă nu consumă linkul.
      const weak = await request(app).post("/api/auth/reset-password").send({ token, password: "scurta" });
      expect(weak.status).toBe(400);

      const newPassword = "cartofi-noi-si-crocanti";
      const reset = await request(app).post("/api/auth/reset-password").send({ token, password: newPassword });
      expect(reset.status).toBe(200);
      expect(reset.body.data.user.email).toBe(sponsor.email);
      expect((await me(sessionCookie(reset))).status).toBe(200);
      expect((await me(oldSession)).status).toBe(401);
      await vi.waitFor(() => expect(sendPasswordChangedEmail).toHaveBeenCalledOnce());

      expect((await login(sponsor.email, sponsor.password)).status).toBe(401);
      expect((await login(sponsor.email, newPassword)).status).toBe(200);

      const reuse = await request(app).post("/api/auth/reset-password").send({ token, password: "inca-o-parola-noua" });
      expect(reuse.status).toBe(400);
      expect(reuse.body.error.code).toBe("INVALID_TOKEN");
      sponsor.password = newPassword;
    });

    it("link expirat sau cerut de două ori: doar ultimul merge", async () => {
      await request(app).post("/api/auth/forgot-password").send({ email: sponsor.email });
      await vi.waitFor(() => expect(sendPasswordResetEmail).toHaveBeenCalledTimes(1));
      const first = lastResetToken();
      await request(app).post("/api/auth/forgot-password").send({ email: sponsor.email });
      await vi.waitFor(() => expect(sendPasswordResetEmail).toHaveBeenCalledTimes(2));
      expect((await request(app).post("/api/auth/reset-password/check").send({ token: first })).status).toBe(400);

      await EmailTokenModel.updateMany({ purpose: "RESET_PASSWORD" }, { expiresAt: new Date(Date.now() - 1000) });
      const expired = await request(app).post("/api/auth/reset-password/check").send({ token: lastResetToken() });
      expect(expired.status).toBe(400);
    });

    it("resetarea confirmă și emailul unui cont neconfirmat", async () => {
      await request(app).post("/api/auth/signup").send({ ...sponsor, email: "uitat@firma.ro" });
      await request(app).post("/api/auth/forgot-password").send({ email: "uitat@firma.ro" });
      await vi.waitFor(() => expect(sendPasswordResetEmail).toHaveBeenCalledOnce());
      const reset = await request(app)
        .post("/api/auth/reset-password")
        .send({ token: lastResetToken(), password: "alta-parola-buna-1" });
      expect(reset.status).toBe(200);
      expect((await UserModel.findOne({ email: "uitat@firma.ro" }))?.emailVerified).toBe(true);
    });
  });

  describe("schimbă parola", () => {
    it("cere parola actuală; celelalte dispozitive ies din cont; cel curent rămâne logat", async () => {
      const account = await verifiedAccount("schimb@firma.ro");
      const current = sessionCookie(await login(account.email, account.password));
      const other = sessionCookie(await login(account.email, account.password));

      const wrong = await request(app)
        .post("/api/auth/change-password")
        .set("Cookie", current)
        .send({ currentPassword: "nu-e-asta", newPassword: "parola-noua-buna-2" });
      expect(wrong.status).toBe(400);
      expect(wrong.body.error.details[0]).toMatchObject({ path: "currentPassword" });

      const same = await request(app)
        .post("/api/auth/change-password")
        .set("Cookie", current)
        .send({ currentPassword: account.password, newPassword: account.password });
      expect(same.status).toBe(400);

      const ok = await request(app)
        .post("/api/auth/change-password")
        .set("Cookie", current)
        .send({ currentPassword: account.password, newPassword: "parola-noua-buna-2" });
      expect(ok.status).toBe(200);
      expect((await me(sessionCookie(ok))).status).toBe(200);
      expect((await me(current)).status).toBe(401);
      expect((await me(other)).status).toBe(401);
      await vi.waitFor(() => expect(sendPasswordChangedEmail).toHaveBeenCalledOnce());
      expect((await login(account.email, "parola-noua-buna-2")).status).toBe(200);
    });

    it("fără sesiune → 401", async () => {
      const res = await request(app)
        .post("/api/auth/change-password")
        .send({ currentPassword: "x", newPassword: "parola-noua-buna-3" });
      expect(res.status).toBe(401);
    });
  });

  describe("festival și permisiuni", () => {
    /** Activează un cont creat de BrandScope din linkul primit și întoarce cookie-ul sesiunii. */
    async function activate(link: string | undefined, password: string) {
      const res = await request(app).post("/api/auth/activate").send({ token: tokenFrom(link), password });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      return sessionCookie(res);
    }

    it("admin BrandScope creează festivalul; adminul festivalului își activează contul și își adaugă colegii", async () => {
      // adminul BrandScope: doar din linia de comandă
      const admin = await createAdmin("Ops@BrandScope.ro", true);
      // până la activare contul nu poate intra (nu are parolă cunoscută)
      expect((await login("ops@brandscope.ro", "orice-parola-123")).status).toBe(401);
      const check = await request(app).post("/api/auth/activate/check").send({ token: tokenFrom(admin.activationLink) });
      expect(check.body.data).toEqual({ email: "op*@brandscope.ro", organization: "BrandScope" });
      // aceleași reguli de parolă ca la înscriere
      expect((await request(app).post("/api/auth/activate").send({ token: tokenFrom(admin.activationLink), password: "scurta" })).status).toBe(400);
      const adminCookie = await activate(admin.activationLink, "panou-admin-sigur-1");
      expect((await me(adminCookie)).body.data).toMatchObject({ organization: { type: "ADMIN", name: "BrandScope" } });
      // linkul merge o singură dată
      expect((await request(app).post("/api/auth/activate").send({ token: tokenFrom(admin.activationLink), password: "alta-parola-buna-2" })).status).toBe(400);

      // festivalul nou, cu adminul lui
      const created = await request(app).post("/api/admin/festivals").set("Cookie", adminCookie).send({
        name: "Beach, Please!", adminEmail: "Org@BeachPlease.ro", startsAt: "2027-07-08T00:00:00Z", endsAt: "2027-07-12T00:00:00Z",
      });
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      expect(created.body.data).toMatchObject({ email: "org@beachplease.ro", organizationName: "Beach, Please!", role: "OWNER" });
      expect(vi.mocked(sendAccountActivationEmail).mock.calls.at(-1)?.[0]).toBe("org@beachplease.ro");
      const festivalId = created.body.data.organizationId;
      expect((await request(app).post("/api/admin/festivals").set("Cookie", adminCookie)
        .send({ name: "Altul", adminEmail: "org@beachplease.ro" })).status).toBe(409);
      expect((await request(app).get("/api/admin/festivals").set("Cookie", adminCookie)).body.data[0])
        .toMatchObject({ id: festivalId, name: "Beach, Please!", members: [{ email: "org@beachplease.ro", role: "OWNER", activated: false }] });

      // link nou de activare; cel vechi nu mai merge
      const resent = await request(app).post(`/api/admin/festivals/${festivalId}/resend-activation`).set("Cookie", adminCookie);
      expect((await request(app).post("/api/auth/activate").send({ token: tokenFrom(created.body.data.activationLink), password: "festival-beach-2027" })).status).toBe(400);
      const ownerCookie = await activate(resent.body.data.activationLink, "festival-beach-2027");
      expect((await me(ownerCookie)).body.data).toMatchObject({ organization: { type: "FESTIVAL" }, role: "OWNER", canViewStats: true });
      expect((await login("org@beachplease.ro", "festival-beach-2027")).status).toBe(200);
      expect((await request(app).post(`/api/admin/festivals/${festivalId}/resend-activation`).set("Cookie", adminCookie)).status).toBe(409);

      // adminul festivalului își adaugă singur un coleg fără statistici
      const member = await request(app).post("/api/festival/members").set("Cookie", ownerCookie)
        .send({ email: "coleg@beachplease.ro", canViewStats: false });
      expect(member.status, JSON.stringify(member.body)).toBe(201);
      const memberCookie = await activate(member.body.data.activationLink, "statistici-ascunse-9");
      expect((await me(memberCookie)).body.data).toMatchObject({ role: "MEMBER", canViewStats: false });
      // colegul nu poate adăuga alți colegi
      expect((await request(app).post("/api/festival/members").set("Cookie", memberCookie).send({ email: "x@beachplease.ro" })).status).toBe(403);

      // doar adminii BrandScope creează festivaluri; nimeni nu își face singur cont de festival sau de admin
      expect((await request(app).get("/api/admin/festivals").set("Cookie", ownerCookie)).status).toBe(403);
      expect((await request(app).get("/api/admin/festivals")).status).toBe(401);
      for (const type of ["FESTIVAL", "ADMIN"]) {
        expect((await request(app).post("/api/auth/signup").send({ ...sponsor, email: "nou@x.ro", type })).status).toBe(400);
      }
    });

    it("authorize / requireOwner / requireStats: 403 pe tip sau rol greșit", async () => {
      const guarded = express();
      guarded.use(cookieParser());
      guarded.get("/brand", authenticate, authorize("BRAND"), (_req, res) => void res.json({ data: "ok" }));
      guarded.get("/festival", authenticate, authorize("FESTIVAL"), (_req, res) => void res.json({ data: "ok" }));
      guarded.get("/owner", authenticate, requireOwner, (_req, res) => void res.json({ data: "ok" }));
      guarded.get("/stats", authenticate, requireStats, (_req, res) => void res.json({ data: "ok" }));
      guarded.use(errorHandler);

      const brandCookie = sessionCookie(await login(sponsor.email, sponsor.password));
      expect((await request(guarded).get("/brand").set("Cookie", brandCookie)).status).toBe(200);
      expect((await request(guarded).get("/festival").set("Cookie", brandCookie)).status).toBe(403);

      const ownerCookie = sessionCookie(await login("org@beachplease.ro", "festival-beach-2027"));
      const member = (await request(app).post("/api/festival/members").set("Cookie", ownerCookie)
        .send({ email: "coleg2@beachplease.ro", canViewStats: false })).body.data;
      const memberCookie = await activate(member.activationLink, "al-doilea-membru-5");
      expect((await request(guarded).get("/festival").set("Cookie", memberCookie)).status).toBe(200);
      expect((await request(guarded).get("/owner").set("Cookie", memberCookie)).status).toBe(403);
      expect((await request(guarded).get("/stats").set("Cookie", memberCookie)).status).toBe(403);

      // Sesiune semnată corect, dar pentru o organizație din care utilizatorul nu face parte.
      const user = await UserModel.findOne({ email: sponsor.email });
      const foreign = signSession({ sub: String(user!._id), org: member.organizationId, ver: user!.sessionVersion });
      expect((await request(guarded).get("/festival").set("Cookie", `${AUTH_COOKIE}=${foreign}`)).status).toBe(401);
    });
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

  it("contoarele limitatoarelor în MongoDB: adună, apoi pornesc de la zero după fereastră", async () => {
    const store = new MongoRateLimitStore("test");
    store.init({ windowMs: 60_000 } as never);
    expect((await store.increment("k")).totalHits).toBe(1);
    expect((await store.increment("k")).totalHits).toBe(2);
    await store.decrement("k");
    expect((await store.increment("k")).totalHits).toBe(2);
    await RateLimitModel.updateOne({ _id: "test:k" }, { expiresAt: new Date(Date.now() - 1000) });
    expect((await store.increment("k")).totalHits).toBe(1);
    await store.resetKey("k");
    expect(await RateLimitModel.countDocuments({ _id: "test:k" })).toBe(0);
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

  it("login: numără doar încercările greșite, separat pe fiecare cont", async () => {
    const limited = express();
    limited.use(express.json());
    limited.post(
      "/login",
      createRateLimiter({
        windowMinutes: 1,
        max: 2,
        enabledInTest: true,
        skipSuccessfulRequests: true,
        keyGenerator: (req) => String((req.body as { email: string }).email),
      }),
      (req, res) => void res.status((req.body as { ok?: boolean }).ok ? 200 : 401).json({}),
    );
    limited.use(errorHandler);
    const attempt = (email: string, ok = false) => request(limited).post("/login").send({ email, ok });
    expect((await attempt("a@x.ro", true)).status).toBe(200); // reușita nu se numără
    expect((await attempt("a@x.ro")).status).toBe(401);
    expect((await attempt("a@x.ro")).status).toBe(401);
    expect((await attempt("a@x.ro")).status).toBe(429);
    expect((await attempt("b@x.ro")).status).toBe(401); // alt cont, alt contor
  });
});
