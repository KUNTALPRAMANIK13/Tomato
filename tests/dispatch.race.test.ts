import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { z } from "zod";

const enabled = process.env.RUN_INTEGRATION_TESTS === "true";
const skipReason =
  process.env.NODE_ENV === "production"
    ? "race tests are disabled in production"
    : enabled
      ? false
      : "Set RUN_INTEGRATION_TESTS=true to run tests that write temporary rows to DATABASE_URL";

const createdOrderSchema = z.object({
  id: z.string().uuid(),
  rider_id: z.string().uuid().nullable(),
});
const errorSchema = z.object({
  error: z.object({ code: z.string() }),
});
const signedPaymentBatchSchema = z.object({
  events: z.array(
    z.object({
      event_id: z.string(),
      order_id: z.string().uuid(),
      body: z.string(),
      signature: z.string(),
    }),
  ),
});
const evalAuditSchema = z.object({
  orders_audited: z.number().int(),
  double_assignments: z.number().int(),
  riders_with_multiple_accepted_offers: z.number().int(),
});

test(
  "dispatch, capacity, order-idempotency, and webhook races",
  { skip: skipReason },
  async () => {
    process.env.ALLOW_LOCAL_DISPATCH_FALLBACK = "true";
    process.env.ENABLE_EVAL_HOOKS = "true";

    const [{ app }, { pool }, { signToken }] = await Promise.all([
      import("../src/app.js"),
      import("../src/db/pool.js"),
      import("../src/modules/auth/jwt.js"),
    ]);
    const [{ redis }, { qstashClient }] = await Promise.all([
      import("../src/db/redis.js"),
      import("../src/config/qstash.js"),
    ]);

    const users: string[] = [];
    const orders: string[] = [];
    const events: string[] = [];
    const mockedMethods: Array<{
      target: object;
      property: string;
      descriptor: PropertyDescriptor | undefined;
    }> = [];
    let server: Server | undefined;
    const overrideMethod = (
      target: object,
      property: string,
      value: unknown,
    ): void => {
      mockedMethods.push({
        target,
        property,
        descriptor: Object.getOwnPropertyDescriptor(target, property),
      });
      Object.defineProperty(target, property, {
        configurable: true,
        writable: true,
        value,
      });
    };

    const createUser = async (
      role: "customer" | "restaurant" | "rider",
    ): Promise<string> => {
      const result = await pool.query<{ id: string }>(
        "INSERT INTO users (role) VALUES ($1) RETURNING id",
        [role],
      );
      const id = result.rows[0].id;
      users.push(id);
      return id;
    };
    const createRider = async (capacity: number): Promise<string> => {
      const id = await createUser("rider");
      await pool.query(
        "INSERT INTO riders (user_id, capacity) VALUES ($1, $2)",
        [id, capacity],
      );
      return id;
    };
    const createRestaurant = async (): Promise<string> => {
      const id = await createUser("restaurant");
      await pool.query(
        "INSERT INTO restaurants (user_id, name, lat, lng) VALUES ($1, $2, $3, $4)",
        [id, `Race test ${id}`, 22.5, 88.3],
      );
      return id;
    };
    const createReadyOrder = async (
      customerId: string,
      restaurantId: string,
    ): Promise<string> => {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO orders (customer_id, restaurant_id, status, total, payment_status)
         VALUES ($1, $2, 'READY', 25.50, 'SUCCEEDED')
         RETURNING id`,
        [customerId, restaurantId],
      );
      const id = result.rows[0].id;
      orders.push(id);
      return id;
    };
    const createOffer = async (orderId: string, riderId: string): Promise<string> => {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO dispatch_offers (order_id, rider_id, status, expires_at)
         VALUES ($1, $2, 'PENDING', now() + interval '5 minutes')
         RETURNING id`,
        [orderId, riderId],
      );
      return result.rows[0].id;
    };
    const tokenFor = (id: string, role: "customer" | "rider") =>
      signToken({ id, role });

    try {
      const activeServer = createServer(app);
      server = activeServer;
      await new Promise<void>((resolve, reject) => {
        activeServer.once("error", reject);
        activeServer.listen(0, "127.0.0.1", resolve);
      });
      const address = activeServer.address();
      assert.ok(address && typeof address !== "string");
      const socketAddress: AddressInfo = address;
      const baseUrl = `http://127.0.0.1:${socketAddress.port}`;

      const customerId = await createUser("customer");
      const restaurantId = await createRestaurant();
      const firstRider = await createRider(2);
      const secondRider = await createRider(2);
      const contestedOrder = await createReadyOrder(customerId, restaurantId);
      const firstOffer = await createOffer(contestedOrder, firstRider);
      const secondOffer = await createOffer(contestedOrder, secondRider);

      const accept = (riderId: string, offerId: string) =>
        fetch(`${baseUrl}/api/riders/${riderId}/offers/${offerId}/accept`, {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenFor(riderId, "rider")}` },
        });
      const competing = await Promise.all([
        accept(firstRider, firstOffer),
        accept(secondRider, secondOffer),
      ]);
      assert.deepEqual(
        competing.map((response) => response.status).sort(),
        [200, 409],
        "exactly one rider must win a contested order",
      );
      const assigned = await pool.query<{ rider_id: string | null }>(
        "SELECT rider_id FROM orders WHERE id = $1",
        [contestedOrder],
      );
      const winningRider = assigned.rows[0].rider_id;
      assert.ok(winningRider === firstRider || winningRider === secondRider);
      const winningRequest = competing.findIndex(
        (response) => response.status === 200,
      );
      assert.equal(
        winningRider,
        winningRequest === 0 ? firstRider : secondRider,
      );
      const assignmentCount = await pool.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM orders WHERE id = $1 AND rider_id IS NOT NULL",
        [contestedOrder],
      );
      assert.equal(assignmentCount.rows[0].count, "1");

      const capacityRider = await createRider(1);
      const capacityOrders = await Promise.all([
        createReadyOrder(customerId, restaurantId),
        createReadyOrder(customerId, restaurantId),
      ]);
      const capacityOffers = await Promise.all(
        capacityOrders.map((orderId) => createOffer(orderId, capacityRider)),
      );
      const capacityResponses = await Promise.all(
        capacityOffers.map((offerId) => accept(capacityRider, offerId)),
      );
      assert.equal(
        capacityResponses.filter((response) => response.status === 200).length,
        1,
      );
      assert.equal(
        capacityResponses.filter((response) => response.status === 409).length,
        1,
      );
      const losingCapacityResponse = capacityResponses.find(
        (response) => response.status === 409,
      );
      assert.ok(losingCapacityResponse);
      assert.equal(
        errorSchema.parse(await losingCapacityResponse.json()).error.code,
        "RIDER_AT_CAPACITY",
      );
      const capacityState = await pool.query<{
        active_orders_count: number;
        capacity: number;
      }>(
        "SELECT active_orders_count, capacity FROM riders WHERE user_id = $1",
        [capacityRider],
      );
      assert.ok(
        capacityState.rows[0].active_orders_count <= capacityState.rows[0].capacity,
      );

      const dispatchRiders = await Promise.all([
        createRider(1),
        createRider(1),
        createRider(1),
      ]);
      const dispatchOrders = await Promise.all([
        createReadyOrder(customerId, restaurantId),
        createReadyOrder(customerId, restaurantId),
        createReadyOrder(customerId, restaurantId),
      ]);
      overrideMethod(redis, "geosearch", async () =>
        dispatchRiders.map((member) => ({ member, distance: 0 })),
      );
      overrideMethod(redis, "exists", async () => 1);
      overrideMethod(qstashClient, "publishJSON", async () => ({
        messageId: "race-test",
      }));
      const dispatchResponses = await Promise.all(
        dispatchOrders.map((orderId) =>
          fetch(`${baseUrl}/api/internal/dispatch`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ order_id: orderId }),
          }),
        ),
      );
      assert.deepEqual(
        dispatchResponses.map((response) => response.status),
        [200, 200, 200],
      );
      const assignedPendingOffers = await pool.query<{
        order_id: string;
        rider_id: string;
      }>(
        `SELECT order_id, rider_id FROM dispatch_offers
         WHERE order_id = ANY($1::uuid[]) AND status = 'PENDING'`,
        [dispatchOrders],
      );
      assert.equal(assignedPendingOffers.rows.length, dispatchOrders.length);
      assert.equal(
        new Set(assignedPendingOffers.rows.map((offer) => offer.rider_id)).size,
        dispatchOrders.length,
        "concurrent dispatches must reserve distinct capacity-one riders",
      );

      const customerToken = tokenFor(customerId, "customer");
      const idempotencyKey = `race-${randomUUID()}`;
      const orderBody = JSON.stringify({ restaurant_id: restaurantId, total: 25.5 });
      const createOrderRequest = () =>
        fetch(`${baseUrl}/api/orders`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${customerToken}`,
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          body: orderBody,
        });
      const created = await Promise.all([
        createOrderRequest(),
        createOrderRequest(),
      ]);
      assert.deepEqual(created.map((response) => response.status), [201, 201]);
      const createdBodies = await Promise.all(
        created.map(async (response) =>
          createdOrderSchema.parse(await response.json()),
        ),
      );
      assert.equal(createdBodies[0].id, createdBodies[1].id);
      orders.push(createdBodies[0].id);
      const idempotencyCount = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count
         FROM orders o
         JOIN idempotency_keys k ON k.response_body->>'id' = o.id::text
         WHERE k.user_id = $1 AND k.key = $2`,
        [customerId, idempotencyKey],
      );
      assert.equal(idempotencyCount.rows[0].count, "1");

      const eventId = `race-${randomUUID()}`;
      events.push(eventId);
      const paymentEvent = {
        id: eventId,
        type: "payment.succeeded",
        data: { order_id: createdBodies[0].id, amount: 25.5 },
      };
      const evalCustomerToken = signToken({
        id: customerId,
        role: "customer",
        evalActor: true,
      });
      const signedBatchResponse = await fetch(
        `${baseUrl}/api/eval/payment-signatures`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${evalCustomerToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ events: [paymentEvent] }),
        },
      );
      assert.equal(signedBatchResponse.status, 200);
      const signedBatch = signedPaymentBatchSchema.parse(
        await signedBatchResponse.json(),
      );
      assert.equal(signedBatch.events[0].event_id, eventId);
      assert.equal(signedBatch.events[0].order_id, createdBodies[0].id);
      const webhookBody = signedBatch.events[0].body;
      const signature = signedBatch.events[0].signature;
      const postWebhook = () =>
        fetch(`${baseUrl}/api/payments/webhook`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Signature": signature },
          body: webhookBody,
        });
      const webhookResponses = await Promise.all([
        postWebhook(),
        postWebhook(),
      ]);
      assert.deepEqual(
        webhookResponses.map((response) => response.status),
        [200, 200],
      );
      const replay = await postWebhook();
      assert.equal(replay.status, 200);
      assert.deepEqual(await replay.json(), { received: true, duplicate: true });
      const processed = await pool.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM processed_webhook_events WHERE event_id = $1",
        [eventId],
      );
      assert.equal(processed.rows[0].count, "1");
      const paid = await pool.query<{ payment_status: string }>(
        "SELECT payment_status FROM orders WHERE id = $1",
        [createdBodies[0].id],
      );
      assert.equal(paid.rows[0].payment_status, "SUCCEEDED");

      const unauthorizedAudit = await fetch(`${baseUrl}/api/eval/audit`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${customerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ order_ids: [createdBodies[0].id] }),
      });
      assert.equal(unauthorizedAudit.status, 403);
      const auditResponse = await fetch(`${baseUrl}/api/eval/audit`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${evalCustomerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ order_ids: [createdBodies[0].id] }),
      });
      assert.equal(auditResponse.status, 200);
      assert.deepEqual(
        evalAuditSchema.parse(await auditResponse.json()),
        {
          orders_audited: 1,
          double_assignments: 0,
          riders_with_multiple_accepted_offers: 0,
        },
      );
    } finally {
      for (const { target, property, descriptor } of mockedMethods.reverse()) {
        if (descriptor) {
          Object.defineProperty(target, property, descriptor);
        } else {
          Reflect.deleteProperty(target, property);
        }
      }
      const activeServer = server;
      if (activeServer?.listening) {
        await new Promise<void>((resolve, reject) => {
          activeServer.close((error) => (error ? reject(error) : resolve()));
        });
      }
      if (orders.length > 0) {
        await pool.query("DELETE FROM orders WHERE id = ANY($1::uuid[])", [orders]);
      }
      if (events.length > 0) {
        await pool.query(
          "DELETE FROM processed_webhook_events WHERE event_id = ANY($1::text[])",
          [events],
        );
      }
      if (users.length > 0) {
        await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [users]);
      }
      await pool.end();
    }
  },
);
