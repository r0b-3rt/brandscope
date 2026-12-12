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

export async function connectTestDb(name: string): Promise<void> {
  await mongoose.connect(`${baseUri}/brandscope-test-${name}-${process.pid}-${Date.now()}`, { autoIndex: false });
  await syncAllIndexes();
}

export async function dropTestDb(): Promise<void> {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
