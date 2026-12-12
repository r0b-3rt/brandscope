/**
 * Creează contul unui festival din linia de comandă (același lucru ca panoul de admin: POST /api/admin/festivals).
 *
 *   npm run create-festival -- --email org@festival.ro --name "Beach, Please!"
 *   npm run create-festival -- --email coleg@festival.ro --member --name "Beach, Please!" [--no-stats]
 *
 * Nu se stabilește nicio parolă: persoana primește pe email un link de activare (valabil 7 zile)
 * și își alege singură parola. Linkul se afișează și aici, pentru cazul în care emailul nu ajunge.
 */
import { parseArgs } from "node:util";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { OrganizationModel } from "../src/modules/organizations/organizations.model.js";
import { addFestivalMember, createFestival } from "../src/modules/organizations/festivalAccounts.service.js";

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    member: { type: "boolean", default: false },
    "no-stats": { type: "boolean", default: false },
  },
});

if (!values.email || !values.name) {
  console.error(
    'Folosire:\n  npm run create-festival -- --email x@y.ro --name "Nume festival"\n  npm run create-festival -- --email coleg@y.ro --member --name "Nume festival" [--no-stats]',
  );
  process.exit(1);
}

await connectDatabase();
try {
  let result;
  if (values.member) {
    const festivals = await OrganizationModel.find({ type: "FESTIVAL", name: values.name.trim() }).select("_id").limit(2).lean();
    if (festivals.length !== 1) throw new Error(festivals.length ? "Există mai multe festivaluri cu acest nume." : "Nu am găsit festivalul.");
    result = await addFestivalMember(String(festivals[0]!._id), { email: values.email, canViewStats: !values["no-stats"] }, true);
  } else {
    result = await createFestival({ name: values.name, adminEmail: values.email }, true);
  }
  console.log(`
✔ ${result.role === "OWNER" ? "Festival creat" : "Coleg adăugat"}: ${result.organizationName}
  Email: ${result.email} (i-am trimis linkul de activare)
  Link de activare (7 zile, o singură folosire): ${result.activationLink}
`);
} catch (err) {
  console.error(`✘ ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
