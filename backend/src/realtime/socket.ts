import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { AUTH_COOKIE } from "../config/constants.js";
import { corsOptions } from "../config/cors.js";
import { logger } from "../config/logger.js";
import { resolveAuth } from "../core/middleware/authenticate.js";
import type { AuthContext } from "../core/types/express.js";
import { heatmap } from "../modules/live/live.service.js";
import { StandModel } from "../modules/live/stands.model.js";
import { liveRole } from "../modules/live/liveAccess.js";

/**
 * Camere: `festival:<id>` (conturile festivalului cu acces la statistici), `stand:<id>`
 * (festivalul sau brandul care deține standul) și `live:<festivalId>` (live-ul comun: festival, branduri,
 * ambasadori, admini; vezi liveAccess.ts). Evenimente: `traffic:update`, `heatmap:update`, `post:new`.
 */
let io: Server | null = null;
const heatmapTimers = new Map<string, NodeJS.Timeout>();
const HEATMAP_THROTTLE_MS = 1000;

function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(";") ?? []) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return undefined;
}

async function canJoinStand(auth: AuthContext, standId: string): Promise<boolean> {
  if (!/^[a-f0-9]{24}$/i.test(standId)) return false;
  if (auth.organizationType === "FESTIVAL") {
    return auth.canViewStats && Boolean(await StandModel.exists({ _id: standId, festivalId: auth.organizationId }));
  }
  if (auth.organizationType === "BRAND") return Boolean(await StandModel.exists({ _id: standId, brandId: auth.organizationId }));
  return false;
}

export function attachRealtime(server: HttpServer): Server {
  io = new Server(server, { path: "/socket.io", cors: { origin: corsOptions.origin as string[], credentials: true } });
  io.use(async (socket, next) => {
    const token = readCookie(socket.handshake.headers.cookie, AUTH_COOKIE)
      ?? (typeof socket.handshake.auth?.token === "string" ? socket.handshake.auth.token : undefined);
    const auth = await resolveAuth(token).catch(() => null);
    if (!auth) return next(new Error("UNAUTHORIZED"));
    socket.data.auth = auth;
    next();
  });
  io.on("connection", (socket: Socket) => {
    const auth = socket.data.auth as AuthContext;
    if (auth.organizationType === "FESTIVAL" && auth.canViewStats) void socket.join(`festival:${auth.organizationId}`);
    socket.on("stand:join", async (standId: unknown, ack?: (r: { ok: boolean }) => void) => {
      const ok = typeof standId === "string" && (await canJoinStand(auth, standId).catch(() => false));
      if (ok) await socket.join(`stand:${standId}`);
      if (typeof ack === "function") ack({ ok });
    });
    // live-ul comun al unui festival (aceleași date pentru toți participanții)
    socket.on("live:join", async (festivalId: unknown, ack?: (r: { ok: boolean }) => void) => {
      const ok = typeof festivalId === "string" && /^[a-f0-9]{24}$/i.test(festivalId)
        && (await liveRole(auth, festivalId).then(() => true, () => false));
      if (ok) await socket.join(`live:${festivalId}`);
      if (typeof ack === "function") ack({ ok });
    });
    socket.on("live:leave", (festivalId: unknown) => {
      if (typeof festivalId === "string") void socket.leave(`live:${festivalId}`);
    });
    socket.on("stand:leave", (standId: unknown) => {
      if (typeof standId === "string") void socket.leave(`stand:${standId}`);
    });
  });
  return io;
}

export async function closeRealtime(): Promise<void> {
  for (const t of heatmapTimers.values()) clearTimeout(t);
  heatmapTimers.clear();
  await io?.close();
  io = null;
}

export interface TrafficPoint {
  minute: Date;
  count: number;
  estimate: number;
  source: string;
}

/** Trimite minutele noi și, cel mult o dată pe secundă per festival, harta recalculată. */
export function emitTraffic(festivalId: string, standId: string, points: TrafficPoint[]): void {
  if (!io) return;
  io.to(`festival:${festivalId}`).to(`stand:${standId}`).to(`live:${festivalId}`).emit("traffic:update", { standId, points });
  if (heatmapTimers.has(festivalId)) return;
  heatmapTimers.set(festivalId, setTimeout(() => {
    heatmapTimers.delete(festivalId);
    heatmap(festivalId)
      .then((data) => io?.to(`festival:${festivalId}`).to(`live:${festivalId}`).emit("heatmap:update", data))
      .catch((error: unknown) => logger.warn({ error: String(error) }, "Harta de trafic nu a putut fi trimisă."));
  }, HEATMAP_THROTTLE_MS));
}

/** Un ambasador a postat un clip dintr-o campanie a festivalului: toți cei din live îl văd imediat. */
export function emitLivePost(festivalId: string, post: { submissionId: string; creatorId: string; campaignId: string; platform: string; postedAt: Date; url: string }): void {
  io?.to(`festival:${festivalId}`).to(`live:${festivalId}`).emit("post:new", post);
}
