import type { RequestHandler } from "express";
import { type ZodError, type ZodType, z } from "zod";
import { validationError } from "../errors/httpErrors.js";

// Mesajele implicite ale zod în română (schemele cu mesaj propriu îl păstrează).
z.config(z.locales.ro());

export interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export function zodDetails(err: ZodError) {
  return err.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }));
}

/**
 * Validează body/query/params cu zod. Rezultatul parsat (cu valori implicite și coerciții)
 * ajunge în `req.body`, `res.locals.query` și `res.locals.params`
 * (în Express 5 `req.query` nu mai poate fi suprascris).
 */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req, res, next) => {
    for (const part of ["params", "query", "body"] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (!result.success) return next(validationError(zodDetails(result.error)));
      if (part === "body") req.body = result.data;
      else res.locals[part] = result.data;
    }
    next();
  };
}
