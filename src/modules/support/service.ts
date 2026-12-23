import { pool } from "../../db/pool.js";
import { estimateEtaMinutes, haversineKm } from "../../utils/geo.js";
import { getRiderTrackingData } from "../tracking/location.js";

export const supportToolNames = [
  "get_order_status",
  "get_order_timeline",
  "get_rider_eta",
] as const;
export type SupportToolName = (typeof supportToolNames)[number];

export type DelayReason =
  | "NONE"
  | "PAYMENT_PENDING"
  | "RESTAURANT_ACCEPT_DELAY"
  | "RESTAURANT_PREP_DELAY"
  | "NO_RIDER_AVAILABLE"
  | "RIDER_OFFLINE"
  | "RIDER_PICKUP_DELAY"
  | "DELIVERY_IN_PROGRESS_DELAY"
  | "ORDER_CANCELLED";

export interface SupportOrder {
  id: string;
  customer_id: string;
  restaurant_id: string;
  rider_id: string | null;
  status: "PLACED" | "ACCEPTED" | "READY" | "PICKED_UP" | "DELIVERED" | "CANCELLED";
  payment_status: "PENDING" | "SUCCEEDED" | "FAILED";
  total: string;
  created_at: Date;
  updated_at: Date;
}

export interface StatusHistoryEntry {
  kind: "status";
  from_status: string | null;
  to_status: string;
  changed_by: string | null;
  created_at: Date;
}

export interface DispatchOfferEntry {
  kind: "dispatch_offer";
  id: string;
  rider_id: string;
  status: "PENDING" | "EXPIRED" | "ACCEPTED" | "REJECTED";
  created_at: Date;
  expires_at: Date;
}

export type TimelineEntry = StatusHistoryEntry | DispatchOfferEntry;

export interface RiderEtaResult {
  distance_km: number | null;
  eta_minutes: number | null;
  rider_online: boolean;
}

export interface SupportToolResults {
  get_order_status: Omit<SupportOrder, "customer_id" | "restaurant_id">;
  get_order_timeline: TimelineEntry[];
  get_rider_eta: RiderEtaResult;
}

export async function getOrderStatus(
  orderId: string,
): Promise<SupportToolResults["get_order_status"]> {
  const result = await pool.query<Omit<SupportOrder, "customer_id" | "restaurant_id">>(
    `SELECT id, status, payment_status, total, rider_id, created_at, updated_at
     FROM orders WHERE id = $1`,
    [orderId],
  );
  const order = result.rows[0];
  if (!order) {
    throw new Error("Order disappeared before support tools completed");
  }
  return order;
}

export async function getOrderTimeline(
  orderId: string,
): Promise<TimelineEntry[]> {
  const [history, offers] = await Promise.all([
    pool.query<Omit<StatusHistoryEntry, "kind">>(
      `SELECT from_status, to_status, changed_by, created_at
       FROM order_status_history
       WHERE order_id = $1
       ORDER BY created_at ASC, id ASC`,
      [orderId],
    ),
    pool.query<Omit<DispatchOfferEntry, "kind">>(
      `SELECT id, rider_id, status, created_at, expires_at
       FROM dispatch_offers
       WHERE order_id = $1
       ORDER BY created_at ASC, id ASC`,
      [orderId],
    ),
  ]);
  return [
    ...history.rows.map((row): StatusHistoryEntry => ({ ...row, kind: "status" })),
    ...offers.rows.map((row): DispatchOfferEntry => ({
      ...row,
      kind: "dispatch_offer",
    })),
  ].sort((a, b) => a.created_at.getTime() - b.created_at.getTime());
}

