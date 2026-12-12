/**
 * Date de demo: npm run seed
 * Se poate rula de oricâte ori: șterge doar datele conturilor @demo.brandscope.ro și le recreează,
 * cu date relative la ziua de azi.
 */
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { isProduction } from "../src/config/env.js";
import { bucharestParts } from "../src/core/utils/dates.js";
import { runDemoSeed } from "../src/db/seeds/demo.seed.js";
import { syncAllIndexes } from "../src/models/index.js";

if (isProduction && !process.argv.includes("--force")) {
  console.error("Seed-ul nu rulează în producție fără --force.");
  process.exit(1);
}

await connectDatabase();
try {
  await syncAllIndexes();
  const started = Date.now();
  const s = await runDemoSeed();
  const p = bucharestParts(s.now);

  console.log(`\n✔ Seed gata în ${((Date.now() - started) / 1000).toFixed(1)} s (șterse înainte: ${s.removed} documente)`);
  console.log(`  Data de referință: ${p.day}.${p.month}.${p.year}, ${p.hour}:${String(p.minute).padStart(2, "0")} (București)\n`);
  console.table(s.counts);
  console.log("\nConturi de test (parola e aceeași pentru toți, în afară de festival):");
  console.table(s.accounts.map((a) => ({ rol: a.role, nume: a.name, email: a.email, parolă: a.password })));
  console.log(`\nCampania pentru fluxul live (v1.mp4 → v2.mp4): ${s.liveCampaignId}`);
  console.log(`Senzor de test: stand ${s.sensorKey.stand} (${s.sensorKey.standId}), X-Sensor-Key: ${s.sensorKey.key}`);
  const e = s.iuliaEffect;
  console.log(
    `Scenariul Iulia SCS × Cartofiseria (alaltăieri, 19:00): ${e.beforePerHour}/oră înainte → ${e.afterPerHour}/oră după` +
      (e.change !== null ? ` (+${Math.round(e.change * 100)}%)` : "") +
      `. ${e.disclaimer}\n`,
  );
} finally {
  await disconnectDatabase();
}
