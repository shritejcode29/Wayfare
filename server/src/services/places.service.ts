import crypto from 'node:crypto';
import { AppError } from '../middleware/errorHandler.js';
import type { AlongRouteQuery } from '../schemas/places.schema.js';
import {
  decodePolyline,
  distanceToPolylineKm,
  type LatLng,
  samplePolylinePoints,
} from '../utils/polyline.js';
import type { CacheService } from './cache.service.js';
import type { FetchLike } from './maps.service.js';

export type ExploreCategory = 'viewpoint' | 'food' | 'lake' | 'landmark';

export interface AlongRoutePlace {
  id: string;
  osmPlaceId: string;
  name: string;
  lat: number;
  lng: number;
  category: ExploreCategory;
  rating: null;
  distanceFromRouteKm: number;
  address?: string;
}

export interface AlongRoutePlacesResult {
  places: AlongRoutePlace[];
  sampledPointsCount: number;
  cached: boolean;
}

interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string | undefined>;
}

interface OverpassResponse {
  elements?: OverpassElement[];
}

const CACHE_TTL_SECONDS = 300;
const USER_AGENT = 'Wayfare/0.1.0 (+https://github.com/shritejcode29/Wayfare)';

function classifyPlaceCategory(tags: Record<string, string | undefined>): ExploreCategory {
  if (tags.natural === 'water' || tags.natural === 'lake' || tags.water === 'lake') return 'lake';
  if (tags.amenity && ['restaurant', 'cafe', 'fast_food', 'food_court'].includes(tags.amenity)) {
    return 'food';
  }
  if (
    tags.tourism === 'viewpoint' ||
    tags.leisure === 'park' ||
    tags.leisure === 'nature_reserve' ||
    tags.natural === 'peak'
  ) {
    return 'viewpoint';
  }
  return 'landmark';
}

function buildCacheKey(query: AlongRouteQuery): string {
  const digest = crypto.createHash('sha256').update(query.polyline).digest('hex').slice(0, 16);
  return `places:along:v1:${digest}:${query.radiusMeters}:${query.limit}`;
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
  );
}

/** Searches OpenStreetMap features along an encoded route and caches the ranked results. */
export class PlacesService {
  constructor(
    private readonly overpassUrl: string,
    private readonly cache: CacheService,
    private readonly fetchFn: FetchLike = fetch,
  ) {}

  async findAlongRoute(query: AlongRouteQuery): Promise<AlongRoutePlacesResult> {
    const cacheKey = buildCacheKey(query);
    const cached = await this.cache.get<Omit<AlongRoutePlacesResult, 'cached'>>(cacheKey);
    if (cached) return { ...cached, cached: true };

    const decodedPoints = decodePolyline(query.polyline);
    if (decodedPoints.length === 0) {
      throw new AppError('Invalid or empty route polyline', 400, 'INVALID_POLYLINE');
    }

    const samplePoints = samplePolylinePoints(decodedPoints, 4);
    const deduped = new Map<string, AlongRoutePlace>();
    for (const sample of samplePoints) {
      const nearby = await this.queryNearbySample(sample, query.radiusMeters);
      for (const item of nearby) {
        const lat = item.lat ?? item.center?.lat;
        const lng = item.lon ?? item.center?.lon;
        const name = item.tags?.name?.trim();
        if (lat === undefined || lng === undefined || !name) continue;

        const osmPlaceId = `osm:${item.type}:${item.id}`;
        if (deduped.has(osmPlaceId)) continue;
        deduped.set(osmPlaceId, {
          id: osmPlaceId,
          osmPlaceId,
          name,
          lat,
          lng,
          category: classifyPlaceCategory(item.tags ?? {}),
          rating: null,
          distanceFromRouteKm: distanceToPolylineKm({ lat, lng }, decodedPoints),
          address: item.tags?.['addr:full'],
        });
      }
    }

    const places = [...deduped.values()]
      .sort((a, b) => a.distanceFromRouteKm - b.distanceFromRouteKm)
      .slice(0, query.limit);
    const result = { places, sampledPointsCount: samplePoints.length };
    await this.cache.set(cacheKey, result, CACHE_TTL_SECONDS);
    return { ...result, cached: false };
  }

  private async queryNearbySample(
    center: LatLng,
    radiusMeters: number,
  ): Promise<OverpassElement[]> {
    const { lat, lng } = center;
    const query = `
      [out:json][timeout:12];
      (
        nwr(around:${radiusMeters},${lat},${lng})["tourism"~"^(attraction|viewpoint|museum|artwork)$"];
        nwr(around:${radiusMeters},${lat},${lng})["amenity"~"^(restaurant|cafe|fast_food|food_court)$"];
        nwr(around:${radiusMeters},${lat},${lng})["natural"~"^(water|lake|peak)$"];
        nwr(around:${radiusMeters},${lat},${lng})["leisure"~"^(park|nature_reserve)$"];
      );
      out center tags 50;
    `;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let response: Response;
    try {
      response = await this.fetchFn(this.overpassUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        body: new URLSearchParams({ data: query }),
        signal: controller.signal,
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw new AppError('OpenStreetMap places lookup timed out', 504, 'OSM_PLACES_TIMEOUT');
      }
      throw new AppError(
        'Failed to reach OpenStreetMap places data',
        502,
        'OSM_PLACES_UPSTREAM_ERROR',
      );
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      throw new AppError(
        `OpenStreetMap places lookup returned HTTP ${response.status}`,
        response.status === 429 ? 429 : 502,
        'OSM_PLACES_UPSTREAM_ERROR',
      );
    }
    try {
      const payload = (await response.json()) as OverpassResponse;
      return payload.elements ?? [];
    } catch {
      throw new AppError(
        'OpenStreetMap returned an invalid places response',
        502,
        'OSM_PLACES_UPSTREAM_ERROR',
      );
    }
  }
}
