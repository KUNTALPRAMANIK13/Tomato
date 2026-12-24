import { Router, type RequestHandler } from "express";
import type { PoolClient } from "pg";
import { z } from "zod";
import { env } from "../../config/env.js";
import {
  dispatchFallbackEnabled,
  publicCallbackUrl,
  qstashClient,
  qstashReceiver,
} from "../../config/qstash.js";
import { pool } from "../../db/pool.js";
import { redis } from "../../db/redis.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { AppError } from "../../utils/app-error.js";

const dispatchBodySchema = z.object({ order_id: z.uuid() }).strict();
const expireParamsSchema = z.object({ offerId: z.uuid() });
const expireBodySchema = z
  .object({ offer_id: z.uuid(), order_id: z.uuid() })
  .strict();

async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

const verifyQStashSignature: RequestHandler = async (req, _res, next) => {
  try {
    if (dispatchFallbackEnabled() && !req.header("upstash-signature")) {
      console.warn(
        "ALLOW_LOCAL_DISPATCH_FALLBACK=true: skipping QStash verification in non-production",
      );
      next();
      return;
    }

    const signature = req.header("upstash-signature");
    if (!signature || !req.rawBody) {
      next(new AppError(401, "UNAUTHORIZED", "Invalid QStash signature"));
      return;
    }
    await qstashReceiver.verify({
      signature,
      body: req.rawBody.toString("utf8"),
      url: `${env.APP_BASE_URL.replace(/\/$/, "")}${req.originalUrl.split("?")[0]}`,
    });
    next();
  } catch {
    next(new AppError(401, "UNAUTHORIZED", "Invalid QStash signature"));
  }
};

export const internalRouter = Router();
internalRouter.use(verifyQStashSignature);

internalRouter.post(
  "/dispatch",
  asyncHandler(async (req, res) => {
    const body = dispatchBodySchema.safeParse(req.body);
    if (!body.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Invalid dispatch body",
        body.error.flatten(),
      );
    }

    const initialOrder = await pool.query<{
      restaurant_id: string;
      rider_id: string | null;
      status: string;
    }>(
      "SELECT restaurant_id, rider_id, status FROM orders WHERE id = $1",
      [body.data.order_id],
    );
    if (initialOrder.rowCount === 0) {
      throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
    }
    if (
      initialOrder.rows[0].status !== "READY" ||
      initialOrder.rows[0].rider_id !== null
    ) {
      res.json({ status: "ok" });
      return;
    }

    const restaurant = await pool.query<{ lat: number; lng: number }>(
      "SELECT lat, lng FROM restaurants WHERE user_id = $1",
      [initialOrder.rows[0].restaurant_id],
    );
    if (restaurant.rowCount === 0) {
      throw new AppError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found");
    }

    const restaurantRow = restaurant.rows[0];
    const nearby = await redis.geosearch(
      "riders:online",
      {
        type: "FROMLONLAT",
        coordinate: { lon: restaurantRow.lng, lat: restaurantRow.lat },
      },
      {
        type: "BYRADIUS",
        radius: env.DISPATCH_RADIUS_KM,
        radiusType: "KM",
      },
      "ASC",
      { withDist: true },
    );

    let dispatch:
      | { offerId: string; orderId: string; riderId: string }
      | undefined;
    let orderHandled = false;
    for (const candidate of nearby) {
      const riderId = String(candidate.member);
      const alive = await redis.exists(`rider:alive:${riderId}`);
      if (alive === 0) {
        await redis.zrem("riders:online", riderId);
        continue;
      }

      const attempt = await withTransaction(async (client) => {
        const rider = await client.query<{
          active_orders_count: number;
          capacity: number;
        }>(
          `SELECT active_orders_count, capacity
           FROM riders WHERE user_id = $1 FOR UPDATE`,
          [riderId],
        );
        if (rider.rowCount === 0) {
          return "unavailable" as const;
        }

        const capacityState = await client.query<{
          pending_count: number;
          order_has_pending_offer: boolean;
        }>(
          `SELECT
             (SELECT COUNT(*)::int
              FROM dispatch_offers
              WHERE rider_id = $1 AND status = 'PENDING' AND expires_at > NOW()
             ) AS pending_count,
             EXISTS (
               SELECT 1 FROM dispatch_offers
               WHERE order_id = $2
                 AND status = 'PENDING'
                 AND expires_at > NOW()
             ) AS order_has_pending_offer`,
          [riderId, body.data.order_id],
        );
        if (capacityState.rows[0].order_has_pending_offer) {
          return "handled" as const;
        }

        if (
          rider.rows[0].active_orders_count +
            capacityState.rows[0].pending_count >=
          rider.rows[0].capacity
        ) {
          return "unavailable" as const;
        }

        const order = await client.query<{
          rider_id: string | null;
          status: string;
        }>(
          "SELECT rider_id, status FROM orders WHERE id = $1 FOR UPDATE",
          [body.data.order_id],
        );
        if (order.rowCount === 0) {
          throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
        }
        if (
          order.rows[0].status !== "READY" ||
          order.rows[0].rider_id !== null
        ) {
          return "handled" as const;
        }

        const offerState = await client.query<{
          order_has_pending_offer: boolean;
          rider_received_order: boolean;
        }>(
          `SELECT
             EXISTS (
               SELECT 1 FROM dispatch_offers
               WHERE order_id = $1
                 AND status = 'PENDING'
                 AND expires_at > NOW()
             ) AS order_has_pending_offer,
             EXISTS (
               SELECT 1 FROM dispatch_offers
               WHERE order_id = $1 AND rider_id = $2
             ) AS rider_received_order`,
          [body.data.order_id, riderId],
        );
        if (offerState.rows[0].order_has_pending_offer) {
          return "handled" as const;
        }
        if (offerState.rows[0].rider_received_order) {
          return "unavailable" as const;
        }

        const inserted = await client.query<{ id: string; order_id: string }>(
          `INSERT INTO dispatch_offers (order_id, rider_id, status, expires_at)
           VALUES ($1, $2, 'PENDING', NOW() + interval '30 seconds')
           RETURNING id, order_id`,
          [body.data.order_id, riderId],
        );
        return {
          offerId: inserted.rows[0].id,
          orderId: inserted.rows[0].order_id,
          riderId,
        };
      });

      if (typeof attempt === "object") {
        dispatch = attempt;
        break;
      }
      if (attempt === "handled") {
        orderHandled = true;
        break;
      }
    }

    if (orderHandled) {
      res.json({ status: "ok" });
      return;
    }
    if (!dispatch) {
      console.info("Dispatch found no eligible rider", {
        order_id: body.data.order_id,
      });
      res.json({ status: "no_rider_available" });
      return;
    }

    try {
      await qstashClient.publishJSON({
        url: publicCallbackUrl(
          `/api/internal/offers/${dispatch.offerId}/expire`,
        ),
        body: { offer_id: dispatch.offerId, order_id: dispatch.orderId },
        delay: 30,
      });
    } catch (error) {
      console.error("Failed to publish offer expiry", {
        offer_id: dispatch.offerId,
        error,
      });
    }
    res.json({
      status: "offer_created",
      offer_id: dispatch.offerId,
      order_id: dispatch.orderId,
      rider_id: dispatch.riderId,
    });
  }),
);

