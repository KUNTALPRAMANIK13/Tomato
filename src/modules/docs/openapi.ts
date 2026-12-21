export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Tomato Live API",
    version: "1.0.0",
    description: "Order dispatch and live tracking backend API.",
  },
  servers: [{ url: "/" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
    schemas: {
      Error: {
        type: "object",
        required: ["error"],
        properties: {
          error: {
            type: "object",
            required: ["code", "message", "details"],
            properties: {
              code: { type: "string" },
              message: { type: "string" },
              details: {
                type: "object",
                nullable: true,
                additionalProperties: true,
              },
            },
          },
        },
      },
      ActorToken: {
        type: "object",
        required: ["id", "token"],
        properties: {
          id: { type: "string", format: "uuid" },
          token: { type: "string" },
          capacity: { type: "integer" },
        },
      },
    },
  },
  paths: {
    "/health": {
      get: {
        summary: "Check API and dependency health",
        responses: {
          "200": { description: "All dependencies available" },
          "503": { description: "A dependency is unavailable" },
        },
      },
    },
    "/openapi.json": {
      get: {
        summary: "OpenAPI document",
        responses: { "200": { description: "OpenAPI 3.0 document" } },
      },
    },
    "/docs": {
      get: {
        summary: "Swagger UI",
        responses: { "200": { description: "Interactive API documentation" } },
      },
    },
    "/api/auth/register": {
      post: {
        summary: "Register a customer account",
        responses: {
          "201": { description: "Account created" },
          "400": { description: "Invalid input" },
          "409": { description: "Email already in use" },
        },
      },
    },
    "/api/auth/login": {
      post: {
        summary: "Log in and receive a JWT",
        responses: {
          "200": { description: "Authenticated" },
          "401": { description: "Invalid credentials" },
        },
      },
    },
    "/api/auth/me": {
      get: {
        summary: "Return the authenticated user",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Current user" },
          "401": { description: "Unauthenticated" },
        },
      },
    },
    "/api/eval/actors": {
      post: {
        summary:
          "Create evaluation actors (enabled only when ENABLE_EVAL_HOOKS=true)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                additionalProperties: false,
                required: [
                  "riders",
                  "restaurants",
                  "customers",
                  "near",
                  "rider_capacity",
                ],
                properties: {
                  riders: { type: "integer", minimum: 0 },
                  restaurants: { type: "integer", minimum: 0 },
                  customers: { type: "integer", minimum: 0 },
                  near: {
                    type: "object",
                    additionalProperties: false,
                    required: ["lat", "lng"],
                    properties: {
                      lat: { type: "number", minimum: -90, maximum: 90 },
                      lng: { type: "number", minimum: -180, maximum: 180 },
                    },
                  },
                  rider_capacity: { type: "integer", minimum: 1 },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Actors and bearer tokens" },
          "404": { description: "Eval hooks disabled" },
        },
      },
    },
    "/api/orders": {
      post: {
        summary: "Create an order (Day 2)",
        parameters: [
          {
            in: "header",
            name: "Idempotency-Key",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: { "201": { description: "Order created" } },
      },
    },
    "/api/orders/{id}/status": {
      post: {
        summary: "Change order status (Day 2)",
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: { "200": { description: "Status changed" } },
      },
    },
    "/api/riders/{id}/location": {
      post: {
        summary: "Update rider location (Day 3)",
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: { "204": { description: "Location recorded" } },
      },
    },
    "/api/riders/{id}/offers": {
      get: {
        summary: "List pending rider offers (Day 3)",
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": { description: "Offers with offer_id and order_id fields" },
        },
      },
    },
    "/api/riders/{id}/offers/{offerId}/accept": {
      post: {
        summary: "Accept a dispatch offer (Day 3)",
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
          {
            in: "path",
            name: "offerId",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: { "200": { description: "Offer accepted" } },
      },
    },
    "/api/internal/dispatch": {
      post: {
        summary: "QStash dispatch callback (Day 3)",
        responses: { "200": { description: "Dispatch job accepted" } },
      },
    },
    "/api/internal/offers/{offerId}/expire": {
      post: {
        summary: "QStash delayed offer expiry callback (Day 3)",
        parameters: [
          {
            in: "path",
            name: "offerId",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: { "200": { description: "Offer expiry processed" } },
      },
    },
    "/api/orders/{id}": {
      get: {
        summary: "Get an order; includes id, status, and total (Day 2)",
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: { "200": { description: "Order details" } },
      },
    },
    "/api/orders/{id}/track": {
      get: {
        summary: "Poll-backed SSE tracking stream (Day 4)",
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": {
            description: "text/event-stream with rider position and ETA",
          },
        },
      },
    },
    "/api/payments/webhook": {
      post: {
        summary:
          "Verify payment webhook signature using raw body bytes (Day 2)",
        parameters: [
          {
            in: "header",
            name: "X-Signature",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: { "200": { description: "Webhook processed idempotently" } },
      },
    },
    "/api/support/ask": {
      post: {
        summary: "Ask grounded order support (Day 4)",
        responses: {
          "200": { description: "Support answer and delay reason" },
        },
      },
    },
  },
} as const;
