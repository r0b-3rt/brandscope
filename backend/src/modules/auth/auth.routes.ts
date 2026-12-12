import { Router } from "express";
import { authenticate } from "../../core/middleware/authenticate.js";
import { loginLimiter, resendLimiter, signupLimiter } from "../../core/middleware/rateLimiter.js";
import { validate } from "../../core/middleware/validate.js";
import * as controller from "./auth.controller.js";
import { loginSchema, resendVerificationSchema, signupSchema, verifyEmailSchema } from "./auth.schema.js";

export const authRouter = Router();

authRouter.post("/signup", signupLimiter, validate({ body: signupSchema }), controller.signup);
authRouter.post("/verify-email", validate({ body: verifyEmailSchema }), controller.verifyEmail);
authRouter.post(
  "/resend-verification",
  resendLimiter,
  validate({ body: resendVerificationSchema }),
  controller.resendVerification,
);
authRouter.post("/login", loginLimiter, validate({ body: loginSchema }), controller.login);
authRouter.post("/logout", controller.logout);
authRouter.get("/me", authenticate, controller.me);
