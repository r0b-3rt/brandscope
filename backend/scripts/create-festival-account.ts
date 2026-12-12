/**
 * Creează contul festivalului (nu există sign-up public pentru festival).
 *
 *   npm run create-festival -- --email org@festival.ro --name "Beach, Please!"
 *   npm run create-festival -- --email coleg@festival.ro --member [--name "Beach, Please!"] [--no-stats]
 *
 * Codul de acces se afișează o singură dată. Intrarea se face din pagina de login: email + cod.
 */
import { parseArgs } from "node:util";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { addFestivalMember, createFestivalAccount } from "../src/modules/organizations/festivalAccounts.service.js";

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    member: { type: "boolean", default: false },
    "no-stats": { type: "boolean", default: false },
  },
});

if (!values.email || (!values.member && !values.name)) {
  console.error(
    'Folosire:\n  npm run create-festival -- --email x@y.ro --name "Nume festival"\n  npm run create-festival -- --email coleg@y.ro --member [--name "Nume festival"] [--no-stats]',
  );
  process.exit(1);
}

await connectDatabase();
try {
  const result = values.member
    ? await addFestivalMember(values.email, values.name, !values["no-stats"])
    : await createFestivalAccount(values.email, values.name!);
  console.log(`
✔ Cont ${result.role === "OWNER" ? "de festival creat" : "de coleg adăugat"}: ${result.organizationName}
  Email: ${result.email}
  Cod de acces: ${result.accessCode}

  Notează codul ACUM: nu se mai afișează și nu poate fi recuperat.
  Intră din pagina de login cu emailul și codul de mai sus (codul ține loc de parolă).
`);
} catch (err) {
  console.error(`✘ ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
