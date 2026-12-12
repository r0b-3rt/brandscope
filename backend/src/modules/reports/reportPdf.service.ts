import { existsSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Types } from "mongoose";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { conflict } from "../../core/errors/httpErrors.js";
import { signPrintToken } from "../../core/utils/jwt.js";
import { renderPdf } from "../../integrations/pdf/browser.js";
import { storagePath } from "../../integrations/storage/storage.js";
import { ReportModel, type Report } from "./reports.model.js";

type ReportRecord = Report & { _id: Types.ObjectId };

/** Adresa deschisă de Playwright. Implicit pagina minimă din backend; `PDF_PRINT_URL` o poate muta în frontend. */
export function printUrl(reportId: string, token: string, baseUrl = `http://127.0.0.1:${env.PORT}`): string {
  const template = env.PDF_PRINT_URL ?? `${baseUrl}/api/print/reports/{id}?token={token}`;
  return template.replaceAll("{id}", encodeURIComponent(reportId)).replaceAll("{token}", encodeURIComponent(token));
}

const inflight = new Map<string, Promise<string>>();

/**
 * PDF-ul unui raport gata. Datele raportului sunt înghețate, deci PDF-ul se generează o singură dată
 * și se refolosește. Două cereri simultane pentru același raport așteaptă aceeași generare.
 */
export async function ensureReportPdf(report: ReportRecord, options: { baseUrl?: string } = {}): Promise<string> {
  if (report.status !== "READY") throw conflict("Raportul nu e gata încă. Încearcă din nou peste câteva secunde.");
  if (report.pdfPath && existsSync(storagePath(report.pdfPath))) return report.pdfPath;

  const id = String(report._id);
  const running = inflight.get(id);
  if (running) return running;

  const job = (async () => {
    const started = Date.now();
    const pdf = await renderPdf(printUrl(id, signPrintToken(id), options.baseUrl));
    const relative = `reports/${id}.pdf`;
    const absolute = storagePath(relative);
    await mkdir(path.dirname(absolute), { recursive: true });
    const temporary = `${absolute}.${process.pid}.tmp`;
    await writeFile(temporary, pdf);
    await rename(temporary, absolute);
    await ReportModel.updateOne({ _id: report._id }, { pdfPath: relative });
    logger.info({ reportId: id, ms: Date.now() - started, bytes: pdf.length }, "PDF raport generat");
    return relative;
  })().finally(() => inflight.delete(id));
  inflight.set(id, job);
  return job;
}

/** Nume de fișier lizibil pentru descărcare, doar ASCII. */
export function pdfFileName(report: { _id: unknown; milestone: string; data?: unknown }): string {
  const data = report.data as { campaign?: { title?: string }; stand?: { name?: string } } | null;
  const title = data?.campaign?.title ?? (data?.stand?.name ? `stand-${data.stand.name}` : "raport");
  const slug = title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
  return `raport-${slug || "brandscope"}-${report.milestone.toLowerCase()}-${String(report._id).slice(-6)}.pdf`;
}
