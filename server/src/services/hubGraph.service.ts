import type { IPlace, TransportMode } from '../types/domain.js';

export type HubType = 'station' | 'metro' | 'bus_stand' | 'airport' | 'hub';

export interface HubNode {
  id: string;
  name: string;
  lat: number;
  lng: number;
  hubType: HubType;
  place: IPlace;
}

export interface CorridorEdge {
  fromId: string;
  toId: string;
  mode: TransportMode;
  distanceKm: number;
  switchableModes: TransportMode[];
}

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

export const HUB_NODES: HubNode[] = [
  {
    id: 'pune-station',
    name: 'Pune Junction',
    lat: 18.5289,
    lng: 73.8744,
    hubType: 'station',
    place: { name: 'Pune Junction', lat: 18.5289, lng: 73.8744, category: 'transit' },
  },
  {
    id: 'pune-bus-stand',
    name: 'Pune Swargate Bus Stand',
    lat: 18.5018,
    lng: 73.8636,
    hubType: 'bus_stand',
    place: { name: 'Pune Swargate Bus Stand', lat: 18.5018, lng: 73.8636, category: 'transit' },
  },
  {
    id: 'pune-airport',
    name: 'Pune Airport',
    lat: 18.5822,
    lng: 73.9197,
    hubType: 'airport',
    place: { name: 'Pune Airport', lat: 18.5822, lng: 73.9197, category: 'transit' },
  },
  {
    id: 'thane-station',
    name: 'Thane',
    lat: 19.2183,
    lng: 72.9781,
    hubType: 'station',
    place: { name: 'Thane', lat: 19.2183, lng: 72.9781, category: 'transit' },
  },
  {
    id: 'vikhroli-bus-hub',
    name: 'Vikhroli Bus Hub',
    lat: 19.1112,
    lng: 72.9278,
    hubType: 'bus_stand',
    place: { name: 'Vikhroli Bus Hub', lat: 19.1112, lng: 72.9278, category: 'transit' },
  },
  {
    id: 'ghatkopar-metro',
    name: 'Ghatkopar Metro',
    lat: 19.086,
    lng: 72.9081,
    hubType: 'metro',
    place: { name: 'Ghatkopar Metro', lat: 19.086, lng: 72.9081, category: 'transit' },
  },
  {
    id: 'powai-hub',
    name: 'Powai',
    lat: 19.1197,
    lng: 72.9051,
    hubType: 'metro',
    place: { name: 'Powai', lat: 19.1197, lng: 72.9051, category: 'transit' },
  },
  {
    id: 'mumbai-airport',
    name: 'Mumbai Airport',
    lat: 19.0896,
    lng: 72.8656,
    hubType: 'airport',
    place: { name: 'Mumbai Airport', lat: 19.0896, lng: 72.8656, category: 'transit' },
  },
];

export const CORRIDOR_EDGES: CorridorEdge[] = [
  // Pune -> Thane / Mumbai corridor
  {
    fromId: 'pune-station',
    toId: 'thane-station',
    mode: 'train',
    distanceKm: 138,
    switchableModes: ['bus', 'cab', 'self-drive'],
  },
  {
    fromId: 'pune-bus-stand',
    toId: 'vikhroli-bus-hub',
    mode: 'bus',
    distanceKm: 142,
    switchableModes: ['train', 'cab', 'self-drive'],
  },
  {
    fromId: 'pune-bus-stand',
    toId: 'thane-station',
    mode: 'bus',
    distanceKm: 145,
    switchableModes: ['train', 'cab', 'self-drive'],
  },
  {
    fromId: 'pune-airport',
    toId: 'mumbai-airport',
    mode: 'flight',
    distanceKm: 120,
    switchableModes: ['cab', 'train', 'bus'],
  },
  // Thane / Vikhroli / Airport -> Powai
  {
    fromId: 'thane-station',
    toId: 'powai-hub',
    mode: 'metro',
    distanceKm: 16,
    switchableModes: ['bus', 'cab', 'auto'],
  },
  {
    fromId: 'thane-station',
    toId: 'powai-hub',
    mode: 'bus',
    distanceKm: 17,
    switchableModes: ['metro', 'cab', 'auto'],
  },
  {
    fromId: 'vikhroli-bus-hub',
    toId: 'powai-hub',
    mode: 'bus',
    distanceKm: 5.5,
    switchableModes: ['auto', 'cab', 'metro'],
  },
  {
    fromId: 'ghatkopar-metro',
    toId: 'powai-hub',
    mode: 'metro',
    distanceKm: 6.2,
    switchableModes: ['bus', 'auto', 'cab'],
  },
  {
    fromId: 'mumbai-airport',
    toId: 'powai-hub',
    mode: 'cab',
    distanceKm: 8.5,
    switchableModes: ['auto', 'bus'],
  },
];

export const LAST_MILE_MODES: readonly TransportMode[] = ['walk', 'auto', 'cab'];
