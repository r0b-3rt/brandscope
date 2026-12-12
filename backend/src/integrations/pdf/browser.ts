import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import { env } from "../../config/env.js";
import { serviceUnavailable } from "../../core/errors/httpErrors.js";

const SYSTEM_CANDIDATES = [
  "/usr/bin/chromium-browser",
  "/usr/bin/chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
];

/** Orice Chromium descărcat anterior de Playwright (altă versiune merge pentru PDF). */
function cachedPlaywrightChromium(): string[] {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(homedir(), ".cache", "ms-playwright");
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))
    .flatMap((d) => ["chrome-linux64/chrome", "chrome-linux/chrome"].map((f) => path.join(root, d, f)));
}

let resolved: string | null | undefined;

/** Ordinea: PLAYWRIGHT_CHROMIUM_PATH → Chromium-ul versiunii Playwright → sistem → cache Playwright. */
export function resolveChromium(): string | null {
  if (resolved !== undefined) return resolved;
  const candidates = [env.PLAYWRIGHT_CHROMIUM_PATH, chromium.executablePath(), ...SYSTEM_CANDIDATES, ...cachedPlaywrightChromium()];
  resolved = candidates.find((c): c is string => Boolean(c) && existsSync(c!)) ?? null;
  return resolved;
}

/** Deschide adresa în Chromium headless și întoarce PDF-ul A4. */
export async function renderPdf(url: string): Promise<Buffer> {
  const executablePath = resolveChromium();
  if (!executablePath) {
    throw serviceUnavailable("PDF-ul nu poate fi generat: lipsește Chromium. Rulează `npx playwright install chromium` în backend.");
  }
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage();
    const response = await page.goto(url, { waitUntil: "networkidle", timeout: 20_000 });
    if (!response?.ok()) throw new Error(`Pagina de print a răspuns ${response?.status() ?? "fără răspuns"}`);
    await page.emulateMedia({ media: "print" });
    return await page.pdf({ format: "A4", printBackground: true, margin: { top: "14mm", bottom: "14mm", left: "12mm", right: "12mm" } });
  } finally {
    await browser.close();
  }
}
