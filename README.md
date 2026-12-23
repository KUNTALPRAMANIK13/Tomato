# Tomato Live

## Day 1 API Verification (`curl`)

Set the deployment or local server URL once:

```bash
export BASE_URL="<BASE_URL>"
```

### Health

`GET /health` returns HTTP `200` when the app, PostgreSQL, and Redis are available.

```bash
curl --fail-with-body "$BASE_URL/health"
```

Expected response:

```json
{
  "status": "ok",
  "checks": {
    "app": "ok",
    "postgres": "ok",
    "redis": "ok"
  }
}
```

If PostgreSQL or Redis is unavailable, the endpoint returns HTTP `503` with the centralized error envelope.

### OpenAPI JSON

```bash
curl --fail-with-body "$BASE_URL/openapi.json"
```

### Swagger UI

```bash
curl --fail-with-body "$BASE_URL/docs"
```

The response is HTML and loads Swagger UI assets from the CDN.

### Authentication

The register and login request bodies accept only `email` and `password`. The email must be valid and at most 320 characters; the password must contain between 8 and 128 characters. Registration creates a `customer` account.

#### Register

```bash
curl --fail-with-body \
  -X POST "$BASE_URL/api/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"email":"<user@example.com>","password":"<your-password>"}'
```

Expected status: HTTP `201`

```json
{
  "id": "<UUID>",
  "role": "customer",
  "token": "<JWT_TOKEN>"
}
```

#### Login

```bash
curl --fail-with-body \
  -X POST "$BASE_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"<user@example.com>","password":"<your-password>"}'
```

Expected status: HTTP `200`

```json
{
  "id": "<UUID>",
  "role": "customer",
  "token": "<JWT_TOKEN>"
}
```

#### Current user

```bash
curl --fail-with-body \
  "$BASE_URL/api/auth/me" \
  -H "Authorization: Bearer <JWT_TOKEN>"
```

Expected status: HTTP `200`

```json
{
  "id": "<UUID>",
  "role": "customer"
}
```

### Eval actors

Set `ENABLE_EVAL_HOOKS=true` in the server environment to enable the eval actor route.

```bash
curl --fail-with-body \
  -X POST "$BASE_URL/api/eval/actors" \
  -H "Content-Type: application/json" \
  -d '{
    "riders": 2,
    "restaurants": 2,
    "customers": 2,
    "near": {
      "lat": 22.5,
      "lng": 88.3
    },
    "rider_capacity": 2
  }'
```

The request is strict: `riders`, `restaurants`, and `customers` are integers from `0` to `1000`; `rider_capacity` is an integer from `1` to `100`; `near.lat` is from `-90` to `90`; and `near.lng` is from `-180` to `180`.

Expected status: HTTP `201`

```json
{
  "riders": [
    {
      "id": "<RIDER_UUID>",
      "token": "<JWT_TOKEN>",
      "capacity": 2
    }
  ],
  "restaurants": [
    {
      "id": "<RESTAURANT_UUID>",
      "token": "<JWT_TOKEN>"
    }
  ],
  "customers": [
    {
      "id": "<CUSTOMER_UUID>",
      "token": "<JWT_TOKEN>"
    }
  ]
}
```

When `ENABLE_EVAL_HOOKS=false`, the same request returns HTTP `404` before request validation:

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Route not found",
    "details": null
  }
}
```

## Day 2 API Verification

These commands use Bash syntax (including Git Bash on Windows). Set the API tokens and IDs from provisioned test actors or the Day 1 eval actors endpoint. The webhook secret must match the server's `PAYMENT_WEBHOOK_SECRET`; do not commit its value.

```bash
export CUSTOMER_TOKEN="<CUSTOMER_JWT>"
export RESTAURANT_TOKEN="<RESTAURANT_JWT>"
export RESTAURANT_ID="<RESTAURANT_USER_UUID>"
export PAYMENT_WEBHOOK_SECRET="<SAME_VALUE_AS_SERVER_PAYMENT_WEBHOOK_SECRET>"
```

### Create and Replay an Order

Use the same key and payload to verify the cached response. Reusing the key with a different payload must return HTTP `409` with `IDEMPOTENCY_KEY_REUSED`.

```bash
ORDER_BODY=$(printf '{"restaurant_id":"%s","total":25.50}' "$RESTAURANT_ID")
IDEMPOTENCY_KEY="tomato-day2-$(date +%s)"

curl --include \
  -X POST "$BASE_URL/api/orders" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
  -H "Content-Type: application/json" \
  --data "$ORDER_BODY"

curl --include \
  -X POST "$BASE_URL/api/orders" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
  -H "Content-Type: application/json" \
  --data "$ORDER_BODY"

CONFLICT_BODY=$(printf '{"restaurant_id":"%s","total":26.00}' "$RESTAURANT_ID")
curl --include \
  -X POST "$BASE_URL/api/orders" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
  -H "Content-Type: application/json" \
  --data "$CONFLICT_BODY"
