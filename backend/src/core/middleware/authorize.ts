import type { Request, RequestHandler } from "express";
import type { OrganizationType } from "../db/enums.js";
import type { AuthContext } from "../types/express.js";
import { forbidden, unauthorized } from "../errors/httpErrors.js";

/** Doar organizațiile de tipul dat (ex: `authorize("BRAND")`). Se pune după `authenticate`. */
export function authorize(...types: OrganizationType[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) return next(unauthorized());
    if (!types.includes(req.auth.organizationType)) return next(forbidden());
    next();
  };
}

export const requireOwner: RequestHandler = (req, _res, next) => {
  if (!req.auth) return next(unauthorized());
  if (req.auth.role !== "OWNER") return next(forbidden("Doar proprietarul contului poate face asta."));
  next();
};

export const requireStats: RequestHandler = (req, _res, next) => {
  if (!req.auth) return next(unauthorized());
  if (!req.auth.canViewStats) return next(forbidden("Nu ai acces la statistici. Cere-i proprietarului contului."));
  next();
};

/** Pentru controllere: contextul există sigur după `authenticate`. */
export function getAuth(req: Request): AuthContext {
  if (!req.auth) throw unauthorized();
  return req.auth;
}