export async function getRiderEta(
  orderId: string,
): Promise<RiderEtaResult> {
  const result = await pool.query<{
    rider_id: string | null;
    status: SupportOrder["status"];
    restaurant_lat: number;
    restaurant_lng: number;
  }>(
    `SELECT o.rider_id, o.status, r.lat AS restaurant_lat, r.lng AS restaurant_lng
     FROM orders o
     JOIN restaurants r ON r.user_id = o.restaurant_id
     WHERE o.id = $1`,
    [orderId],
  );
  const order = result.rows[0];
  if (!order) {
    throw new Error("Order disappeared before support tools completed");
  }
  if (!order.rider_id) {
    return { distance_km: null, eta_minutes: null, rider_online: false };
  }

  const riderData = await getRiderTrackingData(order.rider_id);
  const location = riderData.location;
  if (!location) {
    return {
      distance_km: null,
      eta_minutes: null,
      rider_online: riderData.online,
    };
  }
  if (order.status !== "READY" && order.status !== "PICKED_UP") {
    return {
      distance_km: null,
      eta_minutes: null,
      rider_online: location.online,
    };
  }

  // Customer drop-off coordinates are not stored; PICKED_UP uses the restaurant as a proxy.
  const distanceKm = haversineKm(
    location.lat,
    location.lng,
    order.restaurant_lat,
    order.restaurant_lng,
  );
  return {
    distance_km: distanceKm,
    eta_minutes: estimateEtaMinutes(distanceKm).etaMinutes,
    rider_online: location.online,
  };
}

export async function callSupportTool(
  name: SupportToolName,
  orderId: string,
): Promise<SupportToolResults[SupportToolName]> {
  switch (name) {
    case "get_order_status":
      return getOrderStatus(orderId);
    case "get_order_timeline":
      return getOrderTimeline(orderId);
    case "get_rider_eta":
      return getRiderEta(orderId);
  }
}

export async function getAllSupportToolResults(
  orderId: string,
): Promise<SupportToolResults> {
  const [status, timeline, eta] = await Promise.all([
    getOrderStatus(orderId),
    getOrderTimeline(orderId),
    getRiderEta(orderId),
  ]);
  return {
    get_order_status: status,
    get_order_timeline: timeline,
    get_rider_eta: eta,
  };
}

function firstStatusTimestamp(
  timeline: TimelineEntry[],
  status: string,
): Date | null {
  const entry = timeline.find(
    (item): item is StatusHistoryEntry =>
      item.kind === "status" && item.to_status === status,
  );
  return entry?.created_at ?? null;
}

function elapsedMoreThan(timestamp: Date | null, minutes: number): boolean {
  return (
    timestamp !== null &&
    Date.now() - timestamp.getTime() > minutes * 60_000
  );
}

export function classifyDelayReason(
  order: Pick<SupportOrder, "status" | "payment_status" | "updated_at" | "rider_id">,
  timeline: TimelineEntry[],
  offers: DispatchOfferEntry[],
  riderLocation: { online: boolean } | null,
): DelayReason {
  if (order.status === "CANCELLED") {
    return "ORDER_CANCELLED";
  }
  if (order.status === "DELIVERED") {
    return "NONE";
  }
  if (
    order.status === "PLACED" &&
    order.payment_status !== "SUCCEEDED"
  ) {
    return "PAYMENT_PENDING";
  }
  if (
    order.status === "PLACED" &&
    order.payment_status === "SUCCEEDED" &&
    elapsedMoreThan(firstStatusTimestamp(timeline, "PLACED") ?? order.updated_at, 5)
  ) {
    return "RESTAURANT_ACCEPT_DELAY";
  }
  if (
    order.status === "ACCEPTED" &&
    elapsedMoreThan(firstStatusTimestamp(timeline, "ACCEPTED"), 15)
  ) {
    return "RESTAURANT_PREP_DELAY";
  }
  if (
    order.status === "READY" &&
    order.rider_id === null &&
    (offers.length === 0 || offers.every((offer) => offer.status !== "PENDING"))
  ) {
    return "NO_RIDER_AVAILABLE";
  }
  if (order.rider_id !== null && riderLocation?.online === false) {
    return "RIDER_OFFLINE";
  }
  if (
    order.status === "READY" &&
    order.rider_id !== null &&
    elapsedMoreThan(firstStatusTimestamp(timeline, "READY"), 10)
  ) {
    return "RIDER_PICKUP_DELAY";
  }
  if (
    order.status === "PICKED_UP" &&
    elapsedMoreThan(firstStatusTimestamp(timeline, "PICKED_UP"), 20)
  ) {
    return "DELIVERY_IN_PROGRESS_DELAY";
  }
  return "NONE";
}
