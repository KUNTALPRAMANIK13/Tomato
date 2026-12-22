import { createHash } from "node:crypto";
import { Router } from "express";
import type { PoolClient } from "pg";
import { z } from "zod";
import { validate } from "../../middleware/validate.js";
import { pool } from "../../db/pool.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { AppError } from "../../utils/app-error.js";
import { authenticate } from "../auth/middleware.js";
import type { Role } from "../auth/types.js";

const orderStatuses = [
  "PLACED",
  "ACCEPTED",
  "READY",
  "PICKED_UP",
  "DELIVERED",
  "CANCELLED",
] as const;

const createOrderSchema = z
  .object({
    restaurant_id: z.uuid(),
    total: z
      .number()
      .finite()
      .min(0)
      .max(9_999_999_999.99)
      .refine((total) => Number(total.toFixed(2)) === total),
  })
  .strict();

const orderIdSchema = z.object({ id: z.uuid() });
const updateStatusSchema = z.object({ status: z.enum(orderStatuses) }).strict();

interface OrderRow {
  id: string;
  customer_id: string;
  restaurant_id: string;
  rider_id: string | null;
  status: (typeof orderStatuses)[number];
  total: string;
  payment_status: "PENDING" | "SUCCEEDED" | "FAILED";
  created_at: Date;
  updated_at: Date;
}

interface OrderResponse {
  id: string;
  customer_id: string;
  restaurant_id: string;
  rider_id: string | null;
  status: OrderRow["status"];
  total: number;
  payment_status: OrderRow["payment_status"];
  created_at: Date;
  updated_at: Date;
}

interface IdempotencyRow {
  request_hash: string;
  response_status: number | null;
  response_body: OrderResponse | null;
}

interface ReadyOrder {
  id: string;
  restaurant_id: string;
  status: "READY";
}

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

function toOrderResponse(row: OrderRow): OrderResponse {
  return { ...row, total: Number(row.total) };
}

function onOrderReady(order: ReadyOrder): void {
  console.info("Order ready hook", order.id, order.restaurant_id);
}

export const ordersRouter = Router();

