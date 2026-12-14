import path from "node:path";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { createCorsMiddleware } from "./config/cors.js";
import { connectDatabase } from "./config/database.js";
import { env, validateEnvironment } from "./config/env.js";
import { errorHandler, notFound } from "./middleware/error.js";
import adminRoutes from "./routes/admin.js";
import authRoutes from "./routes/auth.js";
import bookRoutes from "./routes/books.js";
import characterRoutes from "./routes/characters.js";
import paymentRoutes from "./routes/payments.js";
import userRoutes from "./routes/user.js";
import videoRoutes from "./routes/videos.js";

validateEnvironment();
const app = express();
app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(createCorsMiddleware(env.clientUrl));
app.use("/api/payments/webhook", express.raw({ type: "application/json", verify: (req, _, buffer) => { req.rawBody = buffer; } }));
app.use("/api/payments/cashfree/webhook", (req, res, next) => {
  const contentType = req.headers["content-type"]?.split(";")[0].trim().toLowerCase();
  const captureRawBody = (request, _, buffer) => { request.rawBody = buffer; };
  if (contentType === "application/json") {
    return express.raw({ type: "application/json", limit: "1mb", verify: captureRawBody })(req, res, next);
  }
  if (contentType === "application/x-www-form-urlencoded") {
    return express.urlencoded({ extended: true, limit: "1mb", verify: captureRawBody })(req, res, next);
  }
  return res.status(415).json({ message: "Unsupported Cashfree webhook content type" });
});
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));
app.use("/api", rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: "draft-7", legacyHeaders: false }));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 40 }));

app.get("/api/health", (_, res) => res.json({ status: "ok", timestamp: new Date().toISOString() }));
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/books", bookRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/user", userRoutes);
app.use("/api/characters", characterRoutes);
app.use("/api/videos", videoRoutes);
app.use("/uploads/generated", express.static(path.resolve("uploads/generated"), { dotfiles: "deny" }));
app.use("/uploads/models", express.static(path.resolve("uploads/models"), { dotfiles: "deny", setHeaders: (response) => response.setHeader("Cache-Control", "public, max-age=86400") }));
app.use("/uploads/subtitles", express.static(path.resolve("uploads/subtitles"), { dotfiles: "deny" }));
app.use("/uploads/covers", express.static(path.resolve("uploads/covers"), { dotfiles: "deny" }));
app.use(notFound);
app.use(errorHandler);

async function start() {
  await connectDatabase(env.mongoUri);
  app.listen(env.port, () => console.log(`API listening on http://localhost:${env.port}`));
}

start().catch((error) => {
  console.error("Failed to start server", error);
  process.exit(1);
});

export { app };
