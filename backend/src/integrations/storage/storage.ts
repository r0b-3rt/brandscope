import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import path from "node:path";
import { env } from "../../config/env.js";

export function storagePath(relativePath: string): string {
  const root = path.resolve(env.STORAGE_DIR ?? path.join(import.meta.dirname, "../../../storage"));
  // Datele de demo mai vechi includ segmentul „storage/” în calea din MongoDB.
  const absolute = path.resolve(root, relativePath.replace(/^storage[/\\]/, ""));
  if (!absolute.startsWith(root + path.sep)) throw new Error("Cale de stocare invalidă.");
  return absolute;
}

export async function videoHash(file: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}
