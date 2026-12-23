import "dotenv/config";
import { z } from "zod";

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
