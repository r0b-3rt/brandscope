import { mkdir, rm } from "node:fs/promises";
import type { Request, Response } from "express";
import { Router } from "express";
import multer from "multer";
import { AppError } from "../../core/errors/AppError.js";
import { ErrorCode } from "../../core/errors/errorCodes.js";
import { badRequest, validationError } from "../../core/errors/httpErrors.js";
import { getAuth } from "../../core/middleware/authorize.js";
import { validate, zodDetails } from "../../core/middleware/validate.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { paginationSchema, type Pagination } from "../../core/utils/pagination.js";
import { storagePath } from "../../integrations/storage/storage.js";
import { salesUploadFieldsSchema } from "./sales-data.schema.js";
import { SALES_PDF_LIMIT, listSales, uploadSales } from "./sales-data.service.js";

export const sponsorSalesRouter = Router();

const pdfUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, done) => {
      const directory = storagePath("tmp");
      void mkdir(directory, { recursive: true, mode: 0o700 }).then(() => done(null, directory), (e: Error) => done(e, directory));
    },
  }),
  limits: { fileSize: SALES_PDF_LIMIT + 1, files: 1, fields: 1, fieldSize: 64, parts: 3 },
}).single("file");

function readPdf(req: Request, res: Response): Promise<void> {
  if (!req.is("multipart/form-data")) throw badRequest("Trimite PDF-ul ca multipart/form-data în câmpul file.");
  return new Promise((resolve, reject) => {
    pdfUpload(req, res, (error?: unknown) => {
      if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
        reject(new AppError(413, ErrorCode.PAYLOAD_TOO_LARGE, "PDF-ul poate avea cel mult 10 MB."));
      } else if (error) reject(badRequest("Trimite un singur PDF în câmpul file și opțional standId."));
      else resolve();
    });
  });
}

sponsorSalesRouter.post("/", async (req, res) => {
  try {
    await readPdf(req, res);
    if (!req.file || req.file.size === 0) throw badRequest("Alege un PDF de vânzări.");
    if (req.file.size > SALES_PDF_LIMIT) throw new AppError(413, ErrorCode.PAYLOAD_TOO_LARGE, "PDF-ul poate avea cel mult 10 MB.");
    const fields = salesUploadFieldsSchema.safeParse(req.body ?? {});
    if (!fields.success) throw validationError(zodDetails(fields.error));
    const upload = await uploadSales(getAuth(req).organizationId, req.file, fields.data.standId);
    sendData(res, upload, 201);
  } finally {
    if (req.file) await rm(req.file.path, { force: true });
  }
});

sponsorSalesRouter.get("/", validate({ query: paginationSchema }), async (req, res) => {
  const { data, meta } = await listSales(getAuth(req).organizationId, res.locals.query as Pagination);
  sendData(res, data, 200, meta);
});
