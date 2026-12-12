import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { allModels, syncAllIndexes } from "../src/models/index.js";

await connectDatabase();
try {
  const dropped = await syncAllIndexes();
  for (const m of allModels) {
    const indexes = await m.collection.indexes();
    const name = m.collection.collectionName;
    const removed = dropped[name] ?? [];
    console.log(`${name}: ${indexes.map((i) => i.name).join(", ")}${removed.length ? ` (șterse: ${removed.join(", ")})` : ""}`);
  }
} finally {
  await disconnectDatabase();
}