```

Copy the `id` from the first `201` response into `ORDER_ID` before continuing:

```bash
export ORDER_ID="<ORDER_UUID_FROM_CREATE_RESPONSE>"
```

On a still-`PLACED` order whose payment is pending, acceptance must fail with HTTP `409` and `PAYMENT_REQUIRED`:

```bash
curl --include \
  -X POST "$BASE_URL/api/orders/$ORDER_ID/status" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"status":"ACCEPTED"}'
```

## Day 3 API Verification

Set these in the server environment:

```text
QSTASH_TOKEN=<QSTASH_TOKEN>
QSTASH_CURRENT_SIGNING_KEY=<CURRENT_SIGNING_KEY>
QSTASH_NEXT_SIGNING_KEY=<NEXT_SIGNING_KEY>
APP_BASE_URL=<PUBLIC_APP_BASE_URL>
DISPATCH_RADIUS_KM=5
ALLOW_LOCAL_DISPATCH_FALLBACK=true # local development only
```

Set rider credentials and IDs:

```bash
export RIDER_TOKEN="<RIDER_JWT>"
export RIDER_ID="<RIDER_USER_UUID>"
export LAT="22.5"
export LNG="88.3"
```

Update location:

```bash
curl --include \
  -X POST "$BASE_URL/api/riders/$RIDER_ID/location" \
  -H "Authorization: Bearer $RIDER_TOKEN" \
  -H "Content-Type: application/json" \
  --data "{\"lat\":$LAT,\"lng\":$LNG}"
```

List active offers:

```bash
curl --include \
  "$BASE_URL/api/riders/$RIDER_ID/offers" \
  -H "Authorization: Bearer $RIDER_TOKEN"
```

Accept an offer, then repeat it to verify the conflict:

```bash
export OFFER_ID="<OFFER_UUID>"

curl --include \
  -X POST "$BASE_URL/api/riders/$RIDER_ID/offers/$OFFER_ID/accept" \
  -H "Authorization: Bearer $RIDER_TOKEN"

curl --include \
  -X POST "$BASE_URL/api/riders/$RIDER_ID/offers/$OFFER_ID/accept" \
  -H "Authorization: Bearer $RIDER_TOKEN"
```

The repeated acceptance should return HTTP `409` with `OFFER_NOT_PENDING`.

### Sign and Replay a Payment Webhook

Node.js 18 or newer is required for the built-in `fetch`. This one-liner uses a fresh event ID per run, signs the exact serialized body bytes, posts it twice to check duplicate handling, then posts an invalid signature (expected HTTP `401`, `INVALID_WEBHOOK_SIGNATURE`).

```bash
node -e 'const crypto=require("node:crypto");const body=JSON.stringify({id:`tomato-day2-payment-${Date.now()}`,type:"payment.succeeded",data:{order_id:process.env.ORDER_ID,amount:25.5}});const t=Math.floor(Date.now()/1000);const sig=`t=${t},v1=${crypto.createHmac("sha256",process.env.PAYMENT_WEBHOOK_SECRET).update(Buffer.concat([Buffer.from(`${t}.`),Buffer.from(body)])).digest("hex")}`;const url=`${process.env.BASE_URL}/api/payments/webhook`;(async()=>{for(const [label,signature] of [["valid",sig],["duplicate",sig],["invalid",`t=${t},v1=${"0".repeat(64)}`]]){const response=await fetch(url,{method:"POST",headers:{"content-type":"application/json","x-signature":signature},body});console.log(label,response.status,await response.text())}})().catch(console.error)'
```

The first webhook response marks the payment `SUCCEEDED`; the replay returns `{ "received": true, "duplicate": true }`. After that, the restaurant can perform the legal transitions. The final request is deliberately illegal and must return HTTP `409` with `INVALID_STATE_TRANSITION`.

```bash
curl --include \
  -X POST "$BASE_URL/api/orders/$ORDER_ID/status" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"status":"ACCEPTED"}'

curl --include \
  -X POST "$BASE_URL/api/orders/$ORDER_ID/status" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"status":"READY"}'

curl --include \
  -X POST "$BASE_URL/api/orders/$ORDER_ID/status" \
  -H "Authorization: Bearer $RESTAURANT_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"status":"ACCEPTED"}'
```

## Day 4 Live Tracking and Support

The tracking stream requires an order-owning customer, restaurant, assigned rider, or admin JWT. It polls every `TRACKING_POLL_INTERVAL_MS` (2000–3000 ms, default 2500), closes after about 25 seconds with a `reconnect` event, and emits terminal `order_update` and `done` events. Use `curl -N` to observe the stream:

```bash
curl -N "$BASE_URL/api/orders/$ORDER_ID/track" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

Ask order support as the owning customer or an admin:

```bash
curl --fail-with-body \
  -X POST "$BASE_URL/api/support/ask" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Content-Type: application/json" \
  --data "{\"order_id\":\"$ORDER_ID\",\"question\":\"Where is my order?\"}"
```

Set `GEMINI_API_KEY` to enable Gemini native function calling; `GEMINI_MODEL` defaults to `gemini-2.5-flash`. With no key, or if Gemini fails or is rate-limited, the endpoint responds using the same real DB/Redis tools in `tool_fallback` mode. Customer delivery coordinates are not stored yet, so the `PICKED_UP` ETA uses restaurant coordinates as a documented drop-off proxy.
