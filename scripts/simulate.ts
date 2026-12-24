import "dotenv/config";
import { createHmac, randomUUID } from "node:crypto";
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
  latencies: number[];
  errors: string[];
}

const actorsSchema = z.object({
  riders: z.array(z.object({ id: z.string().uuid(), token: z.string() })),
  restaurants: z.array(z.object({ id: z.string().uuid(), token: z.string() })),
  customers: z.array(z.object({ id: z.string().uuid(), token: z.string() })),
});
const createdOrderSchema = z.object({ id: z.string().uuid() });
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
    200,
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
    10,
    50,
  );
  if (concurrency < 1) {
    throw new Error("--concurrency must be an integer from 1 to 50");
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
      "Options: --orders 200 --riders 100 --base-url URL --concurrency 10",
      "         --mode full|dry-dispatch --max-dispatch 10",
      "Defaults can also be set with SIMULATE_ORDERS, SIMULATE_RIDERS,",
      "SIMULATE_CONCURRENCY, SIMULATE_MODE, SIMULATE_MAX_DISPATCH, and BASE_URL.",
      "dry-dispatch stops after ACCEPTED because READY queues QStash dispatch.",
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

function recordResult(
  stats: SimulationStats,
  label: string,
  result: ApiResult,
  acceptedStatuses: number[],
): void {
  stats.latencies.push(result.latencyMs);
  if (result.status === 409) {
    stats.conflicts += 1;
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

function printSummary(stats: SimulationStats): void {
  const average =
    stats.latencies.length === 0
      ? 0
      : stats.latencies.reduce((sum, latency) => sum + latency, 0) /
        stats.latencies.length;
  console.table([
    { metric: "Orders placed", value: stats.ordersPlaced },
    { metric: "Payments succeeded", value: stats.paymentsSucceeded },
    { metric: "Offers accepted", value: stats.offersAccepted },
    { metric: "409 conflicts safely caught", value: stats.conflicts },
    { metric: "Average request latency (ms)", value: average.toFixed(1) },
    { metric: "Errors", value: stats.errors.length },
  ]);
  if (stats.errors.length > 0) {
    console.error("Simulation errors:");
    for (const error of stats.errors) console.error(`- ${error}`);
  }
}

async function runSimulation(config: SimulationConfig): Promise<void> {
  const stats: SimulationStats = {
    ordersPlaced: 0,
    paymentsSucceeded: 0,
    offersAccepted: 0,
    conflicts: 0,
    latencies: [],
    errors: [],
  };
  const started = performance.now();
  const paymentSecret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!paymentSecret) {
    throw new Error("PAYMENT_WEBHOOK_SECRET is required to sign payment events");
  }

  try {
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
        rider_capacity: 2,
      }),
    );
    recordResult(stats, "Create eval actors", actorResult, [201]);
    if (actorResult.status !== 201) {
      throw new Error("Could not provision actors; check ENABLE_EVAL_HOOKS and API logs");
    }
    const parsedActors = actorsSchema.safeParse(actorResult.body);
    if (!parsedActors.success) {
      stats.errors.push("Eval actors: response did not match the actor contract");
      throw new Error("Eval actor response did not match the API contract");
    }
    const actors = parsedActors.data;

    await mapConcurrent(actors.riders, config.concurrency, async (rider, index) => {
      for (let ping = 0; ping < 3; ping += 1) {
        const lat = 22.5 + (index % 10) * 0.00015 + ping * 0.00005;
        const lng = 88.3 + (Math.floor(index / 10) % 10) * 0.00015 + ping * 0.00005;
        const result = await apiRequest(
          config.baseUrl,
          `/api/riders/${rider.id}/location`,
          "POST",
          rider.token,
          JSON.stringify({ lat, lng }),
        );
        recordResult(stats, `Location ping rider ${rider.id}`, result, [200]);
      }
    });

    const orderResults = await mapConcurrent(
      Array.from({ length: config.orders }, (_, index) => index),
      config.concurrency,
      async (index) => {
        const customer = actors.customers[index % actors.customers.length];
        const restaurant = actors.restaurants[index % actors.restaurants.length];
        const key = `tomato-sim-${randomUUID()}`;
        const result = await apiRequest(
          config.baseUrl,
          "/api/orders",
          "POST",
          customer.token,
          JSON.stringify({ restaurant_id: restaurant.id, total: 25.5 }),
          { "Idempotency-Key": key },
        );
        recordResult(stats, `Create order ${index + 1}`, result, [201]);
        if (result.status !== 201) return null;
        const parsed = createdOrderSchema.safeParse(result.body);
        if (!parsed.success) {
          stats.errors.push(`Create order ${index + 1}: invalid success response`);
          return null;
        }
        stats.ordersPlaced += 1;
        return {
          id: parsed.data.id,
          customer,
          restaurant,
        };
      },
    );
    const placedOrders = orderResults.filter(
      (order): order is NonNullable<typeof order> => order !== null,
    );

    const paidOrders = await mapConcurrent(
      placedOrders,
      config.concurrency,
      async (order) => {
        const body = JSON.stringify({
          id: `sim-payment-${randomUUID()}`,
          type: "payment.succeeded",
          data: { order_id: order.id, amount: 25.5 },
        });
        const result = await apiRequest(
          config.baseUrl,
          "/api/payments/webhook",
          "POST",
          undefined,
          body,
          { "X-Signature": signatureFor(body, paymentSecret) },
        );
        recordResult(stats, `Payment for order ${order.id}`, result, [200]);
        if (result.status !== 200) return null;
        stats.paymentsSucceeded += 1;
        return order;
      },
    );
    const paid = paidOrders.filter(
      (order): order is NonNullable<typeof order> => order !== null,
    );

    const acceptedOrders = await mapConcurrent(
      paid,
      config.concurrency,
      async (order) => {
        const result = await apiRequest(
          config.baseUrl,
          `/api/orders/${order.id}/status`,
          "POST",
          order.restaurant.token,
          JSON.stringify({ status: "ACCEPTED" }),
        );
        recordResult(stats, `Accept order ${order.id}`, result, [200]);
        return result.status === 200 ? order : null;
      },
    );
    const accepted = acceptedOrders.filter(
      (order): order is NonNullable<typeof order> => order !== null,
    );

    const dispatchLimit =
      config.mode === "full"
        ? Math.min(config.maxDispatch, accepted.length)
        : 0;
    const dispatchOrders = accepted.slice(0, dispatchLimit);
    await mapConcurrent(dispatchOrders, config.concurrency, async (order) => {
      const result = await apiRequest(
        config.baseUrl,
        `/api/orders/${order.id}/status`,
        "POST",
        order.restaurant.token,
        JSON.stringify({ status: "READY" }),
      );
      recordResult(stats, `Ready order ${order.id}`, result, [200]);
    });

    if (dispatchOrders.length > 0) {
      const acceptedOfferIds = new Set<string>();
      let emptyPolls = 0;
      for (let round = 0; round < 8 && emptyPolls < 3; round += 1) {
        await delay(round === 0 ? 1200 : 1000);
        let foundNewOffer = false;
        await mapConcurrent(actors.riders, config.concurrency, async (rider) => {
          const listed = await apiRequest(
            config.baseUrl,
            `/api/riders/${rider.id}/offers`,
            "GET",
            rider.token,
          );
          recordResult(stats, `Poll offers for rider ${rider.id}`, listed, [200]);
          if (listed.status !== 200) return;
          const parsed = offersSchema.safeParse(listed.body);
          if (!parsed.success) {
            stats.errors.push(`Poll offers for rider ${rider.id}: invalid response`);
            return;
          }
          for (const offer of parsed.data.offers) {
            if (acceptedOfferIds.has(offer.offer_id)) continue;
            foundNewOffer = true;
            acceptedOfferIds.add(offer.offer_id);
            const result = await apiRequest(
              config.baseUrl,
              `/api/riders/${rider.id}/offers/${offer.offer_id}/accept`,
              "POST",
              rider.token,
            );
            recordResult(stats, `Accept offer ${offer.offer_id}`, result, [200]);
            if (result.status === 200) stats.offersAccepted += 1;
          }
        });
        emptyPolls = foundNewOffer ? 0 : emptyPolls + 1;
      }
    }

    if (config.mode === "dry-dispatch") {
      console.log("Dry-dispatch mode stopped at ACCEPTED; no READY transitions or QStash messages were triggered.");
    } else {
      console.log(
        `Dispatch cap: ${dispatchOrders.length} of ${accepted.length} accepted orders were advanced to READY (max-dispatch=${config.maxDispatch}).`,
      );
    }
  } finally {
    console.log(`Elapsed: ${((performance.now() - started) / 1000).toFixed(1)}s`);
    printSummary(stats);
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
