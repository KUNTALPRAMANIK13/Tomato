import { redis } from "../../db/redis.js";
import { pool } from "../../db/pool.js";

export interface RiderLocation {
  lat: number;
  lng: number;
  online: boolean;
  updated_at: string | null;
}

export interface RiderTrackingData {
  location: RiderLocation | null;
  online: boolean;
}

interface RiderCoordinatesRow {
  lat: number | null;
  lng: number | null;
  last_seen_at: Date | null;
}

interface RedisLocation {
  lat?: unknown;
  lng?: unknown;
  updated_at?: unknown;
}

function parseRedisLocation(value: unknown): RedisLocation | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed: unknown =
    typeof value === "string" ? JSON.parse(value) : value;
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Invalid rider location value in Redis");
  }
  const location = parsed as RedisLocation;
  if (
    typeof location.lat !== "number" ||
    !Number.isFinite(location.lat) ||
    typeof location.lng !== "number" ||
    !Number.isFinite(location.lng) ||
    (location.updated_at !== undefined &&
      typeof location.updated_at !== "string")
  ) {
    throw new Error("Invalid rider coordinates in Redis");
  }
  return location;
}

export async function getRiderLocation(
  riderId: string,
): Promise<RiderLocation | null> {
  return (await getRiderTrackingData(riderId)).location;
}

export async function getRiderTrackingData(
  riderId: string,
): Promise<RiderTrackingData> {
  const [alive, redisValue, database] = await Promise.all([
    redis.exists(`rider:alive:${riderId}`),
    redis.get<string>(`rider:loc:${riderId}`),
    pool.query<RiderCoordinatesRow>(
      `SELECT lat, lng, last_seen_at FROM riders WHERE user_id = $1`,
      [riderId],
    ),
  ]);
  const online = alive > 0;
  const liveLocation = online ? parseRedisLocation(redisValue) : null;
  if (liveLocation) {
    return {
      online,
      location: {
        lat: liveLocation.lat as number,
        lng: liveLocation.lng as number,
        online,
        updated_at:
          typeof liveLocation.updated_at === "string"
            ? liveLocation.updated_at
            : null,
      },
    };
  }

  const row = database.rows[0];
  if (!row || row.lat === null || row.lng === null) {
    return { location: null, online };
  }
  return {
    online,
    location: {
      lat: row.lat,
      lng: row.lng,
      online,
      updated_at: row.last_seen_at?.toISOString() ?? null,
    },
  };
}
