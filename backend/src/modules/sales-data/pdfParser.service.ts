import { extractText, getDocumentProxy } from "unpdf";
import { bucharestTime } from "../../core/utils/dates.js";

/**
 * Format acceptat (o linie pe interval):
 *   zz.ll.aaaa                     (data, oriunde în antet)
 *   19:00-20:00 | Cartofi mari | 14 | 350,00 | BEACH20
 *   19:00 | Cartofi mari | 14 | 350,00 | -        (o oră întreagă)
 * Orice linie care începe cu o oră dar nu respectă formatul face tot fișierul FAILED: nu ghicim date.
 */

export interface SalesEntry {
  from: Date;
  to: Date;
  product: string;
  quantity: number;
  amount: number;
  discountCode: string | null;
}

export type ParseResult = { ok: true; entries: SalesEntry[]; date: string } | { ok: false; error: string };

const DATE = /\b(\d{2})\.(\d{2})\.(\d{4})\b/;
const LINE = /^(\d{1,2}):(\d{2})(?:\s*-\s*(\d{1,2}):(\d{2}))?\s*\|\s*([^|]+?)\s*\|\s*(\d{1,6})\s*\|\s*(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*(?:lei)?\s*\|\s*([^|]*?)\s*$/i;
const STARTS_WITH_TIME = /^\d{1,2}:\d{2}/;

/** „1.234,50” → 123450 bani. */
function parseLei(value: string): number {
  const [whole, decimals = ""] = value.replace(/\./g, "").split(",");
  return Number(whole) * 100 + Number(decimals.padEnd(2, "0"));
}

export function parseSalesText(text: string): ParseResult {
  const dateMatch = DATE.exec(text);
  if (!dateMatch) return { ok: false, error: "Nu am găsit data vânzărilor în PDF (format zz.ll.aaaa)." };
  const [, dd, mm, yyyy] = dateMatch;
  const day = Number(dd), month = Number(mm), year = Number(yyyy);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return { ok: false, error: `Data ${dd}.${mm}.${yyyy} din PDF nu e validă.` };
  }

  const entries: SalesEntry[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const [index, line] of lines.entries()) {
    if (!STARTS_WITH_TIME.test(line)) continue;
    const m = LINE.exec(line);
    if (!m) return { ok: false, error: `Linia ${index + 1} nu respectă formatul „ora | produs | cantitate | sumă | cod”: „${line.slice(0, 80)}”.` };
    const [, h1, m1, h2, m2, product, qty, amount, code] = m;
    const startH = Number(h1), startM = Number(m1);
    const endH = h2 === undefined ? startH + 1 : Number(h2), endM = m2 === undefined ? startM : Number(m2);
    if (startH > 23 || startM > 59 || endH > 24 || endM > 59) {
      return { ok: false, error: `Linia ${index + 1} are o oră invalidă: „${line.slice(0, 80)}”.` };
    }
    const from = bucharestTime(year, month, day, startH, startM);
    let to = bucharestTime(year, month, day, endH % 24, endM);
    if (to <= from) to = new Date(to.getTime() + 24 * 3_600_000); // interval peste miezul nopții
    const cleanCode = code!.trim();
    entries.push({
      from, to, product: product!.trim().slice(0, 200), quantity: Number(qty), amount: parseLei(amount!),
      discountCode: cleanCode && cleanCode !== "-" ? cleanCode.toUpperCase().slice(0, 40) : null,
    });
  }
  if (!entries.length) return { ok: false, error: "Nu am găsit nicio linie de vânzări în formatul „ora | produs | cantitate | sumă | cod”." };
  return { ok: true, entries, date: `${dd}.${mm}.${yyyy}` };
}

export async function parseSalesPdf(bytes: Uint8Array): Promise<ParseResult> {
  let text: string;
  try {
    const pdf = await getDocumentProxy(bytes);
    ({ text } = await extractText(pdf, { mergePages: true }));
  } catch {
    return { ok: false, error: "PDF-ul nu poate fi citit (fișier deteriorat sau protejat cu parolă)." };
  }
  if (!text.trim()) return { ok: false, error: "PDF-ul nu conține text (pare scanat). Încarcă un PDF exportat din casa de marcat." };
  return parseSalesText(text);
}
