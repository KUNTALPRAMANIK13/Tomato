import "dotenv/config";
import { z } from "zod";

const optionalApiKey = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().min(1).optional(),
);
const optionalGeminiModel = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().trim().min(1).default("gemini-3.8-flash"),
);

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  UPSTASH_REDIS_REST_URL: z.string().url(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
  QSTASH_TOKEN: z.string().min(1),
  QSTASH_CURRENT_SIGNING_KEY: z.string().min(1),
  QSTASH_NEXT_SIGNING_KEY: z.string().min(1),
  APP_BASE_URL: z.string().url(),
  DISPATCH_RADIUS_KM: z.coerce.number().positive().default(5),
  ALLOW_LOCAL_DISPATCH_FALLBACK: z.enum(["true", "false"]).default("false"),
  JWT_SECRET: z.string().min(32),
  PAYMENT_WEBHOOK_SECRET: z.string().min(1),
  GEMINI_API_KEY: optionalApiKey,
  GEMINI_MODEL: optionalGeminiModel,
  TRACKING_POLL_INTERVAL_MS: z.coerce.number().int().min(2000).max(3000).default(2500),
  ENABLE_EVAL_HOOKS: z.enum(["true", "false"]).default("false"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map(
    (issue) => `${issue.path.join(".")}: ${issue.message}`,
  );
  throw new Error(`Invalid environment configuration: ${issues.join("; ")}`);
}

export const env = {
  ...parsed.data,
  ALLOW_LOCAL_DISPATCH_FALLBACK:
    parsed.data.ALLOW_LOCAL_DISPATCH_FALLBACK === "true",
};