ordersRouter.post(
  "/",
  authenticate,
  validate("body", createOrderSchema),
  asyncHandler(async (req, res) => {
    if (req.user?.role !== "customer") {
      throw new AppError(403, "FORBIDDEN", "Only customers can place orders");
    }

    const key = req.header("Idempotency-Key")?.trim();
    if (!key) {
      throw new AppError(
        400,
        "IDEMPOTENCY_KEY_REQUIRED",
        "The Idempotency-Key header is required",
      );
    }
    if (key.length > 255) {
      throw new AppError(
        400,
        "INVALID_IDEMPOTENCY_KEY",
        "The Idempotency-Key header must be 255 characters or fewer",
      );
    }

    const { restaurant_id, total } = createOrderSchema.parse(req.body);
    const totalCents = Math.round(total * 100);
    const canonicalRequest = JSON.stringify({
      restaurant_id: restaurant_id.toLowerCase(),
      total_cents: totalCents,
    });
    const requestHash = createHash("sha256")
      .update(canonicalRequest)
      .digest("hex");

    const result = await withTransaction(async (client) => {
      const reservation = await client.query(
        `INSERT INTO idempotency_keys (user_id, key, request_hash)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, key) DO NOTHING
         RETURNING user_id`,
        [req.user!.id, key, requestHash],
      );

      if (reservation.rowCount === 0) {
        const existing = await client.query<IdempotencyRow>(
          `SELECT request_hash, response_status, response_body
           FROM idempotency_keys
           WHERE user_id = $1 AND key = $2
           FOR UPDATE`,
          [req.user!.id, key],
        );
        const idempotency = existing.rows[0];
        if (!idempotency || idempotency.request_hash !== requestHash) {
          throw new AppError(
            409,
            "IDEMPOTENCY_KEY_REUSED",
            "This Idempotency-Key was already used with a different request",
          );
        }
        if (!idempotency.response_body || !idempotency.response_status) {
          throw new AppError(
            409,
            "IDEMPOTENCY_REQUEST_INCOMPLETE",
            "The previous request for this key has no cached response",
          );
        }
        return {
          status: idempotency.response_status,
          body: idempotency.response_body,
        };
      }

      const restaurant = await client.query(
        "SELECT user_id FROM restaurants WHERE user_id = $1",
        [restaurant_id],
      );
      if (restaurant.rowCount === 0) {
        throw new AppError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found");
      }

      const inserted = await client.query<OrderRow>(
        `INSERT INTO orders (customer_id, restaurant_id, status, total, payment_status)
         VALUES ($1, $2, 'PLACED', $3, 'PENDING')
         RETURNING id, customer_id, restaurant_id, rider_id, status, total,
                   payment_status, created_at, updated_at`,
        [req.user!.id, restaurant_id, total.toFixed(2)],
      );
      const order = toOrderResponse(inserted.rows[0]);

      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by)
         VALUES ($1, NULL, 'PLACED', $2)`,
        [order.id, req.user!.id],
      );
      await client.query(
        `UPDATE idempotency_keys
         SET response_status = 201, response_body = $3::jsonb
         WHERE user_id = $1 AND key = $2`,
        [req.user!.id, key, JSON.stringify(order)],
      );
      return { status: 201, body: order };
    });

    res.status(result.status).json(result.body);
  }),
);

ordersRouter.get(
  "/:id",
  authenticate,
  validate("params", orderIdSchema),
  asyncHandler(async (req, res) => {
    const { id } = orderIdSchema.parse(req.params);
    const result = await pool.query<OrderRow>(
      `SELECT id, customer_id, restaurant_id, rider_id, status, total,
              payment_status, created_at, updated_at
       FROM orders WHERE id = $1`,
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

    res.json(toOrderResponse(order));
  }),
);

ordersRouter.post(
  "/:id/status",
  authenticate,
  validate("params", orderIdSchema),
  validate("body", updateStatusSchema),
  asyncHandler(async (req, res) => {
    const { id } = orderIdSchema.parse(req.params);
    const { status: targetStatus } = updateStatusSchema.parse(req.body);

    const result = await withTransaction(async (client) => {
      const selected = await client.query<OrderRow>(
        `SELECT id, customer_id, restaurant_id, rider_id, status, total,
                payment_status, created_at, updated_at
         FROM orders WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const order = selected.rows[0];
      if (!order) {
        throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
      }

      const actor = req.user!;
      const cancellation = targetStatus === "CANCELLED";
      let permitted = actor.role === "admin";

      if (cancellation) {
        if (order.status !== "PLACED" && order.status !== "ACCEPTED") {
          throw new AppError(
            409,
            "INVALID_STATE_TRANSITION",
            `An order in ${order.status} cannot be cancelled`,
          );
        }
        permitted ||=
          (actor.role === "customer" && order.customer_id === actor.id) ||
          (actor.role === "restaurant" && order.restaurant_id === actor.id);
      } else {
        const nextByCurrent: Partial<Record<OrderRow["status"], string>> = {
          PLACED: "ACCEPTED",
          ACCEPTED: "READY",
          READY: "PICKED_UP",
          PICKED_UP: "DELIVERED",
        };
        if (nextByCurrent[order.status] !== targetStatus) {
          throw new AppError(
            409,
            "INVALID_STATE_TRANSITION",
            `Cannot transition an order from ${order.status} to ${targetStatus}`,
          );
        }
        permitted ||=
          ((targetStatus === "ACCEPTED" || targetStatus === "READY") &&
            actor.role === "restaurant" &&
            order.restaurant_id === actor.id) ||
          ((targetStatus === "PICKED_UP" || targetStatus === "DELIVERED") &&
            actor.role === "rider" &&
            order.rider_id === actor.id);
      }

      if (!permitted) {
        throw new AppError(
          403,
          "FORBIDDEN",
          "You cannot change this order status",
        );
      }
      if (
        order.status === "PLACED" &&
        targetStatus === "ACCEPTED" &&
        order.payment_status !== "SUCCEEDED"
      ) {
        throw new AppError(
          409,
          "PAYMENT_REQUIRED",
          "Payment must succeed before the restaurant accepts this order",
        );
      }

      const updated = await client.query<OrderRow>(
        `UPDATE orders SET status = $2, updated_at = now()
         WHERE id = $1
         RETURNING id, customer_id, restaurant_id, rider_id, status, total,
                   payment_status, created_at, updated_at`,
        [id, targetStatus],
      );
      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by)
         VALUES ($1, $2, $3, $4)`,
        [id, order.status, targetStatus, actor.id],
      );
      if (targetStatus === "DELIVERED" && actor.role === "rider") {
        await client.query(
          `UPDATE riders
           SET active_orders_count = GREATEST(active_orders_count - 1, 0)
           WHERE user_id = $1`,
          [order.rider_id],
        );
      }

      return {
        order: toOrderResponse(updated.rows[0]),
        ready: targetStatus === "READY",
      };
    });

    if (result.ready) {
      const readyOrder: ReadyOrder = {
        id: result.order.id,
        restaurant_id: result.order.restaurant_id,
        status: "READY",
      };
      queueMicrotask(() => onOrderReady(readyOrder));
    }
    res.json(result.order);
  }),
);
