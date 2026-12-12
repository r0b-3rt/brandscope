import { Router } from "express";
import { authenticate } from "../../core/middleware/authenticate.js";
import { authorize } from "../../core/middleware/authorize.js";
import { validate } from "../../core/middleware/validate.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { idParamsSchema } from "../festival/festival.schema.js";
import { createFestival, listFestivals, resendFestivalActivation } from "../organizations/festivalAccounts.service.js";
import { createFestivalSchema } from "./admin.schema.js";

/**
 * /api/admin: doar echipa BrandScope (organizația ADMIN; adminii se creează cu `npm run create-admin`).
 * Aici se creează festivalurile: festivalul nou primește un admin, care își adaugă apoi singur colegii.
 */
export const adminRouter = Router();

adminRouter.use(authenticate, authorize("ADMIN"));

adminRouter.get("/festivals", async (_req, res) => sendData(res, await listFestivals()));
adminRouter.post("/festivals", validate({ body: createFestivalSchema }), async (req, res) => {
  sendData(res, await createFestival(req.body), 201);
});
// Dacă adminul festivalului n-a primit sau a pierdut emailul de activare.
adminRouter.post("/festivals/:id/resend-activation", validate({ params: idParamsSchema }), async (_req, res) => {
  sendData(res, await resendFestivalActivation((res.locals.params as { id: string }).id));
});
