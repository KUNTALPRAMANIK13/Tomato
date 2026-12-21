import { Router } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { pool } from "../../db/pool.js";
import { validate } from "../../middleware/validate.js";
import { signToken } from "../auth/jwt.js";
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
    const riders: Actor[] = [];
    const restaurants: Actor[] = [];
    const customers: Actor[] = [];
    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      for (let index = 0; index < input.riders; index += 1) {
        const location = [
          offsetCoordinate(input.near.lat, index, 0.0007),
          offsetLongitude(input.near.lng, index + 3, 0.0007),
        ];
        const user = await client.query<{ id: string }>(
          "INSERT INTO users (role) VALUES ('rider') RETURNING id",
        );
        const id = user.rows[0].id;
        await client.query(
          "INSERT INTO riders (user_id, capacity, is_online, last_seen_at, lat, lng) VALUES ($1, $2, true, now(), $3, $4)",
          [id, input.rider_capacity, ...location],
        );
        riders.push({
          id,
          token: signToken({ id, role: "rider" }),
          capacity: input.rider_capacity,
        });
      }

      for (let index = 0; index < input.restaurants; index += 1) {
        const location = [
          offsetCoordinate(input.near.lat, index + 2, 0.001),
          offsetLongitude(input.near.lng, index + 6, 0.001),
        ];
        const user = await client.query<{ id: string }>(
          "INSERT INTO users (role) VALUES ('restaurant') RETURNING id",
        );
        const id = user.rows[0].id;
        await client.query(
          "INSERT INTO restaurants (user_id, name, lat, lng) VALUES ($1, $2, $3, $4)",
          [id, `Eval Restaurant ${index + 1}`, ...location],
        );
        restaurants.push({ id, token: signToken({ id, role: "restaurant" }) });
      }

      for (let index = 0; index < input.customers; index += 1) {
        const user = await client.query<{ id: string }>(
          "INSERT INTO users (role) VALUES ('customer') RETURNING id",
        );
        const id = user.rows[0].id;
        customers.push({ id, token: signToken({ id, role: "customer" }) });
      }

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
