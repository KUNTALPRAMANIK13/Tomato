# Tomato Live

Tomato Live is a serverless food-delivery API built with Node.js, TypeScript, and Express. It provides customer/restaurant/rider authentication, idempotent order creation, signed payment webhooks, race-safe rider dispatch, live tracking, and grounded order support.

**Deployment:** `https://<your-app>.vercel.app`

**Backend simulator:** `https://<your-app>.vercel.app/demo`

**Health:** `https://<your-app>.vercel.app/health`

`GET /health` checks the API, Neon Postgres, and Upstash Redis. The site root redirects to `/demo`, an interactive backend simulator configured for 200 orders and 100 moving riders by default.

## Stack and local setup

- Node.js 20+ and npm
- TypeScript, Express 4, Zod, and raw parameterized `pg` SQL
- Neon pooled Postgres for durable state
- Upstash Redis REST for rider GEO locations and 60-second online/location TTLs
- Upstash QStash for asynchronous dispatch and 30-second offer expiry
- Gemini native function calling for optional support answers, with deterministic tool fallback
- Vercel Node serverless function at `api/index.ts`

```bash
git clone <repository-url>
cd Tomato
npm install
cp .env.example .env
# Fill the placeholders in .env with your own development credentials.
npm run db:migrate
npm run dev
```

In another terminal:

```bash
npm run build
curl --fail-with-body http://localhost:3000/health
curl --fail-with-body http://localhost:3000/demo
```

On PowerShell, use `Copy-Item .env.example .env` instead of `cp`. If the execution policy blocks `npm.ps1`, invoke npm as `npm.cmd`. The migration creates the schema in the configured database. Never run it against a database unless that is intentional. All required server settings are listed in [.env.example](./.env.example); only `GEMINI_API_KEY` is optional, and the remaining optional settings have defaults.

| Variable | Purpose | Required |
| --- | --- | --- |
| `DATABASE_URL` | Neon pooled PostgreSQL connection string; use `sslmode=verify-full` | Yes |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST endpoint | Yes |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST authentication | Yes |
| `QSTASH_TOKEN` | Publish dispatch and delayed-expiry messages | Yes |
| `QSTASH_CURRENT_SIGNING_KEY` | Verify QStash callbacks | Yes |
| `QSTASH_NEXT_SIGNING_KEY` | Verify callbacks during QStash key rotation | Yes |
| `APP_BASE_URL` | Public base URL used for QStash callbacks | Yes |
| `JWT_SECRET` | Sign API access tokens (at least 32 characters) | Yes |
| `PAYMENT_WEBHOOK_SECRET` | Verify payment webhook HMAC signatures | Yes |
| `GEMINI_API_KEY` | Enable Gemini support; blank selects tool fallback | No |
| `DISPATCH_RADIUS_KM` | Rider search radius; defaults to `5` | No |
| `ALLOW_LOCAL_DISPATCH_FALLBACK` | Disable QStash publication for local development; defaults to `false` | No |
| `GEMINI_MODEL` | Gemini model; defaults to `gemini-3.8-flash` | No |
| `TRACKING_POLL_INTERVAL_MS` | SSE polling interval, 2000–3000 ms; defaults to `2500` | No |
| `ENABLE_EVAL_HOOKS` | Enable test actor provisioning and simulator-only signing/audit endpoints; defaults to `false` | No |
| `PORT` | Local server port; defaults to `3000` | No |

Use placeholders only in `.env.example`; supply actual credentials through an ignored local `.env` or the deployment platform's secret settings.

## Test actors and quick API walkthrough

There are no seeded test accounts or default passwords. Register a customer at `POST /api/auth/register`, or enable eval hooks for disposable evaluation actors. Eval hooks must remain disabled on deployments that should not allow actor creation.

Register and log in with your own test email and password; registration creates a customer account and both endpoints return a JWT:

```bash
curl --fail-with-body -X POST "$BASE_URL/api/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"email":"<your-test-email>","password":"<your-test-password>"}'
curl --fail-with-body -X POST "$BASE_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"<your-test-email>","password":"<your-test-password>"}'
```

For the delivery walkthrough, provision rider, restaurant, and customer tokens with the eval hook:

```bash
export BASE_URL="http://localhost:3000"
curl --fail-with-body -X POST "$BASE_URL/api/eval/actors" \
  -H "Content-Type: application/json" \
  -d '{"riders":2,"restaurants":1,"customers":1,"near":{"lat":22.5,"lng":88.3},"rider_capacity":2}'
```

