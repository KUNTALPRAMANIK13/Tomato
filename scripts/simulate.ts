import "dotenv/config";
import { createHmac, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";

type SimulationMode = "full" | "dry-dispatch";
type ApiResult = {
  status: number;
  body: unknown;
  latencyMs: number;
  networkError?: string;
};

interface SimulationConfig {
  orders: number;
  riders: number;
  baseUrl: string;
  concurrency: number;
  mode: SimulationMode;
  maxDispatch: number;
  help: boolean;
}

interface SimulationStats {
  ordersPlaced: number;
  paymentsSucceeded: number;
  offersAccepted: number;
  conflicts: number;
  conflictCodes: Record<string, number>;
  paymentWebhookRetries: number;
  acceptOrderRetries: number;
  doubleAssignments: number | null;
  ridersWithMultipleAcceptedOffers: number | null;
  readyOrdersWithoutOffers: number | null;
  livePendingDispatchOffers: number | null;
  stalePendingDispatchOffers: number | null;
  expiredDispatchOffers: number | null;
  orderCreateRetries: number;
  latencies: number[];
  errors: string[];
  orderProcessingMs: number | null;
}

interface DispatchActor {
  id: string;
  token: string;
}

interface SimOrder {
  id: string;
  restaurant: DispatchActor;
}

interface DbOffer {
  id: string;
  order_id: string;
  rider_id: string;
}

const actorsSchema = z.object({
  riders: z.array(z.object({ id: z.string().uuid(), token: z.string() })),
  restaurants: z.array(z.object({ id: z.string().uuid(), token: z.string() })),
  customers: z.array(z.object({ id: z.string().uuid(), token: z.string() })),
});
const createdOrderSchema = z.object({ id: z.string().uuid() });
const orderStatusSchema = z.object({
  status: z.enum([
    "PLACED",
    "ACCEPTED",
    "READY",
    "PICKED_UP",
    "DELIVERED",
    "CANCELLED",
  ]),
});
const offersSchema = z.object({
  offers: z.array(
    z.object({
      offer_id: z.string().uuid(),
      order_id: z.string().uuid(),
    }),
  ),
});

function parseInteger(
  value: string | undefined,
  name: string,
  fallback: number,
  maximum: number,
): number {
  const parsed = value === undefined ? fallback : Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > maximum) {
    throw new Error(`${name} must be an integer from 0 to ${maximum}`);
  }
  return parsed;
}

function readConfig(args: string[]): SimulationConfig {
  const options = new Map<string, string>();
  let help = false;
  for (let index = 0; index < args.length; index += 1) {
    const option = args[index];
    if (option === "--help" || option === "-h") {
      help = true;
      continue;
    }
    if (!option.startsWith("--")) {
      throw new Error(`Unexpected argument: ${option}`);
    }
    const value = args[index + 1];
    if (!value || value.startsWith("--")) {
      throw new Error(`Missing value for ${option}`);
    }
    options.set(option, value);
    index += 1;
  }
  for (const option of options.keys()) {
    if (
      ![
        "--orders",
        "--riders",
        "--base-url",
        "--concurrency",
        "--mode",
        "--max-dispatch",
      ].includes(option)
    ) {
      throw new Error(`Unknown option: ${option}`);
    }
  }

  const orders = parseInteger(
    options.get("--orders") ?? process.env.SIMULATE_ORDERS,
    "--orders",
    300,
    1000,
  );
  const riders = parseInteger(
    options.get("--riders") ?? process.env.SIMULATE_RIDERS,
    "--riders",
    100,
    1000,
  );
  const concurrency = parseInteger(
    options.get("--concurrency") ?? process.env.SIMULATE_CONCURRENCY,
    "--concurrency",
    25,
    40,
  );
  if (concurrency < 1) {
    throw new Error("--concurrency must be an integer from 1 to 40");
  }
  const maxDispatch = parseInteger(
    options.get("--max-dispatch") ?? process.env.SIMULATE_MAX_DISPATCH,
    "--max-dispatch",
    10,
    1000,
  );
  const modeValue = options.get("--mode") ?? process.env.SIMULATE_MODE ?? "full";
  if (modeValue !== "full" && modeValue !== "dry-dispatch") {
    throw new Error("--mode must be full or dry-dispatch");
  }
  const baseUrl = (
    options.get("--base-url") ??
    process.env.BASE_URL ??
    "http://localhost:3000"
  ).replace(/\/$/, "");
  const parsedUrl = new URL(baseUrl);
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error("--base-url must use http or https");
  }
  if (orders < 1 || riders < 1) {
    throw new Error("--orders and --riders must both be at least 1");
  }

  return {
    orders,
    riders,
    baseUrl,
    concurrency,
    mode: modeValue,
    maxDispatch,
    help,
  };
}

