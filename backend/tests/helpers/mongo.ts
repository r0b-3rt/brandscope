import mongoose from "mongoose";
import { syncAllIndexes } from "../../src/models/index.js";

/** Bază temporară pe MongoDB-ul din docker. Fără MongoDB pornit, testele care o folosesc se sar. */
const baseUri = process.env.MONGO_TEST_URI ?? "mongodb://127.0.0.1:27017";

export async function mongoAvailable(): Promise<boolean> {
  try {
    const probe = await mongoose.createConnection(`${baseUri}/admin`, { serverSelectionTimeoutMS: 1500 }).asPromise();
    await probe.close();
    return true;
  } catch {
    console.warn(`MongoDB indisponibil la ${baseUri}; testele cu bază de date sunt sărite.`);
    return false;
  }
}

/**
 * O singură bază pe rulare (numele vine din tests/globalSetup.ts), golită între fișierele de test, care rulează pe rând.
 * O bază nouă pe fișier crea ~66 de fișiere WiredTiger care rămân deschise o vreme și după ștergere;
 * containerul MongoDB are limita de 1024 de fișiere deschise și cădea („Too many open files”).
 */
const TEST_DB = process.env.BRANDSCOPE_TEST_DB ?? `brandscope-test-run-${Date.now()}`;

async function clearCollections(): Promise<void> {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

export async function connectTestDb(_name: string): Promise<void> {
  await mongoose.connect(`${baseUri}/${TEST_DB}`, { autoIndex: false });
  await clearCollections();
  await syncAllIndexes();
}

export async function dropTestDb(): Promise<void> {
  await clearCollections();
  await mongoose.disconnect();
}
