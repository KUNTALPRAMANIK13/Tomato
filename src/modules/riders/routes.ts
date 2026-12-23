import { Router } from "express";
import { z } from "zod";
import { pool } from "../../db/pool.js";
import { redis } from "../../db/redis.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { AppError } from "../../utils/app-error.js";
import { authenticate } from "../auth/middleware.js";

const riderIdSchema = z.object({ id: z.uuid() });
const offerParamsSchema = z.object({ id: z.uuid(), offerId: z.uuid() });
const locationSchema = z
  .object({
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
  })
  .strict();

interface RiderRow {
  user_id: string;
  capacity: number;
  active_orders_count: number;
}

interface OfferRow {
  id: string;
  order_id: string;
}

export const ridersRouter = Router();

ridersRouter.post(
  "/:id/location",
  authenticate,
  asyncHandler(async (req, res) => {
    const params = riderIdSchema.safeParse(req.params);
    if (!params.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Invalid rider id",
        params.error.flatten(),
      );
    }
    const body = locationSchema.safeParse(req.body);
    if (!body.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Invalid location",
        body.error.flatten(),
      );
    }

    const actor = req.user!;
    if (
      actor.role !== "admin" &&
      !(actor.role === "rider" && actor.id === params.data.id)
    ) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "You can only update your own location",
      );
    }

    const rider = await pool.query<RiderRow>(
      "SELECT user_id, capacity, active_orders_count FROM riders WHERE user_id = $1",
      [params.data.id],
    );
    if (rider.rowCount === 0) {
      throw new AppError(404, "RIDER_NOT_FOUND", "Rider not found");
    }

    const { lat, lng } = body.data;
    await Promise.all([
      redis.geoadd("riders:online", {
        longitude: lng,
        latitude: lat,
        member: params.data.id,
      }),
      redis.set(`rider:alive:${params.data.id}`, "1", { ex: 60 }),
      redis.set(
        `rider:loc:${params.data.id}`,
        JSON.stringify({ lat, lng, updated_at: new Date().toISOString() }),
        { ex: 60 },
      ),
    ]);
    await pool.query(
      `UPDATE riders
       SET lat = $2, lng = $3, is_online = true, last_seen_at = NOW()
       WHERE user_id = $1`,
      [params.data.id, lat, lng],
    );

    res.json({
      rider_id: params.data.id,
      lat,
      lng,
      online: true,
      expires_in_seconds: 60,
    });
  }),
);

ridersRouter.get(
  "/:id/offers",
  authenticate,
  asyncHandler(async (req, res) => {
    const params = riderIdSchema.safeParse(req.params);
    if (!params.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Invalid rider id",
        params.error.flatten(),
      );
    }
    const actor = req.user!;
    if (
      actor.role !== "admin" &&
      !(actor.role === "rider" && actor.id === params.data.id)
    ) {
      throw new AppError(403, "FORBIDDEN", "You can only view your own offers");
    }

    const result = await pool.query<OfferRow>(
      `SELECT id, order_id
       FROM dispatch_offers
       WHERE rider_id = $1
         AND status = 'PENDING'
         AND expires_at > NOW()
       ORDER BY expires_at ASC, created_at ASC`,
      [params.data.id],
    );
    res.json({
      offers: result.rows.map((offer) => ({
        offer_id: offer.id,
        order_id: offer.order_id,
      })),
    });
  }),
);

ridersRouter.post(
  "/:id/offers/:offerId/accept",
  authenticate,
  asyncHandler(async (req, res) => {
    const params = offerParamsSchema.safeParse(req.params);
    if (!params.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Invalid offer parameters",
        params.error.flatten(),
      );
    }

    const actor = req.user!;
    if (
      actor.role !== "admin" &&
      !(actor.role === "rider" && actor.id === params.data.id)
    ) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "You can only accept your own offers",
      );
    }

    const result = await acceptOffer(params.data.id, params.data.offerId);
    res.json(result);
  }),
);