function printHelp(): void {
  console.log(
    [
      "Tomato Live simulator",
      "Options: --orders 300 --riders 100 --base-url URL --concurrency 25",
      "         --mode full|dry-dispatch --max-dispatch 10",
      "Concurrency is bounded to 1..40. Dry mode uses Neon-seeded offers and sends no QStash messages.",
      "Defaults can also be set with SIMULATE_ORDERS, SIMULATE_RIDERS,",
      "SIMULATE_CONCURRENCY, SIMULATE_MODE, SIMULATE_MAX_DISPATCH, and BASE_URL.",
    ].join("\n"),
  );
}

async function mapConcurrent<T, R>(
  values: T[],
  concurrency: number,
  work: (value: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(values.length);
  let nextIndex = 0;
  const workers = Array.from(
    { length: Math.min(concurrency, values.length) },
    async () => {
      while (nextIndex < values.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await work(values[index], index);
      }
    },
  );
  await Promise.all(workers);
  return results;
}

async function apiRequest(
  baseUrl: string,
  path: string,
  method: "GET" | "POST",
  token?: string,
  body?: string,
  extraHeaders: Record<string, string> = {},
): Promise<ApiResult> {
  const started = performance.now();
  try {
    const headers: Record<string, string> = { ...extraHeaders };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(20_000),
    });
    const text = await response.text();
    let responseBody: unknown = null;
    if (text) {
      try {
        responseBody = JSON.parse(text) as unknown;
      } catch {
        responseBody = text;
      }
    }
    return {
      status: response.status,
      body: responseBody,
      latencyMs: performance.now() - started,
    };
  } catch (error) {
    return {
      status: 0,
      body: null,
      latencyMs: performance.now() - started,
      networkError: error instanceof Error ? error.message : "Unknown network error",
    };
  }
}

async function createOrderWithRetry(
  baseUrl: string,
  token: string,
  body: string,
  idempotencyKey: string,
  stats: SimulationStats,
): Promise<ApiResult> {
  const maxRetries = 2;
  for (let attempt = 0; ; attempt += 1) {
    const result = await apiRequest(
      baseUrl,
      "/api/orders",
      "POST",
      token,
      body,
      { "Idempotency-Key": idempotencyKey },
    );
    if (
      attempt >= maxRetries ||
      (result.status < 500 && result.status !== 0)
    ) {
      return result;
    }
    stats.orderCreateRetries += 1;
    await delay(250 * 2 ** attempt);
  }
}

async function postWebhookWithRetry(
  baseUrl: string,
  body: string,
  signature: string,
  stats: SimulationStats,
): Promise<ApiResult> {
  const maxRetries = 2;
  for (let attempt = 0; ; attempt += 1) {
    const result = await apiRequest(
      baseUrl,
      "/api/payments/webhook",
      "POST",
      undefined,
      body,
      { "X-Signature": signature },
    );
    if (
      attempt >= maxRetries ||
      (result.status < 500 && result.status !== 0)
    ) {
      return result;
    }
    stats.paymentWebhookRetries += 1;
    await delay(250 * 2 ** attempt);
  }
}

