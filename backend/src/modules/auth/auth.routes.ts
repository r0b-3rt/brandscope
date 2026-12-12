import { Router } from "express";
import { authenticate } from "../../core/middleware/authenticate.js";
import {
  changePasswordLimiter,
  emailAddressLimiter,
  emailIpLimiter,
  loginAccountLimiter,
  loginIpLimiter,
  signupLimiter,
  tokenLimiter,
} from "../../core/middleware/rateLimiter.js";
import { validate } from "../../core/middleware/validate.js";
import * as controller from "./auth.controller.js";
import {
  changePasswordSchema,
  emailOnlySchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  tokenSchema,
} from "./auth.schema.js";

export const authRouter = Router();

// Cont nou și confirmarea emailului
authRouter.post("/signup", signupLimiter, emailAddressLimiter, validate({ body: signupSchema }), controller.signup);
authRouter.post("/verify-email", tokenLimiter, validate({ body: tokenSchema }), controller.verifyEmail);
authRouter.post(
  "/resend-verification",
  emailIpLimiter,
  emailAddressLimiter,
  validate({ body: emailOnlySchema }),
  controller.resendVerification,
);

// Sesiune
authRouter.post("/login", loginIpLimiter, loginAccountLimiter, validate({ body: loginSchema }), controller.login);
authRouter.post("/logout", controller.logout);
authRouter.post("/logout-all", authenticate, controller.logoutAll);
authRouter.get("/me", authenticate, controller.me);

// Parola
authRouter.post(
  "/forgot-password",
  emailIpLimiter,
  emailAddressLimiter,
  validate({ body: emailOnlySchema }),
  controller.forgotPassword,
);
authRouter.post("/reset-password/check", tokenLimiter, validate({ body: tokenSchema }), controller.checkResetToken);
authRouter.post("/reset-password", tokenLimiter, validate({ body: resetPasswordSchema }), controller.resetPassword);
// Activarea conturilor create de BrandScope (festival, admin)
authRouter.post("/activate/check", tokenLimiter, validate({ body: tokenSchema }), controller.checkActivationToken);
authRouter.post("/activate", tokenLimiter, validate({ body: resetPasswordSchema }), controller.activateAccount);

authRouter.post(
  "/change-password",
  authenticate,
  changePasswordLimiter,
  validate({ body: changePasswordSchema }),
  controller.changePassword,
);
