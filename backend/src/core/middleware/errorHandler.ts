import type { ErrorRequestHandler } from "express";
import { MulterError } from "multer";
import { ZodError } from "zod";
import { logger } from "../../config/logger.js";
import { AppError } from "../errors/AppError.js";
import { ErrorCode } from "../errors/errorCodes.js";
import { zodDetails } from "./validate.js";

/** Transformă orice eroare în `{ error: { code, message, details? } }`, fără stack trace. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let appError: AppError;

  if (err instanceof AppError) {
    appError = err;
  } else if (err instanceof ZodError) {
    appError = new AppError(400, ErrorCode.VALIDATION_ERROR, "Datele trimise nu sunt valide.", zodDetails(err));
  } else if (err instanceof MulterError) {
    appError =
      err.code === "LIMIT_FILE_SIZE"
        ? new AppError(413, ErrorCode.PAYLOAD_TOO_LARGE, "Fișierul este prea mare.")
        : new AppError(400, ErrorCode.BAD_REQUEST, "Fișierul nu a putut fi încărcat.");
  } else if (isBodyParserError(err)) {
    appError =
      err.type === "entity.too.large"
        ? new AppError(413, ErrorCode.PAYLOAD_TOO_LARGE, "Cererea este prea mare.")
        : new AppError(400, ErrorCode.BAD_REQUEST, "Corpul cererii nu este JSON valid.");
  } else {
    appError = new AppError(500, ErrorCode.INTERNAL_ERROR, "A apărut o eroare neașteptată. Încearcă din nou.");
  }

  if (appError.status >= 500) {
    logger.error({ err, method: req.method, url: req.originalUrl }, "Eroare server");
  }

  res.status(appError.status).json({
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details !== undefined ? { details: appError.details } : {}),
    },
  });
};

function isBodyParserError(err: unknown): err is { type: string } {
  return (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    typeof (err as { type: unknown }).type === "string" &&
    ["entity.parse.failed", "entity.too.large"].includes((err as { type: string }).type)
  );
}
