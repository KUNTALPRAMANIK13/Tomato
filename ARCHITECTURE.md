# Tomato Live architecture

## System diagram

```mermaid
flowchart LR
  Client["Client / Eval Harness"]
  Vercel["Express API<br/>Vercel Serverless<br/>api/index.ts"]
  Neon[("Neon pooled Postgres<br/>users, orders, riders, offers")]
  Redis[("Upstash Redis REST<br/>GEO + 60s TTL")]
  QStash["Upstash QStash<br/>async dispatch + delayed expiry"]
  Gemini["Gemini API<br/>gemini-3.8-flash"]

  Client -->|"HTTPS /demo, /api/*, /health"| Vercel
  Vercel <-->|"parameterized pg SQL"| Neon
  Vercel <-->|"REST: GEO, location, alive"| Redis
  Vercel -->|"publish dispatch"| QStash
  QStash -->|"signed callback: /api/internal/dispatch"| Vercel
  Vercel -->|"publish 30s delayed expiry"| QStash
  QStash -->|"signed callback: /api/internal/offers/:offerId/expire"| Vercel
  Vercel <-->|"support function calling"| Gemini
```

Vercel routes `/demo`, `/health`, and API paths to the same Express handler. `/demo` serves an inline backend simulator without requiring static asset paths. The eval-only batch payment signer requires an evaluation-customer JWT, checks ownership and exact amounts for unpaid orders, and never returns `PAYMENT_WEBHOOK_SECRET`. The assignment audit only reports aggregates for orders owned by that eval customer. The app preserves raw request bytes for payment webhooks and QStash callbacks before JSON parsing.

## Data model

All tables and initial constraints are created by `src/db/migrations/001_init.sql`.

| Table | Primary data and relationships |
| --- | --- |
| `users` | UUID primary key, role enum, unique optional email, optional password hash |
| `riders` | One row per rider user (`user_id` primary key/FK); capacity, active count, online state, and last known coordinates |
| `restaurants` | One row per restaurant user (`user_id` primary key/FK); name and coordinates |
| `orders` | Customer and restaurant FKs, optional assigned rider FK, order/payment enums, amount, timestamps |
| `order_status_history` | Append-style status transitions with an order FK and optional user actor |
| `idempotency_keys` | User-scoped request key, canonical request hash, and cached response |
| `dispatch_offers` | Candidate rider and order FKs, offer status, expiry, creation time |
| `processed_webhook_events` | Payment event ID, event type, payload, and processing timestamp |

Important integrity rules:

- PostgreSQL enums constrain user roles, order states, payment states, and offer states.
- `riders.capacity > 0`; `active_orders_count` is constrained to `0..capacity`. Rider latitude/longitude and restaurant latitude/longitude are range checked.
- Order totals are nonnegative `NUMERIC(12,2)` values. Required order/user/restaurant/rider references are foreign keys.
- `users.email` is unique. `idempotency_keys` has `UNIQUE (user_id, key)`, so the same key can be used by separate customers. `processed_webhook_events.event_id` is the primary key, making webhook deduplication global per event ID.
- Indexes support order status/rider lookups and rider/order plus status searches for dispatch offers. The schema does not declare a unique `(order_id, rider_id)` constraint for offers; dispatch serializes work on the order and checks existing offers before inserting.

## Core flows and invariants

### Orders, state, and payment

Normal order progression is `PLACED -> ACCEPTED -> READY -> PICKED_UP -> DELIVERED`. A customer or owning restaurant may cancel an order while it is `PLACED` or `ACCEPTED`; admins may cancel those states too. No transition out of a terminal state is permitted. Restaurant ownership is required for `ACCEPTED` and `READY`; the assigned rider is required for `PICKED_UP` and `DELIVERED`.

The restaurant cannot accept an order until its payment status is `SUCCEEDED`. Order creation reserves `(user_id, key)` and stores a SHA-256 hash of normalized restaurant ID and cents in one transaction. Replays with the same hash return the stored status/body; reuse with a different payload yields `409 IDEMPOTENCY_KEY_REUSED`.

### Dispatch locking and rider capacity

Offer acceptance reads the offer's order/rider reference without taking a lock, then acquires locks in the order **riders → orders → dispatch_offers**. It revalidates the offer after acquiring locks, then checks that the order is READY/unassigned and that the rider has capacity. It accepts one offer, expires competing pending offers, assigns `orders.rider_id`, and increments `active_orders_count` in the same transaction. The schema's rider count check is a final guard against exceeding capacity.

