import {
  dispatchFallbackEnabled,
  publicCallbackUrl,
  qstashClient,
} from "../../config/qstash.js";

export interface ReadyOrder {
  id: string;
  restaurant_id: string;
  status: "READY";
}

export async function onOrderReady(order: ReadyOrder): Promise<void> {
  if (dispatchFallbackEnabled()) {
    console.warn(
      "ALLOW_LOCAL_DISPATCH_FALLBACK=true: skipped QStash dispatch publication",
      { order_id: order.id },
    );
    return;
  }

  try {
    await qstashClient.publishJSON({
      url: publicCallbackUrl("/api/internal/dispatch"),
      body: { order_id: order.id },
    });
  } catch (error) {
    console.error("Failed to publish READY order dispatch", {
      order_id: order.id,
      error,
    });
  }
}
