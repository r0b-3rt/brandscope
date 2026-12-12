import { TIMEZONE } from "../../config/constants.js";
import { COMPONENT_LABELS, type ScoreComponent, formatLei } from "../../core/utils/metrics.js";

/**
 * Pagina minimă de print pentru PDF. Primește aceleași date înghețate ca pagina interactivă.
 * Tot textul trece prin `esc`: vine din brief, din AI sau de la utilizatori.
 */

type Json = Record<string, any>;

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const num = (v: unknown) => (typeof v === "number" ? v.toLocaleString("ro-RO") : "indisponibil");
const pct = (v: unknown) => (typeof v === "number" ? `${(v * 100).toLocaleString("ro-RO", { maximumFractionDigits: 1 })}%` : "indisponibil");
const date = (v: unknown) =>
  v ? new Date(v as string).toLocaleString("ro-RO", { timeZone: TIMEZONE, dateStyle: "medium", timeStyle: "short" }) : "—";
const second = (s: unknown) =>
  typeof s === "number" ? `▶ ${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "";
const MILESTONES: Record<string, string> = { "24H": "la 24 de ore", "7D": "la 7 zile", MANUAL: "generat la cerere" };
const METRICS: [string, string][] = [["views", "Vizualizări"], ["likes", "Like-uri"], ["comments", "Comentarii"], ["shares", "Distribuiri"], ["saves", "Salvări"]];

function historyChart(history: { capturedAt: string; views: number }[]): string {
  if (history.length < 2) return "";
  const w = 640, h = 160, pad = 8;
  const t0 = new Date(history[0]!.capturedAt).getTime();
  const t1 = new Date(history.at(-1)!.capturedAt).getTime() || t0 + 1;
  const max = Math.max(...history.map((p) => p.views), 1);
  const pts = history
    .map((p) => {
      const x = pad + ((new Date(p.capturedAt).getTime() - t0) / Math.max(t1 - t0, 1)) * (w - 2 * pad);
      const y = h - pad - (p.views / max) * (h - 2 * pad);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="Vizualizări în timp">
    <polyline points="${pts}" fill="none" stroke="#111" stroke-width="2"/>
    <text x="${pad}" y="14" class="axis">${esc(num(max))}</text>
    <text x="${pad}" y="${h - 2}" class="axis">${esc(date(history[0]!.capturedAt))}</text>
    <text x="${w - pad}" y="${h - 2}" class="axis" text-anchor="end">${esc(date(history.at(-1)!.capturedAt))}</text>
  </svg>`;
}

