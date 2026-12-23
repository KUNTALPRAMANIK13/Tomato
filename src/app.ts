import express, { type Request } from "express";
import { env } from "./config/env.js";
import { pool } from "./db/pool.js";
import { redis } from "./db/redis.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { authRouter } from "./modules/auth/routes.js";
import { evalRouter } from "./modules/eval/routes.js";
import { docsRouter } from "./modules/docs/routes.js";
import { ordersRouter } from "./modules/orders/routes.js";
import { paymentsRouter } from "./modules/payments/routes.js";
import { ridersRouter } from "./modules/riders/routes.js";
import { trackingRouter } from "./modules/tracking/routes.js";
import { supportRouter } from "./modules/support/routes.js";
import { internalRouter } from "./modules/internal/routes.js";
import { AppError } from "./utils/app-error.js";

export const app = express();

app.use(
  express.json({
    verify: (req, _res, buffer) => {
      const request = req as Request;
      const path = request.originalUrl.split("?")[0];
      if (
        path === "/api/payments/webhook" ||
        path.startsWith("/api/internal/")
      ) {
        request.rawBody = Buffer.from(buffer);
      }
    },
  }),
);

app.get("/health", async (_req, res, next) => {
  const [postgres, upstash] = await Promise.allSettled([
    pool.query("SELECT 1"),
    redis.ping(),
  ]);
  const checks = {
    app: "ok",
    postgres: postgres.status === "fulfilled" ? "ok" : "error",
    redis: upstash.status === "fulfilled" ? "ok" : "error",
  };
  if (postgres.status === "rejected" || upstash.status === "rejected") {
    next(
      new AppError(
        503,
        "DEPENDENCY_UNAVAILABLE",
        "One or more dependencies are unavailable",
        checks,
      ),
    );
    return;
  }
  res.json({ status: "ok", checks });
});

app.use(docsRouter);
app.use("/api/auth", authRouter);
app.use("/api/eval", evalRouter);
app.use("/api/orders", ordersRouter);
app.use("/api/orders", trackingRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/riders", ridersRouter);
app.use("/api/support", supportRouter);
app.use("/api/internal", internalRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export { env };
