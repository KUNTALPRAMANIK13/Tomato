import { Client, Receiver } from "@upstash/qstash";
import { env } from "./env.js";

export const qstashClient = new Client({ token: env.QSTASH_TOKEN });

export const qstashReceiver = new Receiver({
  currentSigningKey: env.QSTASH_CURRENT_SIGNING_KEY,
  nextSigningKey: env.QSTASH_NEXT_SIGNING_KEY,
});

export function dispatchFallbackEnabled(): boolean {
  return (
    env.ALLOW_LOCAL_DISPATCH_FALLBACK && process.env.NODE_ENV !== "production"
  );
}

export function publicCallbackUrl(path: string): string {
  return `${env.APP_BASE_URL.replace(/\/$/, "")}${path}`;
}
