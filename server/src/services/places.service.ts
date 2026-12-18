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
  googlePlaceId: string;
  name: string;
  lat: number;
  lng: number;
  category: ExploreCategory;
  rating: number | null;
  distanceFromRouteKm: number;
  address?: string;
}

export interface AlongRoutePlacesResult {
  places: AlongRoutePlace[];
  sampledPointsCount: number;
  cached: boolean;
}

interface GooglePlacesNearbyResponse {
  places?: Array<{
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    location?: { latitude?: number; longitude?: number };
    rating?: number;
    types?: string[];
    primaryType?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
  };
}

const GOOGLE_PLACES_NEARBY_ENDPOINT = 'https://places.googleapis.com/v1/places:searchNearby';
const CACHE_TTL_SECONDS = 3600;
const INCLUDED_TYPES = ['tourist_attraction', 'restaurant', 'cafe', 'park', 'museum'];

function classifyPlaceCategory(
  name: string,
  types: string[] = [],
  primaryType?: string,
): ExploreCategory {
  const lowerName = name.toLowerCase();
  const allTypes = new Set([primaryType, ...types].filter(Boolean));

  if (lowerName.includes('lake') || lowerName.includes('talao') || allTypes.has('lake')) {
    return 'lake';
  }
  if (
    allTypes.has('scenic_spot') ||
    allTypes.has('park') ||
    allTypes.has('hiking_area') ||
    lowerName.includes('viewpoint') ||
    lowerName.includes('hill')
  ) {
    return 'viewpoint';
  }
  if (
    allTypes.has('restaurant') ||
    allTypes.has('cafe') ||
    allTypes.has('bakery') ||
    allTypes.has('food')
  ) {
    return 'food';
  }
  return 'landmark';
}

function buildCacheKey(query: AlongRouteQuery): string {
  const digest = crypto.createHash('sha256').update(query.polyline).digest('hex').slice(0, 16);
  return `places:along:v1:${digest}:${query.radiusMeters}:${query.limit}`;
}

/** Searches Google Places along an encoded route polyline with deduplication, ranking, and Redis caching. */
export class PlacesService {
  constructor(
    private readonly apiKey: string | undefined,
    private readonly cache: CacheService,
    private readonly fetchFn: FetchLike = fetch,
  ) {}

  async findAlongRoute(query: AlongRouteQuery): Promise<AlongRoutePlacesResult> {
    const cacheKey = buildCacheKey(query);
    const cached = await this.cache.get<Omit<AlongRoutePlacesResult, 'cached'>>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const decodedPoints = decodePolyline(query.polyline);
    if (decodedPoints.length === 0) {
      throw new AppError('Invalid or empty route polyline', 400, 'INVALID_POLYLINE');
    }

    if (!this.apiKey) {
      throw new AppError(
        'Google Maps API key is not configured on the server',
        503,
        'PLACES_NOT_CONFIGURED',
      );
    }

    const samplePoints = samplePolylinePoints(decodedPoints, 4);
    const deduped = new Map<string, AlongRoutePlace>();

    for (const sample of samplePoints) {
      const nearby = await this.queryNearbySample(sample, query.radiusMeters);
      for (const item of nearby) {
        const lat = item.location?.latitude;
        const lng = item.location?.longitude;
        const name = item.displayName?.text?.trim();
        if (lat === undefined || lng === undefined || !name) continue;

        const googlePlaceId = item.id ?? `${name}:${lat.toFixed(4)},${lng.toFixed(4)}`;
        if (deduped.has(googlePlaceId)) continue;

        const distanceFromRouteKm = distanceToPolylineKm({ lat, lng }, decodedPoints);
        deduped.set(googlePlaceId, {
          id: googlePlaceId,
          googlePlaceId,
          name,
          lat,
          lng,
          category: classifyPlaceCategory(name, item.types, item.primaryType),
          rating: typeof item.rating === 'number' ? item.rating : null,
          distanceFromRouteKm,
          address: item.formattedAddress,
        });
      }
    }

    const ranked = Array.from(deduped.values())
      .sort((a, b) => {
        const scoreA = (a.rating ?? 3.5) * 2 - a.distanceFromRouteKm * 1.5;
        const scoreB = (b.rating ?? 3.5) * 2 - b.distanceFromRouteKm * 1.5;
        return scoreB - scoreA;
      })
      .slice(0, query.limit);

    const result: Omit<AlongRoutePlacesResult, 'cached'> = {
      places: ranked,
      sampledPointsCount: samplePoints.length,
    };

    await this.cache.set(cacheKey, result, CACHE_TTL_SECONDS);

    return { ...result, cached: false };
  }

  private async queryNearbySample(
    center: LatLng,
    radiusMeters: number,
  ): Promise<NonNullable<GooglePlacesNearbyResponse['places']>> {
    let response: Response;
    try {
      response = await this.fetchFn(GOOGLE_PLACES_NEARBY_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': this.apiKey!,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.types,places.primaryType',
        },
        body: JSON.stringify({
          includedTypes: INCLUDED_TYPES,
          maxResultCount: 10,
          locationRestriction: {
            circle: {
              center: { latitude: center.lat, longitude: center.lng },
              radius: radiusMeters,
            },
          },
        }),
      });
    } catch {
      throw new AppError('Failed to reach Google Places API', 502, 'PLACES_UPSTREAM_ERROR');
    }

    let payload: GooglePlacesNearbyResponse | null = null;
    try {
      payload = (await response.json()) as GooglePlacesNearbyResponse;
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const msg = payload?.error?.message ?? `Google Places API returned ${response.status}`;
      throw new AppError(msg, response.status === 429 ? 429 : 502, 'PLACES_API_ERROR');
    }

    return payload?.places ?? [];
  }
}
