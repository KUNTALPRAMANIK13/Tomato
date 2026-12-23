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
      Order: {
        type: "object",
        required: [
          "id",
          "customer_id",
          "restaurant_id",
          "rider_id",
          "status",
          "total",
          "payment_status",
          "created_at",
          "updated_at",
        ],
        properties: {
          id: { type: "string", format: "uuid" },
          customer_id: { type: "string", format: "uuid" },
          restaurant_id: { type: "string", format: "uuid" },
          rider_id: { type: "string", format: "uuid", nullable: true },
          status: {
            type: "string",
            enum: [
              "PLACED",
              "ACCEPTED",
              "READY",
              "PICKED_UP",
              "DELIVERED",
              "CANCELLED",
            ],
          },
          total: { type: "number", minimum: 0 },
          payment_status: {
            type: "string",
            enum: ["PENDING", "SUCCEEDED", "FAILED"],
          },
          created_at: { type: "string", format: "date-time" },
          updated_at: { type: "string", format: "date-time" },
        },
      },
      CreateOrderRequest: {
        type: "object",
        additionalProperties: false,
        required: ["restaurant_id", "total"],
        properties: {
          restaurant_id: { type: "string", format: "uuid" },
          total: {
            type: "number",
            minimum: 0,
            maximum: 9999999999.99,
            multipleOf: 0.01,
          },
        },
      },
      UpdateOrderStatusRequest: {
        type: "object",
        additionalProperties: false,
        required: ["status"],
        properties: {
          status: {
            type: "string",
            enum: [
              "PLACED",
              "ACCEPTED",
              "READY",
              "PICKED_UP",
              "DELIVERED",
              "CANCELLED",
            ],
          },
        },
      },
      PaymentWebhookRequest: {
        type: "object",
        additionalProperties: false,
        required: ["id", "type", "data"],
        properties: {
          id: { type: "string", minLength: 1 },
          type: { type: "string", enum: ["payment.succeeded"] },
          data: {
            type: "object",
            additionalProperties: false,
            required: ["order_id", "amount"],
            properties: {
              order_id: { type: "string", format: "uuid" },
              amount: { type: "number", minimum: 0, multipleOf: 0.01 },
            },
          },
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
        summary: "Create an order with idempotent replay protection",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            in: "header",
            name: "Idempotency-Key",
            required: true,
            schema: {
              type: "string",
              minLength: 1,
              maxLength: 255,
              pattern: ".*\\S.*",
            },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateOrderRequest" },
            },
          },
        },
        responses: {
          "201": {
            description: "Order created or cached response replayed",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Order" },
              },
            },
          },
          "400": {
            description:
              "VALIDATION_ERROR, INVALID_JSON, IDEMPOTENCY_KEY_REQUIRED, or INVALID_IDEMPOTENCY_KEY",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "401": {
            description: "UNAUTHORIZED",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "403": {
            description: "FORBIDDEN (customer role required)",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "404": {
            description: "RESTAURANT_NOT_FOUND",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "409": {
            description:
              "IDEMPOTENCY_KEY_REUSED or IDEMPOTENCY_REQUEST_INCOMPLETE",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "500": {
            description: "INTERNAL_ERROR",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
        },
      },
    },
    "/api/orders/{id}": {
      get: {
        summary: "Get an order the authenticated user is allowed to access",
        security: [{ bearerAuth: [] }],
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
            description: "Order details",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Order" },
              },
            },
          },
          "400": {
            description: "VALIDATION_ERROR (invalid order UUID)",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "401": {
            description: "UNAUTHORIZED",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "403": {
            description: "FORBIDDEN",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "404": {
            description: "ORDER_NOT_FOUND",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "500": {
            description: "INTERNAL_ERROR",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
        },
      },
    },
    "/api/orders/{id}/status": {
      post: {
        summary: "Transition an order through its permitted state machine",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateOrderStatusRequest" },
            },
          },
        },
        responses: {
          "200": {
            description: "Order status updated",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Order" },
              },
            },
          },
          "400": {
            description: "VALIDATION_ERROR or INVALID_JSON",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "401": {
            description: "UNAUTHORIZED",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "403": {
            description: "FORBIDDEN",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "404": {
            description: "ORDER_NOT_FOUND",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "409": {
            description: "PAYMENT_REQUIRED or INVALID_STATE_TRANSITION",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "500": {
            description: "INTERNAL_ERROR",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
        },
      },
    },
    "/api/riders/{id}/location": {
      post: {
        summary: "Update rider location (Day 3)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                additionalProperties: false,
                required: ["lat", "lng"],
                properties: {
                  lat: { type: "number", minimum: -90, maximum: 90 },
                  lng: { type: "number", minimum: -180, maximum: 180 },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Location recorded",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: [
                    "rider_id",
                    "lat",
                    "lng",
                    "online",
                    "expires_in_seconds",
                  ],
                  properties: {
                    rider_id: { type: "string", format: "uuid" },
                    lat: { type: "number" },
                    lng: { type: "number" },
                    online: { type: "boolean", enum: [true] },
                    expires_in_seconds: { type: "integer", enum: [60] },
                  },
                },
              },
            },
          },
          "403": { description: "Forbidden" },
          "404": { description: "Rider not found" },
        },
      },
    },
    "/api/riders/{id}/offers": {
      get: {
        summary: "List pending rider offers (Day 3)",
        security: [{ bearerAuth: [] }],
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
            description: "Active pending offers",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["offers"],
                  properties: {
                    offers: {
                      type: "array",
                      items: {
                        type: "object",
                        required: ["offer_id", "order_id"],
                        properties: {
                          offer_id: { type: "string", format: "uuid" },
                          order_id: { type: "string", format: "uuid" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/riders/{id}/offers/{offerId}/accept": {
      post: {
        summary: "Accept a dispatch offer (Day 3)",
        security: [{ bearerAuth: [] }],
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
        responses: {
          "200": {
            description: "Offer accepted",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: [
                    "order_id",
                    "rider_id",
                    "offer_id",
                    "status",
                    "active_orders_count",
                    "capacity",
                  ],
                  properties: {
                    order_id: { type: "string", format: "uuid" },
                    rider_id: { type: "string", format: "uuid" },
                    offer_id: { type: "string", format: "uuid" },
                    status: { type: "string", enum: ["ACCEPTED"] },
                    active_orders_count: { type: "integer", minimum: 0 },
                    capacity: { type: "integer", minimum: 1 },
                  },
                },
              },
            },
          },
          "409": {
            description:
              "OFFER_EXPIRED, OFFER_NOT_PENDING, ORDER_ALREADY_ASSIGNED, INVALID_ORDER_STATUS, or RIDER_AT_CAPACITY",
          },
        },
      },
    },
    "/api/internal/dispatch": {
      post: {
        summary: "QStash dispatch callback (Day 3)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                additionalProperties: false,
                required: ["order_id"],
                properties: { order_id: { type: "string", format: "uuid" } },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Dispatch processed, no-op, or no rider available",
          },
          "401": { description: "Invalid QStash signature" },
        },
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
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                additionalProperties: false,
                required: ["offer_id", "order_id"],
                properties: {
                  offer_id: { type: "string", format: "uuid" },
                  order_id: { type: "string", format: "uuid" },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Offer expiry processed or expired offer redispatched",
          },
          "401": { description: "Invalid QStash signature" },
        },
      },
    },
    "/api/orders/{id}/track": {
      get: {
        summary: "Poll-backed SSE tracking stream (Day 4)",
        security: [{ bearerAuth: [] }],
        description:
          "Polls Postgres and Upstash every 2–3 seconds. PICKED_UP ETA uses restaurant coordinates as a drop-off proxy because customer coordinates are not stored.",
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
            description:
              "text/event-stream with tracking, terminal order_update/done, or reconnect events",
            content: {
              "text/event-stream": {
                schema: { type: "string" },
              },
            },
          },
          "401": { description: "UNAUTHORIZED" },
          "403": { description: "FORBIDDEN" },
          "404": { description: "ORDER_NOT_FOUND" },
        },
      },
    },
    "/api/support/ask": {
      post: {
        summary: "Answer an order question using grounded status and ETA tools (Day 4)",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                additionalProperties: false,
                required: ["order_id", "question"],
                properties: {
                  order_id: { type: "string", format: "uuid" },
                  question: { type: "string", minLength: 1, maxLength: 2000 },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Grounded support answer and delay classification",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: [
                    "order_id",
                    "answer",
                    "delay_reason",
                    "order_status",
                    "tools_called",
                    "mode",
                  ],
                  properties: {
                    order_id: { type: "string", format: "uuid" },
                    answer: { type: "string" },
                    delay_reason: {
                      type: "string",
                      enum: [
                        "NONE",
                        "PAYMENT_PENDING",
                        "RESTAURANT_ACCEPT_DELAY",
                        "RESTAURANT_PREP_DELAY",
                        "NO_RIDER_AVAILABLE",
                        "RIDER_OFFLINE",
                        "RIDER_PICKUP_DELAY",
                        "DELIVERY_IN_PROGRESS_DELAY",
                        "ORDER_CANCELLED",
                      ],
                    },
                    order_status: { type: "string" },
                    tools_called: {
                      type: "array",
                      items: { type: "string" },
                    },
                    mode: { type: "string", enum: ["llm", "tool_fallback"] },
                  },
                },
              },
            },
          },
          "400": { description: "VALIDATION_ERROR" },
          "401": { description: "UNAUTHORIZED" },
          "403": { description: "FORBIDDEN" },
          "404": { description: "ORDER_NOT_FOUND" },
        },
      },
    },
    "/api/payments/webhook": {
      post: {
        summary:
          "Verify payment webhook signature using raw body bytes; signatures expire after 300 seconds",
        parameters: [
          {
            in: "header",
            name: "X-Signature",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/PaymentWebhookRequest" },
            },
          },
        },
        responses: {
          "200": {
            description: "Webhook processed or duplicate event acknowledged",
            content: {
              "application/json": {
                schema: {
                  oneOf: [
                    {
                      type: "object",
                      required: ["received", "order_id", "payment_status"],
                      properties: {
                        received: { type: "boolean", enum: [true] },
                        order_id: { type: "string", format: "uuid" },
                        payment_status: { type: "string", enum: ["SUCCEEDED"] },
                      },
                    },
                    {
                      type: "object",
                      required: ["received", "duplicate"],
                      properties: {
                        received: { type: "boolean", enum: [true] },
                        duplicate: { type: "boolean", enum: [true] },
                      },
                    },
                  ],
                },
              },
            },
          },
          "400": {
            description: "VALIDATION_ERROR or INVALID_JSON",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "401": {
            description: "INVALID_WEBHOOK_SIGNATURE",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "404": {
            description: "ORDER_NOT_FOUND",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "409": {
            description: "PAYMENT_AMOUNT_MISMATCH",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "500": {
            description: "INTERNAL_ERROR",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
        },
      },
    },
  },
} as const;