export function renderReportHtml(report: { id: string; milestone: string; score: number | null }, data: Json): string {
  const isSample = data.source !== "REAL";
  const score = data.score ?? {};
  const components = Object.entries((score.components ?? {}) as Record<ScoreComponent, { value: number | null; effectiveWeight: number }>);
  const missing = ((score.missing ?? []) as ScoreComponent[]).map((k) => COMPONENT_LABELS[k] ?? k);
  const brief = data.brief ?? { requirements: [] };
  const narrative = data.narrative ?? {};
  const effect = data.trafficEffect;
  const list = (items: unknown) =>
    Array.isArray(items) && items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : "";

  return `<!doctype html>
<html lang="ro"><head><meta charset="utf-8"><title>Raport ${esc(data.campaign?.title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: "Helvetica Neue", Arial, sans-serif; color: #111; margin: 0; font-size: 12px; line-height: 1.45; }
  h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 14px; margin: 22px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
  .muted { color: #555; } .badge { display: inline-block; border: 1px solid #b45309; color: #b45309; border-radius: 4px; padding: 1px 6px; font-size: 11px; }
  .top { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; }
  .score { text-align: right; } .score b { font-size: 40px; line-height: 1; }
  table { border-collapse: collapse; width: 100%; } td, th { text-align: left; padding: 4px 6px; border-bottom: 1px solid #eee; vertical-align: top; }
  th { font-weight: 600; color: #333; } .num { text-align: right; font-variant-numeric: tabular-nums; }
  .grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; } .tile { border: 1px solid #ddd; border-radius: 6px; padding: 8px; }
  .tile b { display: block; font-size: 16px; } .ok { color: #166534; } .ko { color: #b91c1c; }
  .chart { width: 100%; height: 160px; } .axis { font-size: 10px; fill: #555; }
  section { break-inside: avoid; }
</style></head><body>
<div class="top">
  <div>
    <h1>${esc(data.campaign?.title)}</h1>
    <div>${esc(data.creator?.name)} · ${esc(data.platform)} · postat ${esc(date(data.postedAt))}</div>
    <div class="muted">Raport ${esc(MILESTONES[report.milestone] ?? report.milestone)} · cifre până la ${esc(date(data.capturedAt ?? data.asOf))}</div>
    ${isSample ? '<p><span class="badge">Date de exemplu</span> Cifrele nu provin din API-ul platformei.</p>' : ""}
  </div>
  <div class="score"><b>${report.score === null ? "—" : esc(report.score.toLocaleString("ro-RO"))}</b><div class="muted">nota din 10</div></div>
</div>

<section><h2>Cifre</h2>
  <div class="grid">${METRICS.map(([k, label]) => `<div class="tile">${esc(label)}<b>${esc(num(data.metrics?.[k]))}</b></div>`).join("")}</div>
  <p>Engagement: <b>${esc(pct(data.engagementRate))}</b> · Progres față de obiectiv (${esc(num(data.expectedViews))} vizualizări): <b>${esc(pct(data.viewsProgress))}</b></p>
  ${historyChart(data.history ?? [])}
</section>

<section><h2>Comparație cu reclamele plătite</h2>
  <p>Cu ${esc(formatLei(data.adsBudget ?? 0))} la un CPM de ${esc(formatLei(data.cpm ?? 0))}, reclamele ar fi adus aproximativ
  <b>${esc(num(typeof data.ads?.adViews === "number" ? Math.round(data.ads.adViews) : null))}</b> vizualizări.
  Postarea a adus <b>${esc(data.ads?.label ?? "indisponibil")}</b> față de reclame.</p>
</section>

<section><h2>Nota 0–10</h2>
  <table><tr><th>Componentă</th><th class="num">Valoare</th><th class="num">Greutate folosită</th></tr>
  ${components.map(([k, c]) => `<tr><td>${esc(COMPONENT_LABELS[k as ScoreComponent] ?? k)}</td><td class="num">${esc(c.value === null ? "indisponibil" : pct(c.value))}</td><td class="num">${esc(pct(c.effectiveWeight))}</td></tr>`).join("")}
  </table>
  ${missing.length ? `<p class="muted">Componente lipsă, cu greutatea împărțită proporțional între celelalte: ${esc(missing.join(", "))}.</p>` : ""}
</section>

<section><h2>Brief: ${esc(brief.passed ?? "—")} din ${esc(brief.total ?? 0)} cerințe</h2>
  <table>${(brief.requirements ?? []).map((r: Json) => `<tr>
    <td class="${r.passed ? "ok" : "ko"}">${r.passed === null ? "?" : r.passed ? "✓" : "✕"}</td>
    <td>${esc(r.text)}<div class="muted">${esc(r.evidence)}</div></td><td class="num">${esc(second(r.second))}</td></tr>`).join("")}
  </table>
  ${brief.summary ? `<p>${esc(brief.summary)}</p>` : ""}
</section>

${data.tracking || data.sales || effect ? `<section><h2>Link, cod și trafic</h2>
  ${data.tracking ? `<p>Click-uri pe linkul <b>/r/${esc(data.tracking.code)}</b>: <b>${esc(num(data.tracking.clicks))}</b>${data.tracking.discountCode ? ` · cod ${esc(data.tracking.discountCode)}` : ""}</p>` : ""}
  ${data.sales ? `<p>Folosiri ale codului în vânzări: <b>${esc(num(data.sales.codeUses))}</b> · valoare ${esc(formatLei(data.sales.codeRevenue ?? 0))}</p>` : ""}
  ${effect ? `<p>Estimare de trafic la stand: <b>${esc(num(effect.beforePerHour))}</b>/oră în ora dinainte de postare → <b>${esc(num(effect.afterPerHour))}</b>/oră în cele 3 ore de după${typeof effect.change === "number" ? ` (${effect.change >= 0 ? "+" : ""}${esc(pct(effect.change))})` : ""}.</p>
  <p class="muted">${esc(effect.disclaimer)} Estimarea vine din semnale WiFi/BLE, nu e un număr exact de persoane.</p>` : ""}
</section>` : ""}

<section><h2>Concluzii</h2>
  ${narrative.summary ? `<p>${esc(narrative.summary)}</p>` : ""}
  ${Array.isArray(narrative.strengths) && narrative.strengths.length ? `<b>Ce a mers</b>${list(narrative.strengths)}` : ""}
  ${Array.isArray(narrative.improvements) && narrative.improvements.length ? `<b>Ce se poate îmbunătăți</b>${list(narrative.improvements)}` : ""}
  ${narrative.recommendation ? `<p><b>Recomandare:</b> ${esc(narrative.recommendation)}</p>` : ""}
  <p class="muted">Text ${narrative.source === "ai" ? "propus de AI și verificat față de cifrele calculate" : "generat din șablon"}. Raport ${esc(report.id)}, generat ${esc(date(data.generatedAt))}.</p>
</section>
</body></html>`;
}

