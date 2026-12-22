import { createHmac, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import type { PoolClient } from "pg";
import { z } from "zod";
import { validate } from "../../middleware/validate.js";
import { env } from "../../config/env.js";
import { pool } from "../../db/pool.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { AppError } from "../../utils/app-error.js";

const webhookSchema = z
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

interface PaymentOrderRow {
  id: string;
  total: string;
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

function verifySignature(
  signature: string | undefined,
  rawBody: Buffer | undefined,
): boolean {
  if (!signature || !rawBody) return false;
  const match = /^t=(\d+),v1=([a-fA-F0-9]{64})$/.exec(signature);
  if (!match) return false;

  const timestamp = Number(match[1]);
  if (
    !Number.isSafeInteger(timestamp) ||
    Math.abs(Date.now() / 1000 - timestamp) > 300
  ) {
    return false;
  }

  const supplied = Buffer.from(match[2], "hex");
  const expected = createHmac("sha256", env.PAYMENT_WEBHOOK_SECRET)
    .update(Buffer.concat([Buffer.from(`${match[1]}.`), rawBody]))
    .digest();
  return (
    supplied.length === expected.length && timingSafeEqual(supplied, expected)
  );
}

export const paymentsRouter = Router();

paymentsRouter.post(
  "/webhook",
  (req, _res, next) => {
    if (!verifySignature(req.header("X-Signature"), req.rawBody)) {
      next(
        new AppError(
          401,
          "INVALID_WEBHOOK_SIGNATURE",
          "The webhook signature is missing, invalid, or expired",
        ),
      );
      return;
    }
    next();
  },
  validate("body", webhookSchema),
  asyncHandler(async (req, res) => {
    const event = webhookSchema.parse(req.body);
    const result = await withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO processed_webhook_events (event_id, type, payload)
         VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (event_id) DO NOTHING
         RETURNING event_id`,
        [event.id, event.type, JSON.stringify(event)],
      );

      if (inserted.rowCount === 0) {
        return { received: true, duplicate: true as const };
      }

      const lockedOrder = await client.query<PaymentOrderRow>(
        "SELECT id, total FROM orders WHERE id = $1 FOR UPDATE",
        [event.data.order_id],
      );
      const order = lockedOrder.rows[0];
      if (!order) {
        throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
      }
      if (Number(order.total) !== event.data.amount) {
        throw new AppError(
          409,
          "PAYMENT_AMOUNT_MISMATCH",
          "The payment amount does not match the order total",
        );
      }

      await client.query(
        `UPDATE orders SET payment_status = 'SUCCEEDED', updated_at = now()
         WHERE id = $1`,
        [order.id],
      );
      return {
        received: true,
        order_id: order.id,
        payment_status: "SUCCEEDED" as const,
      };
    });

    res.status(200).json(result);
  }),
);
