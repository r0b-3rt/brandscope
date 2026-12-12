import { readFile, rename, mkdir } from "node:fs/promises";
import path from "node:path";
import { Types } from "mongoose";
import { badRequest, notFound } from "../../core/errors/httpErrors.js";
import { type Pagination, pageMeta, toSkip } from "../../core/utils/pagination.js";
import { storagePath } from "../../integrations/storage/storage.js";
import { StandModel } from "../live/stands.model.js";
import { parseSalesPdf } from "./pdfParser.service.js";
import { SalesUploadModel, type SalesUpload } from "./salesUploads.model.js";

export const SALES_PDF_LIMIT = 10 * 1024 * 1024;

function summary(upload: SalesUpload & { _id: Types.ObjectId }) {
  const entries = upload.entries ?? [];
  const withCode = entries.filter((e) => e.discountCode);
  return {
    id: String(upload._id),
    standId: upload.standId ? String(upload.standId) : null,
    status: upload.status,
    error: upload.error ?? null,
    source: upload.source ?? "MANUAL",
    fileName: path.basename(upload.filePath),
    createdAt: upload.createdAt,
    totals: {
      lines: entries.length,
      quantity: entries.reduce((s, e) => s + e.quantity, 0),
      amount: entries.reduce((s, e) => s + e.amount, 0),
      codeUses: withCode.reduce((s, e) => s + e.quantity, 0),
      codeRevenue: withCode.reduce((s, e) => s + e.amount, 0),
    },
    period: entries.length
      ? { from: new Date(Math.min(...entries.map((e) => e.from.getTime()))), to: new Date(Math.max(...entries.map((e) => e.to.getTime()))) }
      : null,
  };
}

/** Salvează PDF-ul real (max 10 MB) și îl citește. Format necunoscut → FAILED cu mesaj, fără date ghicite. */
export async function uploadSales(brandId: string, file: { path: string; size: number }, standId?: string) {
  const header = (await readFile(file.path)).subarray(0, 5).toString("latin1");
  if (header !== "%PDF-") throw badRequest("Fișierul nu este un PDF.");

  let stand = standId ? await StandModel.findOne({ _id: standId, brandId }).select("_id").lean() : null;
  if (standId && !stand) throw notFound("Standul nu există.");
  if (!standId) {
    const own = await StandModel.find({ brandId }).select("_id").limit(2).lean();
    if (own.length === 1) stand = own[0]!;
  }

  const _id = new Types.ObjectId();
  const relative = `sales-pdfs/${_id}.pdf`;
  await mkdir(path.dirname(storagePath(relative)), { recursive: true });
  await rename(file.path, storagePath(relative));

  const parsed = await parseSalesPdf(new Uint8Array(await readFile(storagePath(relative))));
  const upload = await SalesUploadModel.create({
    _id, brandId, standId: stand?._id ?? null, filePath: relative, source: "MANUAL",
    status: parsed.ok ? "PROCESSED" : "FAILED",
    error: parsed.ok ? null : parsed.error,
    entries: parsed.ok ? parsed.entries : [],
  });
  return summary(upload.toObject());
}

export async function listSales(brandId: string, pagination: Pagination) {
  const filter = { brandId };
  const [rows, total] = await Promise.all([
    SalesUploadModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(toSkip(pagination)).limit(pagination.limit).lean(),
    SalesUploadModel.countDocuments(filter),
  ]);
  return { data: rows.map(summary), meta: pageMeta(pagination, total) };
}
