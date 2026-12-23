import { Router } from "express";
import { z } from "zod";
import { pool } from "../../db/pool.js";
import { authenticate } from "../auth/middleware.js";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { AppError } from "../../utils/app-error.js";
import { env } from "../../config/env.js";
import {
  classifyDelayReason,
  getAllSupportToolResults,
  supportToolNames,
  type DispatchOfferEntry,
} from "./service.js";
import { generateGroundedAnswer } from "./llm.js";

const askSchema = z
  .object({
    order_id: z.uuid(),
    question: z.string().trim().min(1).max(2000),
  })
  .strict();

export const supportRouter = Router();

supportRouter.post(
  "/ask",
  authenticate,
  validate("body", askSchema),
  asyncHandler(async (req, res) => {
    const { order_id: orderId, question } = askSchema.parse(req.body);
    const access = await pool.query<{ id: string; customer_id: string }>(
      "SELECT id, customer_id FROM orders WHERE id = $1",
      [orderId],
    );
    const orderAccess = access.rows[0];
    if (!orderAccess) {
      throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
    }

    const actor = req.user!;
    if (
      actor.role !== "admin" &&
      !(actor.role === "customer" && actor.id === orderAccess.customer_id)
    ) {
      throw new AppError(403, "FORBIDDEN", "You cannot access this order");
    }

    const results = await getAllSupportToolResults(orderId);
    const offers = results.get_order_timeline.filter(
      (entry): entry is DispatchOfferEntry => entry.kind === "dispatch_offer",
    );
    const delayReason = classifyDelayReason(
      results.get_order_status,
      results.get_order_timeline,
      offers,
      results.get_order_status.rider_id
        ? { online: results.get_rider_eta.rider_online }
        : null,
    );
    let mode: "llm" | "tool_fallback" = "tool_fallback";
    let answer = buildToolFallbackAnswer(orderId, results, delayReason);
    if (env.GEMINI_API_KEY) {
      try {
        answer = await generateGroundedAnswer(
          question,
          orderId,
          delayReason,
          results,
        );
        mode = "llm";
      } catch (error) {
        console.warn("Gemini support request failed; using tool fallback", {
          order_id: orderId,
          error_code:
            error instanceof AppError ? error.code : "GEMINI_REQUEST_FAILED",
        });
      }
    }

    res.json({
      order_id: orderId,
      answer,
      delay_reason: delayReason,
      order_status: results.get_order_status.status,
      tools_called: supportToolNames,
      mode,
    });
  }),
);

function buildToolFallbackAnswer(
  orderId: string,
  results: Awaited<ReturnType<typeof getAllSupportToolResults>>,
  delayReason: string,
): string {
  const order = results.get_order_status;
  const eta = results.get_rider_eta;
  const etaText =
    eta.eta_minutes === null
      ? " A delivery ETA is not currently available."
      : ` The estimated travel time is ${eta.eta_minutes} minute(s).`;
  const onlineText = order.rider_id
    ? ` The assigned rider is ${eta.rider_online ? "online" : "offline"}.`
    : " No rider is currently assigned.";
  return `Order ${orderId} is ${order.status}; payment status is ${order.payment_status}.${etaText}${onlineText} Delay classification: ${delayReason}.`;
}
