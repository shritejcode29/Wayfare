import { AppError } from '../middleware/errorHandler.js';
import type { MapsLegRequest, MapsTravelMode } from '../schemas/maps.schema.js';
import type { CacheService } from './cache.service.js';

export interface MapsLegResult {
  mode: MapsTravelMode;
  distanceMeters: number;
  distanceKm: number;
  durationSeconds: number;
  durationMin: number;
  polyline: string;
  cached: boolean;
}

interface GoogleRoutesResponse {
  routes?: Array<{
    distanceMeters?: number;
    duration?: string;
    polyline?: {
      encodedPolyline?: string;
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export type FetchLike = typeof fetch;

const GOOGLE_ROUTES_ENDPOINT = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const CACHE_TTL_SECONDS = 3600;

const TRAVEL_MODE_MAP: Record<MapsTravelMode, 'DRIVE' | 'WALK' | 'TRANSIT'> = {
  driving: 'DRIVE',
  walking: 'WALK',
  transit: 'TRANSIT',
};

function parseDurationSeconds(duration?: string): number {
  if (!duration) return 0;
  const seconds = Number.parseFloat(duration.replace(/s$/i, ''));
  return Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds) : 0;
}

function buildCacheKey(input: MapsLegRequest): string {
  const oLat = input.origin.lat.toFixed(5);
  const oLng = input.origin.lng.toFixed(5);
  const dLat = input.destination.lat.toFixed(5);
  const dLng = input.destination.lng.toFixed(5);
  return `maps:leg:v1:${input.mode}:${oLat},${oLng}:${dLat},${dLng}`;
}

/** Wraps Google Routes API v2 with Redis caching and structured error handling. */
export class MapsService {
  constructor(
    private readonly apiKey: string | undefined,
    private readonly cache: CacheService,
    private readonly fetchFn: FetchLike = fetch,
  ) {}

  async computeLeg(input: MapsLegRequest): Promise<MapsLegResult> {
    const cacheKey = buildCacheKey(input);
    const cached = await this.cache.get<Omit<MapsLegResult, 'cached'>>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    if (!this.apiKey) {
      throw new AppError(
        'Google Maps API key is not configured on the server',
        503,
        'MAPS_NOT_CONFIGURED',
      );
    }

    let response: Response;
    try {
      response = await this.fetchFn(GOOGLE_ROUTES_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': this.apiKey,
          'X-Goog-FieldMask':
            'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
        },
        body: JSON.stringify({
          origin: {
            location: {
              latLng: {
                latitude: input.origin.lat,
                longitude: input.origin.lng,
              },
            },
          },
          destination: {
            location: {
              latLng: {
                latitude: input.destination.lat,
                longitude: input.destination.lng,
              },
            },
          },
          travelMode: TRAVEL_MODE_MAP[input.mode],
        }),
      });
    } catch {
      throw new AppError('Failed to reach Google Routes API', 502, 'MAPS_UPSTREAM_ERROR');
    }

    let payload: GoogleRoutesResponse | null = null;
    try {
      payload = (await response.json()) as GoogleRoutesResponse;
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const upstreamMessage =
        payload?.error?.message ?? `Google Routes API returned ${response.status}`;
      const statusCode = response.status === 429 ? 429 : 502;
      throw new AppError(upstreamMessage, statusCode, 'MAPS_API_ERROR');
    }

    const firstRoute = payload?.routes?.[0];
    if (!firstRoute) {
      throw new AppError(
        'No route found between the selected origin and destination',
        404,
        'ROUTE_NOT_FOUND',
      );
    }

    const distanceMeters = Math.max(0, Math.round(firstRoute.distanceMeters ?? 0));
    const durationSeconds = parseDurationSeconds(firstRoute.duration);

    const result: Omit<MapsLegResult, 'cached'> = {
      mode: input.mode,
      distanceMeters,
      distanceKm: Math.round((distanceMeters / 1000) * 100) / 100,
      durationSeconds,
      durationMin: Math.round((durationSeconds / 60) * 10) / 10,
      polyline: firstRoute.polyline?.encodedPolyline ?? '',
    };

    await this.cache.set(cacheKey, result, CACHE_TTL_SECONDS);

    return { ...result, cached: false };
  }
}
