import { Router } from "express";
import { z } from "zod";
import type { Response } from "express";
import { pool } from "../../db/pool.js";
import { env } from "../../config/env.js";
import { authenticate } from "../auth/middleware.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { AppError } from "../../utils/app-error.js";
import { estimateEtaMinutes, haversineKm } from "../../utils/geo.js";
import { getRiderLocation } from "./location.js";

const orderParamsSchema = z.object({ id: z.uuid() });
const pollIntervalMs = env.TRACKING_POLL_INTERVAL_MS;
const maxStreamDurationMs = 25_000;

interface TrackingOrderRow {
  id: string;
  customer_id: string;
  restaurant_id: string;
  rider_id: string | null;
  status: "PLACED" | "ACCEPTED" | "READY" | "PICKED_UP" | "DELIVERED" | "CANCELLED";
  restaurant_lat: number;
  restaurant_lng: number;
}

function writeEvent(
  response: Response,
  event: string,
  data: unknown,
): void {
  response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export const trackingRouter = Router();

trackingRouter.get(
  "/:id/track",
  authenticate,
  validate("params", orderParamsSchema),
  asyncHandler(async (req, res) => {
    const { id } = orderParamsSchema.parse(req.params);
    const result = await pool.query<TrackingOrderRow>(
      `SELECT o.id, o.customer_id, o.restaurant_id, o.rider_id, o.status,
              r.lat AS restaurant_lat, r.lng AS restaurant_lng
       FROM orders o
       JOIN restaurants r ON r.user_id = o.restaurant_id
       WHERE o.id = $1`,
      [id],
    );
    const order = result.rows[0];
    if (!order) {
      throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
    }

    const actor = req.user!;
    const ownsOrder =
      actor.role === "admin" ||
      (actor.role === "customer" && order.customer_id === actor.id) ||
      (actor.role === "restaurant" && order.restaurant_id === actor.id) ||
      (actor.role === "rider" && order.rider_id === actor.id);
    if (!ownsOrder) {
      throw new AppError(403, "FORBIDDEN", "You cannot access this order");
    }

    res.status(200);
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    res.write("retry: 3000\n\n");

    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    const cleanup = () => {
      closed = true;
      if (timer) {
        clearTimeout(timer);
      }
    };
    req.on("close", cleanup);
    res.on("close", cleanup);

    const closeWithError = (error: unknown) => {
      if (closed) {
        return;
      }
      console.error("Order tracking poll failed", { order_id: id, error });
      writeEvent(res, "error", {
        error: {
          code: "TRACKING_UNAVAILABLE",
          message: "Live tracking is temporarily unavailable",
          details: null,
        },
      });
      cleanup();
      res.end();
    };

    const poll = async () => {
      if (closed) {
        return;
      }
      if (Date.now() - startedAt >= maxStreamDurationMs) {
        writeEvent(res, "reconnect", {
          order_id: id,
          message: "Reconnect to continue live tracking",
        });
        cleanup();
        res.end();
        return;
      }

      try {
        const currentResult = await pool.query<TrackingOrderRow>(
          `SELECT o.id, o.customer_id, o.restaurant_id, o.rider_id, o.status,
                  r.lat AS restaurant_lat, r.lng AS restaurant_lng
           FROM orders o
           JOIN restaurants r ON r.user_id = o.restaurant_id
           WHERE o.id = $1`,
          [id],
        );
        const current = currentResult.rows[0];
        if (!current) {
          throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
        }
        if (closed) {
          return;
        }

        if (current.status === "DELIVERED" || current.status === "CANCELLED") {
          writeEvent(res, "order_update", {
            order_id: current.id,
            status: current.status,
            rider_id: current.rider_id,
            timestamp: new Date().toISOString(),
          });
          writeEvent(res, "done", { order_id: current.id });
          cleanup();
          res.end();
          return;
        }

        const riderLocation = current.rider_id
          ? await getRiderLocation(current.rider_id)
          : null;
        if (closed) {
          return;
        }
        let distanceKm: number | null = null;
        let etaMinutes: number | null = null;
        let etaAt: string | null = null;
        if (
          riderLocation &&
          (current.status === "READY" || current.status === "PICKED_UP")
        ) {
          // Customer drop-off coordinates are not stored; PICKED_UP uses the restaurant as a proxy.
          distanceKm = haversineKm(
            riderLocation.lat,
            riderLocation.lng,
            current.restaurant_lat,
            current.restaurant_lng,
          );
          const eta = estimateEtaMinutes(distanceKm);
          etaMinutes = eta.etaMinutes;
          etaAt = eta.etaAt;
        }

        res.write(
          `event: tracking\ndata: ${JSON.stringify({
            order_id: current.id,
            status: current.status,
            rider_id: current.rider_id,
            rider_location: riderLocation,
            distance_km: distanceKm,
            eta_minutes: etaMinutes,
            eta_at: etaAt,
            eta_basis:
              current.status === "READY"
                ? "to_restaurant"
                : current.status === "PICKED_UP"
                  ? "to_customer"
                  : null,
            timestamp: new Date().toISOString(),
          })}\n\n`,
        );
        if (!closed) {
          timer = setTimeout(() => {
            void poll().catch(closeWithError);
          }, pollIntervalMs);
        }
      } catch (error) {
        closeWithError(error);
      }
    };

    void poll().catch(closeWithError);
  }),
);
