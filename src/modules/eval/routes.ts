import { Router } from "express";
import { createHmac, randomUUID } from "node:crypto";
import { z } from "zod";
import { env } from "../../config/env.js";
import { pool } from "../../db/pool.js";
import { validate } from "../../middleware/validate.js";
import { signToken } from "../auth/jwt.js";
import { authenticate } from "../auth/middleware.js";
import type { Role } from "../auth/types.js";
import { AppError } from "../../utils/app-error.js";
import { asyncHandler } from "../../utils/async-handler.js";

const actorsSchema = z
  .object({
    riders: z.number().int().min(0).max(1000),
    restaurants: z.number().int().min(0).max(1000),
    customers: z.number().int().min(0).max(1000),
    near: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      })
      .strict(),
    rider_capacity: z.number().int().min(1).max(100),
  })
  .strict();

const paymentSignatureSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal("payment.succeeded"),
    data: z
      .object({
        order_id: z.uuid(),
        amount: z
          .number()
          .finite()
          .min(0)
          .max(9_999_999_999.99)
          .refine((amount) => Number(amount.toFixed(2)) === amount),
      })
      .strict(),
  })
  .strict();

interface Actor {
  id: string;
  token: string;
  capacity?: number;
}

function offsetCoordinate(value: number, index: number, span: number): number {
  return Math.max(-90, Math.min(90, value + ((index % 9) - 4) * span));
}

function offsetLongitude(value: number, index: number, span: number): number {
  return Math.max(-180, Math.min(180, value + ((index % 9) - 4) * span));
}

export const evalRouter = Router();

evalRouter.post(
  "/actors",
  (req, res, next) => {
    if (env.ENABLE_EVAL_HOOKS !== "true") {
      next(new AppError(404, "NOT_FOUND", "Route not found"));
      return;
    }
    next();
  },
  validate("body", actorsSchema),
  asyncHandler(async (req, res) => {
    const input = actorsSchema.parse(req.body);
    const riderRecords = Array.from({ length: input.riders }, (_, index) => {
      const id = randomUUID();
      return {
        id,
        token: signToken({ id, role: "rider", evalActor: true }),
        capacity: input.rider_capacity,
        lat: offsetCoordinate(input.near.lat, index, 0.0007),
        lng: offsetLongitude(input.near.lng, index + 3, 0.0007),
      };
    });
    const restaurantRecords = Array.from(
      { length: input.restaurants },
      (_, index) => {
        const id = randomUUID();
        return {
          id,
          token: signToken({ id, role: "restaurant", evalActor: true }),
          name: `Eval Restaurant ${index + 1}`,
          lat: offsetCoordinate(input.near.lat, index + 2, 0.001),
          lng: offsetLongitude(input.near.lng, index + 6, 0.001),
        };
      },
    );
    const customers = Array.from({ length: input.customers }, () => {
      const id = randomUUID();
      return {
        id,
        token: signToken({ id, role: "customer", evalActor: true }),
      };
    });
    const riders: Actor[] = riderRecords.map(({ id, token, capacity }) => ({
      id,
      token,
      capacity,
    }));
    const restaurants: Actor[] = restaurantRecords.map(({ id, token }) => ({
      id,
      token,
    }));
    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      const allActors = [
        ...riderRecords.map(({ id }) => ({ id, role: "rider" as const })),
        ...restaurantRecords.map(({ id }) => ({ id, role: "restaurant" as const })),
        ...customers.map(({ id }) => ({ id, role: "customer" as const })),
      ];
      await client.query(
        `INSERT INTO users (id, role)
         SELECT actor.id, actor.role
         FROM unnest($1::uuid[], $2::user_role[]) AS actor(id, role)`,
        [allActors.map(({ id }) => id), allActors.map(({ role }) => role)],
      );
      await client.query(
        `INSERT INTO riders (user_id, capacity, is_online, last_seen_at, lat, lng)
         SELECT actor.user_id, actor.capacity, true, now(), actor.lat, actor.lng
         FROM unnest($1::uuid[], $2::int[], $3::float8[], $4::float8[])
           AS actor(user_id, capacity, lat, lng)`,
        [
          riderRecords.map(({ id }) => id),
          riderRecords.map(({ capacity }) => capacity),
          riderRecords.map(({ lat }) => lat),
          riderRecords.map(({ lng }) => lng),
        ],
      );
      await client.query(
        `INSERT INTO restaurants (user_id, name, lat, lng)
         SELECT actor.user_id, actor.name, actor.lat, actor.lng
         FROM unnest($1::uuid[], $2::text[], $3::float8[], $4::float8[])
           AS actor(user_id, name, lat, lng)`,
        [
          restaurantRecords.map(({ id }) => id),
          restaurantRecords.map(({ name }) => name),
          restaurantRecords.map(({ lat }) => lat),
          restaurantRecords.map(({ lng }) => lng),
        ],
      );

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    const asRole = (actors: Actor[], role: Role) =>
      actors.map(({ id, token, capacity }) =>
        role === "rider" ? { id, token, capacity } : { id, token },
      );
    res.status(201).json({
      riders: asRole(riders, "rider"),
      restaurants: asRole(restaurants, "restaurant"),
      customers: asRole(customers, "customer"),
    });
  }),
);

evalRouter.post(
  "/payment-signature",
  (req, res, next) => {
    if (env.ENABLE_EVAL_HOOKS !== "true") {
      next(new AppError(404, "NOT_FOUND", "Route not found"));
      return;
    }
    next();
  },
  authenticate,
  validate("body", paymentSignatureSchema),
  asyncHandler(async (req, res) => {
    const actor = req.user!;
    if (actor.role !== "customer" || actor.evalActor !== true) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Only an evaluation customer can sign a test payment event",
      );
    }

    const event = paymentSignatureSchema.parse(req.body);
    const order = await pool.query<{
      customer_id: string;
      total: string;
      status: string;
      payment_status: string;
    }>(
      "SELECT customer_id, total, status, payment_status FROM orders WHERE id = $1",
      [event.data.order_id],
    );
    const orderRow = order.rows[0];
    if (!orderRow || orderRow.customer_id !== actor.id) {
      throw new AppError(404, "ORDER_NOT_FOUND", "Evaluation order not found");
    }
    if (Number(orderRow.total) !== event.data.amount) {
      throw new AppError(
        409,
        "PAYMENT_AMOUNT_MISMATCH",
        "The payment amount does not match the order total",
      );
    }
    if (orderRow.status !== "PLACED" || orderRow.payment_status !== "PENDING") {
      throw new AppError(
        409,
        "TEST_PAYMENT_NOT_ALLOWED",
        "A test payment can only be signed for an unpaid PLACED evaluation order",
      );
    }

    const body = JSON.stringify(event);
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const digest = createHmac("sha256", env.PAYMENT_WEBHOOK_SECRET)
      .update(`${timestamp}.${body}`)
      .digest("hex");
    res.json({
      body,
      signature: `t=${timestamp},v1=${digest}`,
    });
  }),
);
