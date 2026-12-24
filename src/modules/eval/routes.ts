import { Router } from "express";
import { randomUUID } from "node:crypto";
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
    const riderRecords = Array.from({ length: input.riders }, (_, index) => {
      const id = randomUUID();
      return {
        id,
        token: signToken({ id, role: "rider" }),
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
          token: signToken({ id, role: "restaurant" }),
          name: `Eval Restaurant ${index + 1}`,
          lat: offsetCoordinate(input.near.lat, index + 2, 0.001),
          lng: offsetLongitude(input.near.lng, index + 6, 0.001),
        };
      },
    );
    const customers = Array.from({ length: input.customers }, () => {
      const id = randomUUID();
      return { id, token: signToken({ id, role: "customer" }) };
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