async function acceptOrderWithRetry(
  baseUrl: string,
  orderId: string,
  restaurantToken: string,
  stats: SimulationStats,
): Promise<ApiResult> {
  const maxRetries = 2;
  let lastResult: ApiResult | undefined;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const result = await apiRequest(
      baseUrl,
      `/api/orders/${orderId}/status`,
      "POST",
      restaurantToken,
      JSON.stringify({ status: "ACCEPTED" }),
    );
    lastResult = result;
    if (result.status === 200) return result;

    const isTransientFailure = result.status >= 500 || result.status === 0;
    const isTransitionConflict =
      result.status === 409 &&
      result.body !== null &&
      typeof result.body === "object" &&
      "error" in result.body &&
      result.body.error !== null &&
      typeof result.body.error === "object" &&
      "code" in result.body.error &&
      result.body.error.code === "INVALID_STATE_TRANSITION";
    if (!isTransientFailure && !isTransitionConflict) return result;

    const current = await apiRequest(
      baseUrl,
      `/api/orders/${orderId}`,
      "GET",
      restaurantToken,
    );
    if (current.status === 200) {
      const currentOrder = orderStatusSchema.safeParse(current.body);
      if (currentOrder.success && currentOrder.data.status === "ACCEPTED") {
        return { ...result, status: 200, body: current.body };
      }
      if (
        isTransitionConflict ||
        (currentOrder.success && currentOrder.data.status !== "PLACED")
      ) {
        return result;
      }
    }

    if (attempt === maxRetries) return result;
    stats.acceptOrderRetries += 1;
    await delay(250 * 2 ** attempt);
  }
  return lastResult ?? {
    status: 0,
    body: null,
    latencyMs: 0,
    networkError: "No order acceptance attempt was made",
  };
}

function recordResult(
  stats: SimulationStats,
  label: string,
  result: ApiResult,
  acceptedStatuses: number[],
): void {
  stats.latencies.push(result.latencyMs);
  if (result.status === 409) {
    stats.conflicts += 1;
    if (
      result.body !== null &&
      typeof result.body === "object" &&
      "error" in result.body &&
      result.body.error !== null &&
      typeof result.body.error === "object" &&
      "code" in result.body.error &&
      typeof result.body.error.code === "string"
    ) {
      const code = result.body.error.code;
      stats.conflictCodes[code] = (stats.conflictCodes[code] ?? 0) + 1;
    }
    return;
  }
  if (!acceptedStatuses.includes(result.status)) {
    const detail = result.networkError ?? JSON.stringify(result.body);
    stats.errors.push(`${label}: HTTP ${result.status}${detail ? ` (${detail})` : ""}`);
  }
}

function signatureFor(body: string, secret: string): string {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const digest = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

function printSummary(
  stats: SimulationStats,
  totalElapsedMs: number,
): void {
  const average =
    stats.latencies.length === 0
      ? 0
      : stats.latencies.reduce((sum, latency) => sum + latency, 0) /
        stats.latencies.length;
  const doubleAssignmentValue =
    stats.doubleAssignments === null
      ? "NOT VERIFIED"
      : stats.doubleAssignments === 0
        ? "0 (PASS)"
        : `${stats.doubleAssignments} (FAIL)`;
  console.table([
    { metric: "Orders placed", value: stats.ordersPlaced },
    { metric: "Payments succeeded", value: stats.paymentsSucceeded },
    { metric: "Offers accepted", value: stats.offersAccepted },
    { metric: "409 conflicts safely caught", value: stats.conflicts },
    {
      metric: "409 conflict codes",
      value:
        Object.entries(stats.conflictCodes)
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([code, count]) => `${code}: ${count}`)
          .join(", ") || "none",
    },
    { metric: "Order create retries", value: stats.orderCreateRetries },
    { metric: "Payment webhook retries", value: stats.paymentWebhookRetries },
    { metric: "Order acceptance retries", value: stats.acceptOrderRetries },
    { metric: "Double assignments", value: doubleAssignmentValue },
    {
      metric: "Riders with multiple accepted offers",
      value: stats.ridersWithMultipleAcceptedOffers ?? "NOT VERIFIED",
    },
    {
      metric: "READY orders without offers",
      value: stats.readyOrdersWithoutOffers ?? "NOT VERIFIED",
    },
    {
      metric: "Live pending dispatch offers",
      value: stats.livePendingDispatchOffers ?? "NOT VERIFIED",
    },
    {
      metric: "Stale pending dispatch offers",
      value: stats.stalePendingDispatchOffers ?? "NOT VERIFIED",
    },
    {
      metric: "Expired dispatch offers",
      value: stats.expiredDispatchOffers ?? "NOT VERIFIED",
    },
    { metric: "Average request latency (ms)", value: average.toFixed(1) },
    {
      metric: "Order processing time (s)",
      value:
        stats.orderProcessingMs === null
          ? "INCOMPLETE"
          : (stats.orderProcessingMs / 1000).toFixed(1),
    },
    { metric: "Total elapsed time (s)", value: (totalElapsedMs / 1000).toFixed(1) },
    { metric: "Errors", value: stats.errors.length },
  ]);
  if (stats.errors.length > 0) {
    console.error("Simulation errors:");
    for (const error of stats.errors) console.error(`- ${error}`);
  }
}