internalRouter.post(
  "/offers/:offerId/expire",
  asyncHandler(async (req, res) => {
    const params = expireParamsSchema.safeParse(req.params);
    if (!params.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Invalid offer id",
        params.error.flatten(),
      );
    }
    const body = expireBodySchema.safeParse(req.body);
    if (!body.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Invalid expiry body",
        body.error.flatten(),
      );
    }
    if (params.data.offerId !== body.data.offer_id) {
      throw new AppError(409, "OFFER_ID_MISMATCH", "Offer id mismatch");
    }

    const shouldRedispatch = await withTransaction(async (client) => {
      const offer = await client.query<{
        id: string;
        order_id: string;
        status: string;
        expires_at: Date;
      }>(
        `SELECT id, order_id, status, expires_at
         FROM dispatch_offers WHERE id = $1 FOR UPDATE`,
        [params.data.offerId],
      );
      if (offer.rowCount === 0) {
        return false;
      }

      const row = offer.rows[0];
      if (row.order_id !== body.data.order_id) {
        throw new AppError(409, "ORDER_ID_MISMATCH", "Order id mismatch");
      }
      if (row.status !== "PENDING") {
        return false;
      }
      if (row.expires_at.getTime() > Date.now()) {
        return false;
      }

      await client.query(
        `UPDATE dispatch_offers SET status = 'EXPIRED' WHERE id = $1`,
        [params.data.offerId],
      );
      return true;
    });

    if (shouldRedispatch) {
      try {
        await qstashClient.publishJSON({
          url: publicCallbackUrl("/api/internal/dispatch"),
          body: { order_id: body.data.order_id },
        });
      } catch (error) {
        console.error("Failed to publish redispatch", {
          order_id: body.data.order_id,
          error,
        });
      }
    }

    res.json({ status: "ok" });
  }),
);
