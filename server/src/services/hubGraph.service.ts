const EARTH_RADIUS_KM = 6371;
const ROAD_DETOUR_FACTOR = 1.22;

/** Computes great-circle distance in kilometers between two lat/lng points. */
export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Estimates routed distance from straight-line distance with a realistic detour factor. */
export function estimateRoutedKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const km = haversineKm(a, b) * ROAD_DETOUR_FACTOR;
  return Math.max(0.3, Math.round(km * 10) / 10);
}
