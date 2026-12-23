const earthRadiusKm = 6371.0088;

function assertCoordinates(lat: number, lng: number): void {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    throw new RangeError("Coordinates must be finite latitude/longitude values");
  }
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  assertCoordinates(lat1, lng1);
  assertCoordinates(lat2, lng2);

  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(lat2 - lat1);
  const longitudeDelta = radians(lng2 - lng1);
  const haversine = Math.min(
    1,
    Math.max(
      0,
      Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(radians(lat1)) *
          Math.cos(radians(lat2)) *
          Math.sin(longitudeDelta / 2) ** 2,
    ),
  );
  return (
    earthRadiusKm *
    2 *
    Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
  );
}

export interface EtaEstimate {
  etaMinutes: number;
  etaAt: string;
}

export function estimateEtaMinutes(
  distanceKm: number,
  avgSpeedKmh = 20,
): EtaEstimate {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) {
    throw new RangeError("Distance must be a finite non-negative number");
  }
  if (!Number.isFinite(avgSpeedKmh) || avgSpeedKmh <= 0) {
    throw new RangeError("Average speed must be a finite positive number");
  }

  const etaMinutes =
    distanceKm === 0
      ? 0
      : Math.max(1, Math.round((distanceKm / avgSpeedKmh) * 60));
  return {
    etaMinutes,
    etaAt: new Date(Date.now() + etaMinutes * 60_000).toISOString(),
  };
}