function barChart(rows: { label: string; value: number }[], aria: string): string {
  if (!rows.length) return "";
  const w = 640, h = 140, pad = 8, gap = 2;
  const max = Math.max(...rows.map((r) => r.value), 1);
  const bw = (w - 2 * pad) / rows.length;
  const bars = rows.map((r, i) => {
    const bh = (r.value / max) * (h - 30);
    return `<rect x="${(pad + i * bw).toFixed(1)}" y="${(h - 16 - bh).toFixed(1)}" width="${Math.max(bw - gap, 1).toFixed(1)}" height="${bh.toFixed(1)}" fill="#111"/>`;
  }).join("");
  return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="${esc(aria)}">${bars}
    <text x="${pad}" y="10" class="axis">${esc(num(max))}</text>
    <text x="${pad}" y="${h - 2}" class="axis">${esc(rows[0]!.label)}</text>
    <text x="${w - pad}" y="${h - 2}" class="axis" text-anchor="end">${esc(rows.at(-1)!.label)}</text></svg>`;
}

/** Raportul de stand (festival): trafic estimat, postările brandului și vânzările încărcate. */
export function renderStandReportHtml(report: { id: string }, data: Json): string {
  const t = data.traffic ?? {};
  const sales = data.sales;
  const day = (v: unknown) => (v ? new Date(v as string).toLocaleDateString("ro-RO", { timeZone: TIMEZONE, dateStyle: "medium" }) : "—");
  const sourceNote = data.source === "SIMULATOR"
    ? '<p><span class="badge">Date simulate</span> Traficul vine din simulator, nu de la senzorul ESP32.</p>'
    : data.source === null ? '<p class="muted">Nu există date de trafic pentru perioada raportului.</p>' : "";
  const posts = (data.posts ?? []) as Json[];
  return `<!doctype html>
<html lang="ro"><head><meta charset="utf-8"><title>Raport stand ${esc(data.stand?.name)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: "Helvetica Neue", Arial, sans-serif; color: #111; margin: 0; font-size: 12px; line-height: 1.45; }
  h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 14px; margin: 22px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
  .muted { color: #555; } .badge { display: inline-block; border: 1px solid #b45309; color: #b45309; border-radius: 4px; padding: 1px 6px; font-size: 11px; }
  table { border-collapse: collapse; width: 100%; } td, th { text-align: left; padding: 4px 6px; border-bottom: 1px solid #eee; vertical-align: top; }
  th { font-weight: 600; color: #333; } .num { text-align: right; font-variant-numeric: tabular-nums; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; } .tile { border: 1px solid #ddd; border-radius: 6px; padding: 8px; }
  .tile b { display: block; font-size: 16px; } .chart { width: 100%; height: 140px; } .axis { font-size: 10px; fill: #555; }
  section { break-inside: avoid; }
</style></head><body>
<h1>${esc(data.stand?.name)}${data.brand?.name && data.brand.name !== data.stand?.name ? ` · ${esc(data.brand.name)}` : ""}</h1>
<div>${esc(data.festival?.name)} · ${esc(day(data.period?.from))} – ${esc(day(data.period?.to))}</div>
<div class="muted">Raport de stand ${esc(report.id.slice(-6))} · generat ${esc(date(data.generatedAt))}</div>
${sourceNote}

<section><h2>Trafic la stand</h2>
  <div class="grid">
    <div class="tile">Total estimat<b>${esc(num(t.total))}</b></div>
    <div class="tile">Medie pe oră<b>${esc(num(t.averagePerHour))}</b></div>
    <div class="tile">Ora de vârf<b>${t.peakHour ? `${esc(String(t.peakHour.localHour).padStart(2, "0"))}:00 · ${esc(num(t.peakHour.estimate))}` : "—"}</b></div>
    <div class="tile">Ore cu date<b>${esc(num(t.hoursWithData))}</b></div>
  </div>
  ${barChart(((t.hourly ?? []) as Json[]).map((h) => ({ label: date(h.at), value: h.estimate })), "Trafic estimat pe oră")}
  ${(t.perDay ?? []).length ? `<table><tr><th>Zi</th><th class="num">Trafic estimat</th></tr>${(t.perDay as Json[]).map((d) => `<tr><td>${esc(day(d.day))}</td><td class="num">${esc(num(d.estimate))}</td></tr>`).join("")}</table>` : ""}
  <p class="muted">${esc(t.label)}</p>
</section>

<section><h2>Postările influencerilor</h2>
  ${posts.length ? `<table><tr><th>Creator</th><th>Campanie</th><th>Postat</th><th class="num">Vizualizări</th><th>Trafic înainte → după</th></tr>
  ${posts.map((p) => `<tr><td>${esc(p.creatorName)}<div class="muted">${esc(p.platform)}</div></td><td>${esc(p.campaignTitle)}</td><td>${esc(date(p.postedAt))}</td>
    <td class="num">${esc(num(p.views))}${p.viewsSource && p.viewsSource !== "REAL" ? ' <span class="badge">exemplu</span>' : ""}</td>
    <td>${p.trafficEffect ? `${esc(num(p.trafficEffect.beforePerHour))}/oră → ${esc(num(p.trafficEffect.afterPerHour))}/oră${typeof p.trafficEffect.change === "number" ? ` (${p.trafficEffect.change >= 0 ? "+" : ""}${esc(pct(p.trafficEffect.change))})` : ""}` : '<span class="muted">date insuficiente</span>'}</td></tr>`).join("")}
  </table><p class="muted">Creșterea după postare poate avea și alte cauze (ora, concertele, vremea).</p>` : '<p class="muted">Brandul nu are postări în campaniile acestui festival.</p>'}
</section>

<section><h2>Vânzări</h2>
  ${sales ? `<div class="grid">
    <div class="tile">Produse vândute<b>${esc(num(sales.quantity))}</b></div>
    <div class="tile">Încasări<b>${esc(formatLei(sales.amount))}</b></div>
    <div class="tile">Cu cod de reducere<b>${esc(num(sales.codeUses))}</b></div>
    <div class="tile">Încasări cu cod<b>${esc(formatLei(sales.codeRevenue))}</b></div>
  </div>${sales.source === "MOCK" ? '<p><span class="badge">Date de exemplu</span></p>' : '<p class="muted">Din PDF-urile încărcate de sponsor.</p>'}` : '<p class="muted">Sponsorul nu a încărcat vânzări pentru această perioadă.</p>'}
</section>
</body></html>`;
}
