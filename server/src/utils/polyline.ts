import { haversineKm } from '../services/hubGraph.service.js';

export interface LatLng {
  lat: number;
  lng: number;
}

/** Decodes a Google Maps encoded polyline string into an array of lat/lng coordinates. */
export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);

    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);

    const dLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    points.push({
      lat: Number((lat / 1e5).toFixed(5)),
      lng: Number((lng / 1e5).toFixed(5)),
    });
  }

  return points;
}

function encodeSigned(value: number): string {
  let v = value < 0 ? ~(value << 1) : value << 1;
  let output = '';
  while (v >= 0x20) {
    output += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
    v >>= 5;
  }
  output += String.fromCharCode(v + 63);
  return output;
}

/** Encodes an array of lat/lng points into a Google Maps encoded polyline string. */
export function encodePolyline(points: LatLng[]): string {
  let prevLat = 0;
  let prevLng = 0;
  let encoded = '';

  for (const point of points) {
    const lat = Math.round(point.lat * 1e5);
    const lng = Math.round(point.lng * 1e5);
    encoded += encodeSigned(lat - prevLat);
    encoded += encodeSigned(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }

  return encoded;
}

/** Picks up to maxSamples evenly distributed points along a decoded polyline. */
export function samplePolylinePoints(points: LatLng[], maxSamples = 4): LatLng[] {
  if (points.length === 0) return [];
  if (points.length <= maxSamples) return points;

  const sampled: LatLng[] = [];
  const step = (points.length - 1) / (maxSamples - 1);
  for (let i = 0; i < maxSamples; i++) {
    const idx = Math.round(i * step);
    sampled.push(points[idx]);
  }
  return sampled;
}

/** Computes minimum distance (km) from a point to the nearest point along a polyline. */
export function distanceToPolylineKm(point: LatLng, polylinePoints: LatLng[]): number {
  if (polylinePoints.length === 0) return 0;
  if (polylinePoints.length === 1) {
    return Math.round(haversineKm(point, polylinePoints[0]) * 100) / 100;
  }

  let minKm = Infinity;
  for (let i = 0; i < polylinePoints.length - 1; i++) {
    const a = polylinePoints[i];
    const b = polylinePoints[i + 1];

    // Approximate local projection onto segment AB using equirectangular scaling
    const cosLat = Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
    const ax = a.lng * cosLat;
    const ay = a.lat;
    const bx = b.lng * cosLat;
    const by = b.lat;
    const px = point.lng * cosLat;
    const py = point.lat;

    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;
    const t =
      abLenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / abLenSq));

    const closest: LatLng = {
      lat: a.lat + t * (b.lat - a.lat),
      lng: a.lng + t * (b.lng - a.lng),
    };
    const dist = haversineKm(point, closest);
    if (dist < minKm) minKm = dist;
  }

  return Math.round(minKm * 100) / 100;
}
