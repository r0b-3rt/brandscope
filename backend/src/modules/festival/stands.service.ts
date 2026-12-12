import { conflict, notFound } from "../../core/errors/httpErrors.js";
import { randomToken } from "../../core/utils/crypto.js";
import { hashSecret } from "../../core/utils/password.js";
import { festivalStands } from "../live/live.service.js";
import { StandModel } from "../live/stands.model.js";
import { OrganizationModel } from "../organizations/organizations.model.js";

/**
 * Standurile festivalului: le creează adminul festivalului, câte unul (sau mai multe) pentru fiecare brand.
 * Fiecare stand are un ESP32 care trimite numărătoarea la POST /api/sensors/:standId/counts cu cheia standului
 * (antetul X-Sensor-Key). Cheia se afișează o singură dată, la creare sau la schimbare; în bază e doar hash-ul.
 */

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Brandurile din platformă, ca adminul festivalului să aleagă cui îi dă standul. */
export async function searchBrands(q: string | undefined) {
  const brands = await OrganizationModel.find({ type: "BRAND", ...(q ? { name: new RegExp(escapeRegex(q), "i") } : {}) })
    .select("name niche").sort({ name: 1 }).limit(20).lean();
  return brands.map((b) => ({ id: String(b._id), name: b.name, niche: b.niche ?? null }));
}

export interface StandInput {
  brandId: string;
  name: string;
  /** Poziția pe harta festivalului, 0–1 (stânga-sus = 0,0). */
  x: number;
  y: number;
  /** Taxa standului, în bani. */
  fee?: number;
}

/** Cheie nouă pentru ESP32 (lungă și aleatoare; nu se poate ghici). */
async function newSensorKey() {
  const key = `bs_${randomToken(24)}`;
  return { key, hash: await hashSecret(key) };
}

function describe(stand: Awaited<ReturnType<typeof festivalStands>>[number]) {
  return {
    id: String(stand._id), name: stand.name, brandId: String(stand.brandId), brandName: stand.brandName,
    x: stand.x, y: stand.y, fee: stand.fee, calibration: stand.calibration, lastSeenAt: stand.lastSeenAt ?? null,
  };
}

async function standView(festivalId: string, standId: string) {
  const stand = (await festivalStands(festivalId)).find((s) => String(s._id) === standId);
  if (!stand) throw notFound("Standul nu există.");
  return describe(stand);
}

export async function listStands(festivalId: string) {
  return (await festivalStands(festivalId)).map(describe);
}

export async function createStand(festivalId: string, input: StandInput) {
  if (!await OrganizationModel.exists({ _id: input.brandId, type: "BRAND" })) throw notFound("Brandul nu există.");
  if (await StandModel.exists({ festivalId, name: input.name.trim() })) throw conflict("Există deja un stand cu acest nume la festival.");
  const { key, hash } = await newSensorKey();
  const stand = await StandModel.create({
    festivalId, brandId: input.brandId, name: input.name.trim(), x: input.x, y: input.y, fee: input.fee ?? 0, sensorKeyHash: hash,
  });
  return { ...(await standView(festivalId, String(stand._id))), sensor: sensorSetup(String(stand._id), key) };
}

export async function updateStand(
  festivalId: string, standId: string,
  input: Partial<Pick<StandInput, "name" | "x" | "y" | "fee">> & { calibration?: number },
) {
  const stand = await StandModel.findOne({ _id: standId, festivalId });
  if (!stand) throw notFound("Standul nu există.");
  if (input.name && input.name.trim() !== stand.name && await StandModel.exists({ festivalId, name: input.name.trim() })) {
    throw conflict("Există deja un stand cu acest nume la festival.");
  }
  stand.set(Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)));
  await stand.save();
  return standView(festivalId, standId);
}

/** Cheie nouă pentru ESP32 (de ex. dacă s-a pierdut). Cea veche nu mai e acceptată. */
export async function rotateSensorKey(festivalId: string, standId: string) {
  const { key, hash } = await newSensorKey();
  const updated = await StandModel.updateOne({ _id: standId, festivalId }, { $set: { sensorKeyHash: hash } });
  if (!updated.matchedCount) throw notFound("Standul nu există.");
  return { ...(await standView(festivalId, standId)), sensor: sensorSetup(standId, key) };
}

/** Ce trebuie pus în ESP32. */
function sensorSetup(standId: string, key: string) {
  return {
    standId,
    key,
    endpoint: `/api/sensors/${standId}/counts`,
    header: "X-Sensor-Key",
    note: "Cheia se afișează o singură dată. Dacă se pierde, generează una nouă.",
  };
}
