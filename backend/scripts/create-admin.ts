/**
 * Creează un admin BrandScope (echipa care creează conturile de festival). Nu există altă cale pentru primul admin:
 * nu are înscriere publică, iar API-ul de admini cere deja un admin logat.
 *
 *   npm run create-admin -- --email tu@brandscope.ro
 *
 * Adminul primește pe email un link de activare (valabil 7 zile) și își alege singur parola;
 * linkul se afișează și aici. Apoi intră în cont și creează festivaluri (POST /api/admin/festivals).
 */
import { parseArgs } from "node:util";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { createAdmin } from "../src/modules/organizations/festivalAccounts.service.js";

const { values } = parseArgs({ options: { email: { type: "string" } } });
if (!values.email) {
  console.error("Folosire:\n  npm run create-admin -- --email tu@brandscope.ro");
  process.exit(1);
}

await connectDatabase();
try {
  const result = await createAdmin(values.email, true);
  console.log(`
✔ Admin BrandScope creat
  Email: ${result.email} (i-am trimis linkul de activare)
  Link de activare (7 zile, o singură folosire): ${result.activationLink}
`);
} catch (err) {
  console.error(`✘ ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
