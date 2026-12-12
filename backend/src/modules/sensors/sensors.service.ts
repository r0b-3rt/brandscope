import type { Types } from "mongoose";
import type { SensorSource } from "../../core/db/enums.js";
import { truncateToMinute } from "../../core/db/fields.js";
import { compareSecret } from "../../core/utils/password.js";
import { emitTraffic } from "../../realtime/socket.js";
import { StandModel } from "../live/stands.model.js";
import { SensorCountModel } from "./sensorCounts.model.js";

const MAX_AGE_MS = 24 * 3_600_000;
const MAX_FUTURE_MS = 2 * 60_000;

export interface SensorStand {
  _id: Types.ObjectId;
  festivalId: Types.ObjectId;
  calibration: number;
}

/** Verifică X-Sensor-Key față de hash-ul bcrypt al standului. Orice nepotrivire: null (fără detalii). */
export async function authenticateSensor(standId: string, key: string | undefined): Promise<SensorStand | null> {
  if (!key || key.length > 200) return null;
  const stand = await StandModel.findById(standId).select("+sensorKeyHash festivalId calibration").lean();
  if (!stand?.sensorKeyHash || !(await compareSecret(key, stand.sensorKeyHash))) return null;
  return { _id: stand._id, festivalId: stand.festivalId, calibration: stand.calibration };
}

/**
 * Salvează numerele pe minut. Aceeași (stand, minută, sursă) se numără o singură dată:
 * o retrimitere nu schimbă valoarea salvată. ESP32 și simulatorul folosesc același serviciu.
 */
export async function ingestCounts(
  stand: SensorStand,
  counts: { minute: Date; count: number }[],
  source: SensorSource,
  now = new Date(),
) {
  const valid = new Map<number, number>();
  let rejected = 0;
  for (const c of counts) {
    const minute = truncateToMinute(c.minute);
    const age = now.getTime() - minute.getTime();
    if (Number.isNaN(minute.getTime()) || age > MAX_AGE_MS || age < -MAX_FUTURE_MS) rejected++;
    else if (!valid.has(minute.getTime())) valid.set(minute.getTime(), c.count);
  }
  if (!valid.size) return { accepted: 0, duplicates: 0, rejected };

  const entries = [...valid.entries()];
  const result = await SensorCountModel.bulkWrite(
    entries.map(([minute, count]) => ({
      updateOne: {
        filter: { standId: stand._id, minute: new Date(minute), source },
        update: { $setOnInsert: { count } },
        upsert: true,
      },
    })),
    { ordered: false },
  ).catch((error: { code?: number; result?: { upsertedCount?: number }; writeErrors?: { code: number }[] }) => {
    // Două cereri simultane pentru aceeași minută: a doua primește E11000, deci e un duplicat.
    if (error.writeErrors?.every((e) => e.code === 11000)) return { upsertedCount: error.result?.upsertedCount ?? 0, upsertedIds: {} };
    throw error;
  });

  const upsertedIds = (result as { upsertedIds?: Record<number, unknown> }).upsertedIds ?? {};
  const inserted = Object.keys(upsertedIds).map((i) => entries[Number(i)]!);
  await StandModel.updateOne({ _id: stand._id }, { lastSeenAt: now });
  if (inserted.length) {
    emitTraffic(String(stand.festivalId), String(stand._id), inserted.map(([minute, count]) => ({
      minute: new Date(minute), count, estimate: Math.round(count * stand.calibration * 10) / 10, source,
    })));
  }
  return { accepted: result.upsertedCount, duplicates: entries.length - result.upsertedCount, rejected };
}
