import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("../../src/config/database.js", () => ({ pingDatabase: vi.fn(async () => true) }));
vi.mock("../../src/config/redis.js", () => ({ pingRedis: vi.fn(async () => true), redisEnabled: true }));

const { createApp } = await import("../../src/app.js");
const { pingDatabase } = await import("../../src/config/database.js");
const { pingRedis } = await import("../../src/config/redis.js");
const { errorHandler } = await import("../../src/core/middleware/errorHandler.js");
const { validate } = await import("../../src/core/middleware/validate.js");
const { forbidden } = await import("../../src/core/errors/index.js");

describe("GET /api/health", () => {
  it("200 când MongoDB și Redis răspund", async () => {
    const res = await request(createApp()).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "ok", mongo: "up", redis: "up", dataMode: "mock" });
  });

  it("503 și arată ce lipsește când Redis e oprit", async () => {
    vi.mocked(pingRedis).mockResolvedValueOnce(false);
    const res = await request(createApp()).get("/api/health");
    expect(res.status).toBe(503);
    expect(res.body.data).toMatchObject({ status: "degraded", mongo: "up", redis: "down" });
    expect(vi.mocked(pingDatabase)).toHaveBeenCalled();
  });
});

describe("format erori", () => {
  it("404 pentru o adresă necunoscută", async () => {
    const res = await request(createApp()).get("/api/nu-exista");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: "NOT_FOUND", message: "Adresa cerută nu există." } });
  });

  it("400 pentru JSON stricat, fără stack trace", async () => {
    const res = await request(createApp())
      .post("/api/health")
      .set("Content-Type", "application/json")
      .send("{stricat");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_REQUEST");
    expect(JSON.stringify(res.body)).not.toContain("at ");
  });

  it("validate() întoarce detalii pe câmpuri și AppError își păstrează statusul", async () => {
    const app = express();
    app.use(express.json());
    app.post("/x", validate({ body: z.object({ email: z.email() }) }), (req, res) => {
      res.json({ data: req.body });
    });
    app.get("/secret", () => {
      throw forbidden();
    });
    app.get("/boom", () => {
      throw new Error("detaliu intern");
    });
    app.use(errorHandler);

    const bad = await request(app).post("/x").send({ email: "nu-e-email" });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe("VALIDATION_ERROR");
    expect(bad.body.error.details[0].path).toBe("email");

    const ok = await request(app).post("/x").send({ email: "a@b.ro" });
    expect(ok.body).toEqual({ data: { email: "a@b.ro" } });

    const denied = await request(app).get("/secret");
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("FORBIDDEN");

    const boom = await request(app).get("/boom");
    expect(boom.status).toBe(500);
    expect(boom.body.error.message).not.toContain("detaliu intern");
  });
});
