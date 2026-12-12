/**
 * Simulator de trafic pentru demo: npm run simulate
 *
 * Găsește standurile festivalului de demo (după `npm run seed`) și trimite, ca un ESP32,
 * numărul de dispozitive pe minut la POST /api/sensors/:id/counts, cu source=SIMULATOR.
 * Trimite prin HTTP, ca serverul pornit să emită actualizările pe socket.io.
 *
 * Opțiuni:
 *   --api http://localhost:4000/api   adresa API-ului (implicit portul din .env)
 *   --scale 10                        înmulțește traficul (implicit 10, ca harta să se miște; 1 = ca în seed)
 *   --boost cartofiseria              triplează traficul unui stand (efectul unei postări)
 *   --once                            trimite doar ultimele 15 minute și se oprește
 */
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { env } from "../src/config/env.js";
import { bucharestParts } from "../src/core/utils/dates.js";
import { FESTIVAL, HOURLY_PROFILE, SPONSORS } from "../src/db/seeds/data.js";
import { StandModel } from "../src/modules/live/stands.model.js";
import { OrganizationModel } from "../src/modules/organizations/organizations.model.js";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const api = (arg("api") ?? `http://localhost:${env.PORT}/api`).replace(/\/$/, "");
const scale = Number(arg("scale") ?? 10);
const boost = arg("boost");
const once = process.argv.includes("--once");
if (!Number.isFinite(scale) || scale <= 0) throw new Error("--scale trebuie să fie un număr pozitiv.");
if (boost && !SPONSORS.some((s) => s.key === boost)) throw new Error(`--boost: standuri posibile: ${SPONSORS.map((s) => s.key).join(", ")}`);

await connectDatabase();
const festival = await OrganizationModel.findOne({ type: "FESTIVAL", name: FESTIVAL.name }).select("_id").lean();
const stands = festival ? await StandModel.find({ festivalId: festival._id }).select("name").lean() : [];
await disconnectDatabase();

const targets = stands.flatMap((stand) => {
  const seed = SPONSORS.find((s) => s.name === stand.name);
  return seed ? [{ id: String(stand._id), name: stand.name, key: `senzor-${seed.key}-demo`, popularity: seed.stand.popularity * (seed.key === boost ? 3 : 1) }] : [];
});
if (!targets.length) {
  console.error("Nu am găsit standurile de demo. Rulează întâi `npm run seed`.");
  process.exit(1);
}

/** Câte dispozitive într-un minut: media orei din profil, cu zgomot. Noaptea rămâne puțin trafic. */
function countFor(minute: Date, popularity: number): number {
  const perHour = (HOURLY_PROFILE[bucharestParts(minute).hour] ?? 4) * popularity * scale;
  const mean = perHour / 60;
  // Poisson simplu (Knuth) — suficient pentru valori mici.
  let k = 0, p = 1;
  const limit = Math.exp(-Math.min(mean, 50));
  do { k++; p *= Math.random(); } while (p > limit);
  return k - 1 + (mean > 50 ? Math.round(mean - 50) : 0);
}

const minuteStart = (t: number) => new Date(Math.floor(t / 60_000) * 60_000);

async function send(target: (typeof targets)[number], minutes: Date[]) {
  const counts = minutes.map((m) => ({ minute: m.toISOString(), count: countFor(m, target.popularity) }));
  try {
    const res = await fetch(`${api}/sensors/${target.id}/counts`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-sensor-key": target.key },
      body: JSON.stringify({ counts, source: "SIMULATOR" }),
    });
    const body = (await res.json().catch(() => ({}))) as { data?: { accepted: number; duplicates: number }; error?: { message: string } };
    if (!res.ok) return `${target.name}: ${res.status} ${body.error?.message ?? ""}`;
    return `${target.name}: +${counts.reduce((s, c) => s + c.count, 0)} (${body.data?.accepted} noi, ${body.data?.duplicates} dubluri)`;
  } catch (err) {
    return `${target.name}: API-ul nu răspunde la ${api} (${(err as Error).message})`;
  }
}

// 1) Ultimele 15 minute încheiate, ca harta să aibă date imediat.
const now = Date.now();
const backfill = Array.from({ length: 15 }, (_, i) => minuteStart(now - (15 - i) * 60_000));
console.log(`Simulator → ${api} · ${targets.length} standuri · scale ${scale}${boost ? ` · boost ${boost}` : ""}`);
console.log((await Promise.all(targets.map((t) => send(t, backfill)))).join("\n"));
if (once) process.exit(0);

// 2) Apoi, la fiecare minut, minutul care tocmai s-a încheiat.
console.log("\nTrimit în fiecare minut. Oprește cu Ctrl+C.");
const tick = async () => {
  const minute = minuteStart(Date.now() - 60_000);
  const lines = await Promise.all(targets.map((t) => send(t, [minute])));
  console.log(`[${minute.toISOString().slice(11, 16)} UTC] ${lines.join(" · ")}`);
};
setTimeout(() => {
  void tick();
  setInterval(() => void tick(), 60_000);
}, 60_000 - (Date.now() % 60_000) + 2_000);
