import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { corsOptions } from "./config/cors.js";
import { errorHandler } from "./core/middleware/errorHandler.js";
import { notFoundHandler } from "./core/middleware/notFound.js";
import { requestLogger } from "./core/middleware/requestLogger.js";
import { trackingRouter } from "./modules/tracking/trackingLinks.routes.js";
import { apiRouter } from "./routes/index.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  // Câte proxy-uri sunt în fața serverului (pentru IP-ul real al clientului, folosit la limitări).
  // Local: 1. În spatele Vercel → Render: 2 (setat cu TRUST_PROXY).
  app.set("trust proxy", Number(process.env.TRUST_PROXY ?? 1));

  app.use(requestLogger);
  app.use(helmet());
  app.use(cors(corsOptions));
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false, limit: "1mb" }));
  app.use(cookieParser());

  app.use("/api", apiRouter);
  app.use(trackingRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
