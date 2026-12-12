import type { RequestHandler } from "express";
import { notFound } from "../errors/httpErrors.js";

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(notFound("Adresa cerută nu există."));
};