function createDatabasePool(databaseUrl: string): Pool {
  return new Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    ssl: databaseUrl.includes("localhost")
      ? undefined
      : { rejectUnauthorized: false },
  });
}

async function createDryDispatchOffers(
  database: Pool,
  orders: SimOrder[],
  riders: DispatchActor[],
): Promise<DbOffer[]> {
  if (orders.length === 0 || riders.length === 0) return [];

  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const orderIds = orders.map((order) => order.id);
    const transitioned = await client.query<{ id: string }>(
      `UPDATE orders
       SET status = 'READY', updated_at = NOW()
       WHERE id = ANY($1::uuid[]) AND status = 'ACCEPTED'
       RETURNING id`,
      [orderIds],
    );
    if (transitioned.rowCount !== orders.length) {
      throw new Error(
        `Dry-dispatch expected ${orders.length} ACCEPTED orders in DATABASE_URL; found ${transitioned.rowCount}`,
      );
    }

    await client.query(
      `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by)
       SELECT id, 'ACCEPTED', 'READY', restaurant_id
       FROM orders
       WHERE id = ANY($1::uuid[])`,
      [orderIds],
    );

    const offerPlan = orders.map((order, index) => ({
      orderId: order.id,
      riderId: riders[index % riders.length].id,
    }));
    offerPlan.push({
      orderId: orders[0].id,
      riderId: riders.length > 1 ? riders[1].id : riders[0].id,
    });

    const inserted = await client.query<DbOffer>(
      `INSERT INTO dispatch_offers (order_id, rider_id, status, expires_at)
       SELECT planned.order_id, planned.rider_id, 'PENDING', NOW() + interval '10 minutes'
       FROM unnest($1::uuid[], $2::uuid[]) AS planned(order_id, rider_id)
       RETURNING id, order_id, rider_id`,
      [
        offerPlan.map((offer) => offer.orderId),
        offerPlan.map((offer) => offer.riderId),
      ],
    );
    await client.query("COMMIT");
    return inserted.rows;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function auditAcceptedOffers(
  database: Pool,
  orderIds: string[],
  riderIds: string[],
): Promise<{
  doubleAssignments: number;
  riderReuse: number;
  readyOrdersWithoutOffers: number;
  livePendingOffers: number;
  stalePendingOffers: number;
  expiredOffers: number;
}> {
  const [orders, riders, dispatch] = await Promise.all([
    database.query<{ order_id: string; accepted_count: number }>(
      `SELECT order_id, COUNT(*)::int AS accepted_count
       FROM dispatch_offers
       WHERE status = 'ACCEPTED' AND order_id = ANY($1::uuid[])
       GROUP BY order_id
       HAVING COUNT(*) > 1`,
      [orderIds],
    ),
    database.query<{ rider_id: string; accepted_count: number }>(
      `SELECT rider_id, COUNT(*)::int AS accepted_count
       FROM dispatch_offers
       WHERE status = 'ACCEPTED' AND rider_id = ANY($1::uuid[])
       GROUP BY rider_id
       HAVING COUNT(*) > 1`,
      [riderIds],
    ),
    database.query<{
      offered_orders: number;
      live_pending_offers: number;
      stale_pending_offers: number;
      expired_offers: number;
    }>(
      `SELECT COUNT(DISTINCT order_id)::int AS offered_orders,
              COUNT(*) FILTER (
                WHERE status = 'PENDING' AND expires_at > NOW()
              )::int AS live_pending_offers,
              COUNT(*) FILTER (
                WHERE status = 'PENDING' AND expires_at <= NOW()
              )::int AS stale_pending_offers,
              COUNT(*) FILTER (WHERE status = 'EXPIRED')::int AS expired_offers
       FROM dispatch_offers
       WHERE order_id = ANY($1::uuid[])`,
      [orderIds],
    ),
  ]);
  const dispatchCounts = dispatch.rows[0];
  return {
    doubleAssignments: orders.rows.length,
    riderReuse: riders.rows.length,
    readyOrdersWithoutOffers:
      orderIds.length - Number(dispatchCounts?.offered_orders ?? 0),
    livePendingOffers: Number(dispatchCounts?.live_pending_offers ?? 0),
    stalePendingOffers: Number(dispatchCounts?.stale_pending_offers ?? 0),
    expiredOffers: Number(dispatchCounts?.expired_offers ?? 0),
  };
}

async function refreshRiderLocations(
  config: SimulationConfig,
  stats: SimulationStats,
  riders: DispatchActor[],
  step: number,
): Promise<void> {
  await mapConcurrent(riders, config.concurrency, async (rider, index) => {
    const drift = ((step % 5) - 2) * 0.00003;
    const response = await apiRequest(
      config.baseUrl,
      `/api/riders/${rider.id}/location`,
      "POST",
      rider.token,
      JSON.stringify({
        lat: 22.5 + (index % 10) * 0.00015 + drift,
        lng: 88.3 + (Math.floor(index / 10) % 10) * 0.00015 - drift,
      }),
    );
    recordResult(stats, `Refresh location for rider ${rider.id}`, response, [200]);
  });
}

async function pollAndAcceptOffers(
  config: SimulationConfig,
  stats: SimulationStats,
  riders: Array<DispatchActor & { id: string }>,
  targetOrderIds: Set<string>,
): Promise<void> {
  if (targetOrderIds.size === 0) return;

  const acceptedOrderIds = new Set<string>();
  const attemptedOfferIds = new Set<string>();
  const deadline = Date.now() + 60_000;
  const successfulTarget = Math.min(targetOrderIds.size, riders.length);
  let lastLocationRefresh = Date.now();
  let locationStep = 1;

  while (Date.now() < deadline && acceptedOrderIds.size < successfulTarget) {
    if (Date.now() - lastLocationRefresh >= 20_000) {
      await refreshRiderLocations(config, stats, riders, locationStep);
      locationStep += 1;
      lastLocationRefresh = Date.now();
    }
    const listed = await mapConcurrent(
      riders,
      config.concurrency,
      async (rider) => {
        const response = await apiRequest(
          config.baseUrl,
          `/api/riders/${rider.id}/offers`,
          "GET",
          rider.token,
        );
        recordResult(stats, `Poll offers for rider ${rider.id}`, response, [200]);
        if (response.status !== 200) return [];
        const parsed = offersSchema.safeParse(response.body);
        if (!parsed.success) {
          stats.errors.push(`Poll offers for rider ${rider.id}: invalid response`);
          return [];
        }
        return parsed.data.offers.map((offer) => ({
          ...offer,
          riderId: rider.id,
          riderToken: rider.token,
        }));
      },
    );

    const pending = listed
      .flat()
      .filter((offer) => !attemptedOfferIds.has(offer.offer_id));
    for (const offer of pending) attemptedOfferIds.add(offer.offer_id);
    await mapConcurrent(pending, config.concurrency, async (offer) => {
      const response = await apiRequest(
        config.baseUrl,
        `/api/riders/${offer.riderId}/offers/${offer.offer_id}/accept`,
        "POST",
        offer.riderToken,
      );
      recordResult(stats, `Accept offer ${offer.offer_id}`, response, [200]);
      if (response.status === 200) {
        stats.offersAccepted += 1;
        acceptedOrderIds.add(offer.order_id);
      }
    });

    if (acceptedOrderIds.size < successfulTarget) await delay(1000);
  }

  if (acceptedOrderIds.size < successfulTarget) {
    stats.errors.push(
      `Offer polling timed out after 60s: accepted ${acceptedOrderIds.size} of ${successfulTarget} possible orders`,
    );
  }
}

async function runSimulation(config: SimulationConfig): Promise<void> {
  const stats: SimulationStats = {
    ordersPlaced: 0,
    paymentsSucceeded: 0,
    offersAccepted: 0,
    conflicts: 0,
    conflictCodes: {},
    paymentWebhookRetries: 0,
    acceptOrderRetries: 0,
    doubleAssignments: null,
    ridersWithMultipleAcceptedOffers: null,
    readyOrdersWithoutOffers: null,
    livePendingDispatchOffers: null,
    stalePendingDispatchOffers: null,
    expiredDispatchOffers: null,
    orderCreateRetries: 0,
    latencies: [],
    errors: [],
    orderProcessingMs: null,
  };
  const totalStarted = performance.now();
  let orderStarted: number | undefined;
  let database: Pool | undefined;

  try {
    const paymentSecret = process.env.PAYMENT_WEBHOOK_SECRET;
    const databaseUrl = process.env.DATABASE_URL;
    if (!paymentSecret) {
      throw new Error("PAYMENT_WEBHOOK_SECRET is required to sign payment events");
    }
    if (!databaseUrl) {
      throw new Error("DATABASE_URL is required for the double-assignment audit");
    }
    database = createDatabasePool(databaseUrl);

    const warmup = await apiRequest(config.baseUrl, "/health", "GET");
    recordResult(stats, "Warmup GET /health", warmup, [200]);
    if (warmup.status !== 200) {
      throw new Error("Warmup GET /health failed; refusing to start benchmark");
    }

    const actorResult = await apiRequest(
      config.baseUrl,
      "/api/eval/actors",
      "POST",
      undefined,
      JSON.stringify({
        riders: config.riders,
        restaurants: Math.max(1, Math.min(config.orders, config.riders)),
        customers: Math.max(1, Math.min(config.orders, config.riders)),
        near: { lat: 22.5, lng: 88.3 },
        rider_capacity: 1,
      }),
    );
    recordResult(stats, "Create eval actors", actorResult, [201]);
    if (actorResult.status !== 201) {
      if (actorResult.status === 0) {
        throw new Error(
          `POST /api/eval/actors returned no HTTP response (${actorResult.networkError ?? "network error"}); check Vercel function logs and Neon connectivity. The server may still have committed actors after the client timed out.`,
        );
      }
      if (actorResult.status === 404) {
        throw new Error(
          "POST /api/eval/actors returned 404; set ENABLE_EVAL_HOOKS=true in the Vercel environment and redeploy.",
        );
      }
      throw new Error(
        `POST /api/eval/actors returned HTTP ${actorResult.status}: ${JSON.stringify(actorResult.body)}`,
      );
    }
    const parsedActors = actorsSchema.safeParse(actorResult.body);
    if (!parsedActors.success) {
      stats.errors.push("Eval actors: response did not match the actor contract");
      throw new Error("Eval actor response did not match the API contract");
    }
    const actors = parsedActors.data;
    const expectedOtherActors = Math.max(
      1,
      Math.min(config.orders, config.riders),
    );
    if (
      actors.riders.length !== config.riders ||
      actors.restaurants.length !== expectedOtherActors ||
      actors.customers.length !== expectedOtherActors
    ) {
      throw new Error("Eval actor endpoint returned fewer actors than requested");
    }

    await mapConcurrent(actors.riders, config.concurrency, async (rider, index) => {
      const lat = 22.5 + (index % 10) * 0.00015;
      const lng = 88.3 + (Math.floor(index / 10) % 10) * 0.00015;
      const response = await apiRequest(
        config.baseUrl,
        `/api/riders/${rider.id}/location`,
        "POST",
        rider.token,
        JSON.stringify({ lat, lng }),
      );
      recordResult(stats, `Initial location for rider ${rider.id}`, response, [200]);
    });

    orderStarted = performance.now();
    const orderResults = await mapConcurrent(
      Array.from({ length: config.orders }, (_, index) => index),
      config.concurrency,
      async (index): Promise<SimOrder | null> => {
        const customer = actors.customers[index % actors.customers.length];
        const restaurant = actors.restaurants[index % actors.restaurants.length];
        const idempotencyKey = `tomato-sim-${randomUUID()}`;
        const requestBody = JSON.stringify({
          restaurant_id: restaurant.id,
          total: 25.5,
        });
        const response = await createOrderWithRetry(
          config.baseUrl,
          customer.token,
          requestBody,
          idempotencyKey,
          stats,
        );
        recordResult(stats, `Create order ${index + 1}`, response, [201]);
        if (response.status !== 201) return null;
        const parsed = createdOrderSchema.safeParse(response.body);
        if (!parsed.success) {
          stats.errors.push(`Create order ${index + 1}: invalid success response`);
          return null;
        }
        stats.ordersPlaced += 1;
        return { id: parsed.data.id, restaurant };
      },
    );
    const placed = orderResults.filter(
      (order): order is SimOrder => order !== null,
    );

    const paidResults = await mapConcurrent(
      placed,
      config.concurrency,
      async (order): Promise<SimOrder | null> => {
        const body = JSON.stringify({
          id: `sim-payment-${randomUUID()}`,
          type: "payment.succeeded",
          data: { order_id: order.id, amount: 25.5 },
        });
        const response = await postWebhookWithRetry(
          config.baseUrl,
          body,
          signatureFor(body, paymentSecret),
          stats,
        );
        recordResult(stats, `Payment for order ${order.id}`, response, [200]);
        if (response.status !== 200) return null;
        stats.paymentsSucceeded += 1;
        return order;
      },
    );
    const paid = paidResults.filter(
      (order): order is SimOrder => order !== null,
    );

    const acceptedResults = await mapConcurrent(
      paid,
      config.concurrency,
      async (order): Promise<SimOrder | null> => {
        const response = await acceptOrderWithRetry(
          config.baseUrl,
          order.id,
          order.restaurant.token,
          stats,
        );
        recordResult(stats, `Accept order ${order.id}`, response, [200]);
        return response.status === 200 ? order : null;
      },
    );
    const accepted = acceptedResults.filter(
      (order): order is SimOrder => order !== null,
    );
    let readyOrders: SimOrder[];

    if (config.mode === "dry-dispatch") {
      const seededOffers = await createDryDispatchOffers(
        database,
        accepted,
        actors.riders,
      );
      readyOrders = accepted;
      console.log(
        `Dry-dispatch seeded ${seededOffers.length} test offers in Neon; no QStash endpoints were called.`,
      );
    } else {
      const dispatchLimit = Math.min(config.maxDispatch, accepted.length);
      const candidates = accepted.slice(0, dispatchLimit);
      if (candidates.length > 0) {
        await refreshRiderLocations(config, stats, actors.riders, 1);
      }
      const readyResults = await mapConcurrent(
        candidates,
        config.concurrency,
        async (order): Promise<SimOrder | null> => {
          const response = await apiRequest(
            config.baseUrl,
            `/api/orders/${order.id}/status`,
            "POST",
            order.restaurant.token,
            JSON.stringify({ status: "READY" }),
          );
          recordResult(stats, `Ready order ${order.id}`, response, [200]);
          return response.status === 200 ? order : null;
        },
      );
      readyOrders = readyResults.filter(
        (order): order is SimOrder => order !== null,
      );
      console.log(
        `QStash dispatch cap: ${readyOrders.length} of ${accepted.length} accepted orders were advanced to READY (max-dispatch=${config.maxDispatch}).`,
      );
    }

    await pollAndAcceptOffers(
      config,
      stats,
      actors.riders,
      new Set(readyOrders.map((order) => order.id)),
    );

    const audit = await auditAcceptedOffers(
      database,
      readyOrders.map((order) => order.id),
      actors.riders.map((rider) => rider.id),
    );
    stats.doubleAssignments = audit.doubleAssignments;
    stats.ridersWithMultipleAcceptedOffers = audit.riderReuse;
    stats.readyOrdersWithoutOffers = audit.readyOrdersWithoutOffers;
    stats.livePendingDispatchOffers = audit.livePendingOffers;
    stats.stalePendingDispatchOffers = audit.stalePendingOffers;
    stats.expiredDispatchOffers = audit.expiredOffers;
    if (audit.doubleAssignments > 0) {
      stats.errors.push(
        `Double-assignment invariant failed for ${audit.doubleAssignments} order(s)`,
      );
    }
    if (audit.riderReuse > 0) {
      stats.errors.push(
        `${audit.riderReuse} rider(s) accepted multiple offers despite capacity 1`,
      );
    }
    stats.orderProcessingMs = performance.now() - orderStarted;
  } catch (error) {
    stats.errors.push(
      `Fatal: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    throw error;
  } finally {
    if (database) {
      try {
        await database.end();
      } catch (error) {
        stats.errors.push(
          `Close audit database pool: ${error instanceof Error ? error.message : "unknown error"}`,
        );
      }
    }
    printSummary(stats, performance.now() - totalStarted);
  }

  if (stats.errors.length > 0) process.exitCode = 1;
}

try {
  const config = readConfig(process.argv.slice(2));
  if (config.help) {
    printHelp();
  } else {
    await runSimulation(config);
  }
} catch (error) {
  console.error(
    "Simulation failed:",
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
}
