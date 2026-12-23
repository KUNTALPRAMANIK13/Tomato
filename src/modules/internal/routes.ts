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

    const dispatch = await withTransaction(async (client) => {
      const order = await client.query<{
        id: string;
        restaurant_id: string;
        rider_id: string | null;
        status: string;
      }>(
        `SELECT id, restaurant_id, rider_id, status
         FROM orders WHERE id = $1 FOR UPDATE`,
        [body.data.order_id],
      );
      if (order.rowCount === 0) {
        throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
      }

      const orderRow = order.rows[0];
      if (orderRow.status !== "READY" || orderRow.rider_id !== null) {
        return null;
      }

      const existingOffer = await client.query<{ id: string }>(
        `SELECT id FROM dispatch_offers
         WHERE order_id = $1 AND status = 'PENDING' AND expires_at > NOW()
         LIMIT 1`,
        [body.data.order_id],
      );
      if (existingOffer.rowCount !== 0) {
        return null;
      }

      const restaurant = await client.query<{ lat: number; lng: number }>(
        "SELECT lat, lng FROM restaurants WHERE user_id = $1",
        [orderRow.restaurant_id],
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

      for (const candidate of nearby) {
        const riderId = String(candidate.member);
        const alive = await redis.exists(`rider:alive:${riderId}`);
        if (alive === 0) {
          await redis.zrem("riders:online", riderId);
          continue;
        }

        const received = await client.query<{ id: string }>(
          "SELECT id FROM dispatch_offers WHERE order_id = $1 AND rider_id = $2 LIMIT 1",
          [body.data.order_id, riderId],
        );
        if (received.rowCount !== 0) {
          continue;
        }

        const rider = await client.query<{
          active_orders_count: number;
          capacity: number;
        }>(
          `SELECT active_orders_count, capacity
           FROM riders WHERE user_id = $1`,
          [riderId],
        );
        if (
          rider.rowCount === 0 ||
          rider.rows[0].active_orders_count >= rider.rows[0].capacity
        ) {
          continue;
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
      }

      return { status: "no_rider_available" as const };
    });

    if (!dispatch) {
      res.json({ status: "ok" });
      return;
    }
    if ("status" in dispatch) {
      console.info("Dispatch found no eligible rider", {
        order_id: body.data.order_id,
      });
      res.json(dispatch);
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
