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
