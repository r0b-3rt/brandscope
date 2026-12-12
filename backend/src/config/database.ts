import mongoose from "mongoose";
import "../core/db/setup.js";
import { env, isProduction } from "./env.js";
import { logger } from "./logger.js";

export async function connectDatabase(uri: string = env.MONGO_URI): Promise<void> {
  mongoose.connection.on("disconnected", () => logger.warn("MongoDB deconectat"));
  mongoose.connection.on("reconnected", () => logger.info("MongoDB reconectat"));
  // În dezvoltare indexurile se creează singure; în producție rulează `npm run db:indexes`.
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, autoIndex: !isProduction });
  logger.info({ db: mongoose.connection.name }, "MongoDB conectat");
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}

export async function pingDatabase(): Promise<boolean> {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) return false;
  try {
    await mongoose.connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}
