import mongoose, { type ClientSession } from "mongoose";

let supported: boolean | null = null;

/** Tranzacțiile merg doar pe replica set (Atlas da; MongoDB-ul local din docker, nu). */
async function transactionsSupported(): Promise<boolean> {
  if (supported !== null) return supported;
  const db = mongoose.connection.db;
  if (!db) return false;
  const hello = await db.admin().command({ hello: 1 });
  supported = Boolean(hello.setName || hello.msg === "isdbgrid");
  return supported;
}

/** Pentru teste, când se schimbă conexiunea. */
export function resetTransactionSupportCache(): void {
  supported = null;
}

/**
 * Rulează `fn` într-o tranzacție când baza o permite. Altfel `session` e null și apelantul
 * trebuie să-și curețe singur ce a creat dacă un pas pică.
 */
export async function withOptionalTransaction<T>(fn: (session: ClientSession | null) => Promise<T>): Promise<T> {
  if (!(await transactionsSupported())) return fn(null);
  return mongoose.connection.transaction((session) => fn(session));
}