The rider-first lock serializes two accepts against one rider's capacity. The order lock serializes competing riders for the same order, so only one transaction can assign it. Locking rows consistently in this order avoids cycles among concurrent accepts. Internal dispatch locks a candidate rider before the order, and counts both accepted active orders and unexpired pending offers against rider capacity. This reserves each rider's remaining slots while QStash callbacks for different orders race. QStash expiry locks its offer, changes it only after expiry, then schedules redispatch outside the transaction.

### Payment webhooks

The middleware captures the original raw bytes. `POST /api/payments/webhook` validates `X-Signature` in the form `t=<unix-seconds>,v1=<hex>` using HMAC-SHA256 over `timestamp + "." + rawBody`, rejects timestamps more than five minutes away, and compares digests with `timingSafeEqual`.

Within one database transaction, the handler inserts the event ID with `ON CONFLICT DO NOTHING`, locks the target order, checks the exact amount, and marks payment succeeded. The unique event ID makes concurrent replays return `{"received":true,"duplicate":true}` without processing the payment twice; failures roll the event reservation back with the transaction.

### QStash dispatch and expiry

Moving a paid order to READY awaits QStash message publication before returning the order response; dispatch itself remains asynchronous. The signed callback selects nearby online riders from Redis GEO, confirms a live key and database capacity, and creates a 30-second pending offer. A delayed QStash message expires an unaccepted offer and queues another dispatch attempt. QStash keeps the work durable across short-lived Vercel executions; local dispatch fallback intentionally suppresses publication.

### Tracking SSE and ETA

`GET /api/orders/:id/track` authorizes an order participant, sends server-sent events, and polls Postgres/Redis at the configured 2–3 second interval. Each serverless stream ends after about 25 seconds with a `reconnect` event; terminal orders emit `order_update` and `done`. This avoids depending on a process-local connection surviving across serverless invocations.

Rider pings store the coordinate in Redis GEO and as a JSON location with an alive key, both expiring after 60 seconds; Postgres keeps last known coordinates as a fallback. ETA uses Haversine distance and the current fixed average speed of 20 km/h. Customer drop-off coordinates are not currently stored; after pickup, the restaurant coordinate is used as the explicitly documented proxy.

### Support tools and delay classification

The API authorizes the customer/order before calling support. Its tool set is `get_order_status`, `get_order_timeline`, and `get_rider_eta`, backed by Postgres and Redis. Gemini receives the verified question and may request declared functions; tool calls must use the authorized order ID and supported function names. The bounded function-calling loop returns a text answer or falls back to the same preloaded, verified tool results.

The deterministic classifier identifies payment pending, restaurant acceptance/preparation delay, no rider, rider offline, pickup delay, delivery delay, cancellation, or no delay from database/Redis timestamps and status. This makes `tool_fallback` useful even when Gemini is not configured or available.

## Key trade-offs

- **Polling-backed SSE instead of Redis TCP Pub/Sub:** Vercel executions are short-lived and Upstash is accessed over REST. Periodic reads keep tracking compatible with serverless execution without a persistent TCP subscription.
- **QStash instead of in-process loops:** `while (true)` timers are not reliable in short-lived serverless functions. QStash provides durable callbacks and delayed 30-second offer expiry.
- **Quota guardrails:** Eval actors and the simulator are explicit opt-ins. The browser simulator defaults to 200 orders and 100 riders, bounds request concurrency, and caps `READY` transitions at 10. The CLI batches at concurrency 25 by default (maximum 40) and also limits READY transitions to 10; each READY order may publish a dispatch and a delayed-expiry message. CLI `dry-dispatch` advances orders and seeds offers directly in Neon, bypassing QStash while exercising the normal rider acceptance endpoint. Use only a disposable/test database.
- **Haversine ETA instead of an external maps API:** It avoids another credential, dependency, and usage quota. It is an approximate straight-line estimate, not route-aware navigation.
- **Raw `pg` SQL instead of Prisma:** The schema is small and explicit transaction boundaries, row-lock order, unique idempotency constraints, and Postgres-native concurrency behavior are central to correctness. Parameterized `pg` queries keep these operations visible without an ORM layer.
- **Bounded pooled connections:** Neon uses a pooled connection URL and the API's `pg.Pool` is capped at ten connections per server instance with a bounded acquisition timeout, balancing concurrent simulator traffic against serverless connection growth.
