import mongoose from "mongoose";

/**
 * Fiecare rulare `npm test` are baza ei (`brandscope-test-run-<timestamp>`), comună fișierelor din rulare
 * (care rulează pe rând). Așa două rulări simultane nu își golesc una alteia datele.
 *
 * Containerul MongoDB are limita de 1024 de fișiere deschise, iar fiecare colecție și fiecare index e un fișier:
 * o bază nouă pentru fiecare fișier de test sau bazele uitate după rulări întrerupte făceau MongoDB să cadă
 * („Too many open files”). De aceea folosim o singură bază pe rulare și ștergem bazele de test mai vechi de 10 minute.
 */
const baseUri = process.env.MONGO_TEST_URI ?? "mongodb://127.0.0.1:27017";

async function withAdmin(fn: (connection: mongoose.Connection) => Promise<void>): Promise<void> {
  let connection: mongoose.Connection | null = null;
  try {
    connection = await mongoose.createConnection(`${baseUri}/admin`, { serverSelectionTimeoutMS: 1500 }).asPromise();
    await fn(connection);
  } catch {
    // Fără MongoDB, testele cu bază de date se sar oricum.
  } finally {
    await connection?.close();
  }
}

export default async function setup(): Promise<() => Promise<void>> {
  const name = `brandscope-test-run-${Date.now()}`;
  process.env.BRANDSCOPE_TEST_DB = name; // moștenit de procesele de test pornite după acest pas

  await withAdmin(async (connection) => {
    const { databases } = await connection.db!.admin().listDatabases({ nameOnly: true });
    const cutoff = Date.now() - 10 * 60_000;
    for (const db of databases) {
      const created = Number(/^brandscope-test-.+-(\d{13})$/.exec(db.name)?.[1]);
      if (created && created < cutoff) await connection.useDb(db.name).dropDatabase();
    }
  });

  return () => withAdmin((connection) => connection.useDb(name).dropDatabase().then(() => undefined));
}