interface AcceptedOffer {
  order_id: string;
  rider_id: string;
  offer_id: string;
  status: "ACCEPTED";
  active_orders_count: number;
  capacity: number;
}

async function acceptOffer(
  riderId: string,
  offerId: string,
): Promise<AcceptedOffer> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const lookup = await client.query<{ order_id: string; rider_id: string }>(
      "SELECT order_id, rider_id FROM dispatch_offers WHERE id = $1",
      [offerId],
    );
    const offerReference = lookup.rows[0];
    if (!offerReference) {
      throw new AppError(409, "OFFER_NOT_PENDING", "Offer not found");
    }
    if (offerReference.rider_id !== riderId) {
      throw new AppError(
        409,
        "OFFER_NOT_PENDING",
        "Offer does not belong to this rider",
      );
    }

    const rider = await client.query<RiderRow>(
      "SELECT user_id, capacity, active_orders_count FROM riders WHERE user_id = $1 FOR UPDATE",
      [riderId],
    );
    if (rider.rowCount === 0) {
      throw new AppError(404, "RIDER_NOT_FOUND", "Rider not found");
    }

    const order = await client.query<{
      id: string;
      status: string;
      rider_id: string | null;
    }>("SELECT id, status, rider_id FROM orders WHERE id = $1 FOR UPDATE", [
      offerReference.order_id,
    ]);
    if (order.rowCount === 0) {
      throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
    }

    const offer = await client.query<{
      id: string;
      status: string;
      expires_at: Date;
      rider_id: string;
    }>(
      `SELECT id, status, expires_at, rider_id
       FROM dispatch_offers WHERE id = $1 FOR UPDATE`,
      [offerId],
    );
    if (offer.rowCount === 0) {
      throw new AppError(409, "OFFER_NOT_PENDING", "Offer not found");
    }

    const offerRow = offer.rows[0];
    if (offerRow.rider_id !== riderId) {
      throw new AppError(
        409,
        "OFFER_NOT_PENDING",
        "Offer does not belong to this rider",
      );
    }
    if (offerRow.status !== "PENDING") {
      throw new AppError(
        409,
        "OFFER_NOT_PENDING",
        "Offer is no longer pending",
      );
    }
    if (offerRow.expires_at.getTime() <= Date.now()) {
      throw new AppError(409, "OFFER_EXPIRED", "Offer has expired");
    }

    const orderRow = order.rows[0];
    if (orderRow.status !== "READY") {
      throw new AppError(
        409,
        "INVALID_ORDER_STATUS",
        `Order is ${orderRow.status}`,
      );
    }
    if (orderRow.rider_id !== null) {
      throw new AppError(
        409,
        "ORDER_ALREADY_ASSIGNED",
        "Order is already assigned",
      );
    }

    const riderRow = rider.rows[0];
    if (riderRow.active_orders_count >= riderRow.capacity) {
      throw new AppError(409, "RIDER_AT_CAPACITY", "Rider is at capacity");
    }

    await client.query(
      `UPDATE dispatch_offers
       SET status = 'ACCEPTED'
       WHERE id = $1`,
      [offerId],
    );
    await client.query(
      `UPDATE dispatch_offers
       SET status = 'EXPIRED'
       WHERE order_id = $1 AND status = 'PENDING' AND id <> $2`,
      [offerReference.order_id, offerId],
    );
    await client.query(
      `UPDATE orders SET rider_id = $2, updated_at = NOW() WHERE id = $1`,
      [offerReference.order_id, riderId],
    );
    const updatedRider = await client.query<RiderRow>(
      `UPDATE riders
       SET active_orders_count = active_orders_count + 1
       WHERE user_id = $1
       RETURNING user_id, capacity, active_orders_count`,
      [riderId],
    );

    await client.query("COMMIT");
    const acceptedRider = updatedRider.rows[0];
    return {
      order_id: offerReference.order_id,
      rider_id: riderId,
      offer_id: offerId,
      status: "ACCEPTED",
      active_orders_count: acceptedRider.active_orders_count,
      capacity: acceptedRider.capacity,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
