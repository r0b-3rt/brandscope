import { Router } from "express";
import { contactLimiter } from "../../core/middleware/rateLimiter.js";
import { validate } from "../../core/middleware/validate.js";
import { ContactMessageModel } from "./contactMessages.model.js";
import { contactSchema } from "./contact.schema.js";

export const contactRouter = Router();

contactRouter.post("/", contactLimiter, validate({ body: contactSchema }), async (req, res) => {
  const msg = await ContactMessageModel.create(req.body);
  res.status(201).json({ data: { id: String(msg._id), message: "Mulțumim! Îți răspundem în curând." } });
});