Set `ENABLE_EVAL_HOOKS=true` in the server environment and restart it before calling the eval route. Copy the returned customer, restaurant, and rider IDs and tokens into the shell variables below. Tokens are short-lived JWTs; there are no fixed login credentials.

The simulator at `/demo` requires `ENABLE_EVAL_HOOKS=true`. After explicit confirmation, it provisions up to 100 riders, one evaluation customer, and restaurants, then creates up to 300 orders, signs payment events server-side, advances paid orders, and dispatches at most 10 through QStash. It sends moving location pings and checks auth/validation, idempotency, forged/replayed webhooks, assignment uniqueness, SSE tracking, and optional AI support. Records persist in the configured database; no real payment is charged. JWTs stay in page memory, and the payment secret is never sent to the browser. Optional admin JWT input is cleared after its role check.

### Create an order and accept its payment

The order endpoint requires a customer JWT and an `Idempotency-Key`. Replaying the same key and payload returns the original order; using the key for another payload returns `409 IDEMPOTENCY_KEY_REUSED`.

```bash
export CUSTOMER_TOKEN="<customer-token-from-eval>"
export CUSTOMER_ID="<customer-id-from-eval>"
export RESTAURANT_TOKEN="<restaurant-token-from-eval>"
export RESTAURANT_ID="<restaurant-id-from-eval>"
export RIDER_TOKEN="<rider-token-from-eval>"
export RIDER_ID="<rider-id-from-eval>"
export PAYMENT_WEBHOOK_SECRET="<same-value-as-server-environment>"

curl --fail-with-body -X POST "$BASE_URL/api/orders" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Idempotency-Key: tomato-quickstart-$(date +%s)" \
  -H "Content-Type: application/json" \
  -d "{\"restaurant_id\":\"$RESTAURANT_ID\",\"total\":25.50}"
```

Copy the response `id` into `ORDER_ID`. Sign the exact JSON body bytes with the configured webhook secret. This sends the payment event once; replaying the same body and event ID returns `{"received":true,"duplicate":true}`.

```bash
export ORDER_ID="<order-id-from-create-response>"
node -e 'const crypto=require("node:crypto");const body=JSON.stringify({id:`tomato-payment-${Date.now()}`,type:"payment.succeeded",data:{order_id:process.env.ORDER_ID,amount:25.5}});const t=Math.floor(Date.now()/1000);const digest=crypto.createHmac("sha256",process.env.PAYMENT_WEBHOOK_SECRET).update(`${t}.${body}`).digest("hex");const headers={"content-type":"application/json","x-signature":`t=${t},v1=${digest}`};(async()=>{for(const label of ["first","replay"]){const response=await fetch(`${process.env.BASE_URL}/api/payments/webhook`,{method:"POST",headers,body});console.log(label,response.status,await response.text())}})().catch(console.error)'
```

The restaurant can advance the paid order. `READY` automatically queues QStash dispatch unless local fallback mode is enabled.

```bash
curl --fail-with-body -X POST "$BASE_URL/api/orders/$ORDER_ID/status" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" -H "Content-Type: application/json" \
  -d '{"status":"ACCEPTED"}'
curl --fail-with-body -X POST "$BASE_URL/api/orders/$ORDER_ID/status" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" -H "Content-Type: application/json" \
  -d '{"status":"READY"}'
```

### Rider location, offers, and acceptance

```bash
curl --fail-with-body -X POST "$BASE_URL/api/riders/$RIDER_ID/location" \
  -H "Authorization: Bearer $RIDER_TOKEN" -H "Content-Type: application/json" \
  -d '{"lat":22.5,"lng":88.3}'
curl --fail-with-body "$BASE_URL/api/riders/$RIDER_ID/offers" \
  -H "Authorization: Bearer $RIDER_TOKEN"
```

Copy an offer's `offer_id` and accept it:

```bash
export OFFER_ID="<offer-id-from-list>"
curl --fail-with-body -X POST "$BASE_URL/api/riders/$RIDER_ID/offers/$OFFER_ID/accept" \
  -H "Authorization: Bearer $RIDER_TOKEN"
```

### Tracking SSE and AI support

The tracking stream authorizes the customer, restaurant, assigned rider, or an admin. It polls for up to 25 seconds, then emits `reconnect`; terminal orders emit `order_update` and `done`.

```bash
curl -N "$BASE_URL/api/orders/$ORDER_ID/track" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
curl --fail-with-body -X POST "$BASE_URL/api/support/ask" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" -H "Content-Type: application/json" \
  -d "{\"order_id\":\"$ORDER_ID\",\"question\":\"Where is my order?\"}"
```

Support uses real order/timeline/rider tools and a deterministic delay classifier. When configured, Gemini may call the declared support tools; without a key or when Gemini is unavailable, the response uses `tool_fallback`. Customer drop-off coordinates are not stored, so the picked-up ETA uses the restaurant as a documented proxy.

API errors use the common envelope `{"error":{"code":"...","message":"...","details":null}}`. Validation errors may include structured `details`.

## Feature status

“Implemented” means the route/code is present; deployment still requires the corresponding environment settings and services.

| ID | Status | Contract endpoints | Notes |
| --- | --- | --- | --- |
| M1 | Implemented | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `GET /health`, `GET /demo` | JWT roles, validation/error checks, dependency health, and live simulator UI |
| M2 | Implemented | `POST /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/status` | Idempotency, legal status transitions, payment gate |
| M3 | Implemented | `POST /api/riders/:id/location` | Redis GEO positions, rider-online TTL, and offline detection |
| M4 | Implemented | `POST /api/riders/:id/location`, `GET /api/riders/:id/offers`, `POST /api/riders/:id/offers/:offerId/accept`, `POST /api/internal/dispatch`, `POST /api/internal/offers/:offerId/expire` | Geo dispatch, capacity-safe acceptance, QStash callbacks |
| M5 | Implemented | `GET /api/orders/:id/track` | Polling-backed server-sent events and Haversine ETA |
| M6 | Implemented; gated | `POST /api/payments/webhook`, `POST /api/eval/actors`, `POST /api/eval/payment-signature`, `POST /api/eval/payment-signatures`, `POST /api/eval/audit` | Raw-body HMAC/replay protection; eval-only batch signing and owner-scoped assignment audit |
| M7 | Implemented; Gemini optional | `POST /api/support/ask` | Tool calling with deterministic tool-backed fallback |
| G1 | Added; opt-in integration run | `npm run test:race` | Concurrent assignment, capacity, order-idempotency, webhook replay, and eval signing/audit checks; skipped unless explicitly enabled |
| G2 | Added | `GET /demo`, `npm run simulate` | Browser defaults to 200 orders/100 riders; configurable CLI simulator, moving pings, bounded concurrency, QStash cap |

## Race tests and simulator

The race tests write temporary fixtures to `DATABASE_URL` and delete them afterward. They are skipped by default so builds and CI do not mutate a database. Apply migrations first and opt in only with a disposable/test database:

```bash
npm run test:race
RUN_INTEGRATION_TESTS=true npm run test:race
```

The first command reports the integration case as skipped; the second runs it. On PowerShell, set the opt-in with `$env:RUN_INTEGRATION_TESTS="true"; npm.cmd run test:race`. The test is skipped when `NODE_ENV=production`.

The simulator writes actors, orders, and offers; set `DATABASE_URL` to the same test database used by the API, enable the eval endpoint, and provide `PAYMENT_WEBHOOK_SECRET`. Start the configured API first. Defaults are 300 orders, 100 riders, concurrency 25 (maximum 40), and at most 10 orders advanced through the READY route. It retries order creation with the same idempotency key and webhook delivery with the same signed event; after a transient acceptance failure it checks the order state before retrying. Each READY order can publish a dispatch message and a delayed-expiry message; set `--max-dispatch` conservatively. `dry-dispatch` avoids QStash by changing accepted orders to READY and seeding test offers directly in Neon, then exercises the regular rider offer-list and accept endpoints. Use only a disposable/test database for either mode.

```bash
npm run simulate -- --help
npm run simulate -- --orders 5 --riders 5 --mode dry-dispatch
npm run simulate -- --orders 300 --riders 100 --concurrency 25 --mode full --max-dispatch 10
```

The summary reports total elapsed time separately from order processing time, average request latency, API conflicts/errors, and a direct Neon audit of accepted-offer double assignments and rider capacity reuse. It fails if the audit finds either invariant violation; it does not guarantee a particular runtime on every deployment.

## AI usage log

M7 optionally calls Gemini `gemini-3.8-flash` with native function calling for `get_order_status`, `get_order_timeline`, and `get_rider_eta`. The API authorizes the order before the model call, validates tool arguments against that order, and falls back to deterministic `tool_fallback` output based on the same verified tool results. AI assistance was used to help implement and document this Day 5 work; generated changes are type-checked and the race suite is explicitly opt-in because it writes to a database.
