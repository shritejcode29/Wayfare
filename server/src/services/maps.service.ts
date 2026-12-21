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

export interface RoutingLegRequest {
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  mode: 'driving' | 'walking';
}

export interface RoutingLegResult {
  distanceMeters: number;
  distanceKm: number;
  durationSeconds: number;
  durationMin: number;
  polyline: string;
  cached: boolean;
}

export interface RoutingProvider {
  getDrivingLeg(request: Omit<RoutingLegRequest, 'mode'>): Promise<RoutingLegResult>;
  getWalkingLeg(request: Omit<RoutingLegRequest, 'mode'>): Promise<RoutingLegResult>;
}

export type FetchLike = typeof fetch;

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
  );
}

interface OrsRouteResponse {
  routes?: Array<{
    summary?: { distance?: number; duration?: number };
    geometry?: string | { coordinates?: Array<[number, number]> };
  }>;
  error?: { message?: string };
  metadata?: { error_message?: string };
}

function encodePolyline(points: Array<[number, number]>): string {
  let prevLat = 0;
  let prevLng = 0;
  let encoded = '';
  const encodeValue = (value: number) => {
    let signed = value < 0 ? ~(value << 1) : value << 1;
    while (signed >= 0x20) {
      encoded += String.fromCharCode((0x20 | (signed & 0x1f)) + 63);
      signed >>= 5;
    }
    encoded += String.fromCharCode(signed + 63);
  };

  for (const [lng, lat] of points) {
    const latValue = Math.round(lat * 1e5);
    const lngValue = Math.round(lng * 1e5);
    encodeValue(latValue - prevLat);
    encodeValue(lngValue - prevLng);
    prevLat = latValue;
    prevLng = lngValue;
  }
  return encoded;
}

export class OpenRouteServiceProvider implements RoutingProvider {
  private readonly timeoutMs = 15000;
  private readonly cacheTtlSeconds = 900;

  constructor(
    private readonly baseUrl: string | undefined,
    private readonly apiKey: string | undefined,
    private readonly cache: CacheService,
    private readonly fetchFn: FetchLike = fetch,
  ) {}

  getDrivingLeg(request: Omit<RoutingLegRequest, 'mode'>): Promise<RoutingLegResult> {
    return this.computeLeg(request, 'driving');
  }

  getWalkingLeg(request: Omit<RoutingLegRequest, 'mode'>): Promise<RoutingLegResult> {
    return this.computeLeg(request, 'walking');
  }

  private buildCacheKey(request: Omit<RoutingLegRequest, 'mode'>, mode: 'driving' | 'walking') {
    return `ors:leg:v1:${mode}:${request.origin.lat.toFixed(5)},${request.origin.lng.toFixed(5)}:${request.destination.lat.toFixed(5)},${request.destination.lng.toFixed(5)}`;
  }

  private async computeLeg(
    request: Omit<RoutingLegRequest, 'mode'>,
    mode: 'driving' | 'walking',
  ): Promise<RoutingLegResult> {
    const cacheKey = this.buildCacheKey(request, mode);
    const cached = await this.cache.get<Omit<RoutingLegResult, 'cached'>>(cacheKey);
    if (cached) return { ...cached, cached: true };

    if (!this.baseUrl) {
      throw new AppError(
        'ORS_BASE_URL is not configured. Set it in server/.env.',
        503,
        'ROUTING_NOT_CONFIGURED',
      );
    }
    if (!this.apiKey) {
      throw new AppError(
        'ORS_API_KEY is missing. Set it in server/.env to calculate OpenRouteService legs.',
        503,
        'ROUTING_NOT_CONFIGURED',
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;
    try {
      const profile = mode === 'driving' ? 'driving-car' : 'foot-walking';
      response = await this.fetchFn(
        `${this.baseUrl.replace(/\/+$/, '')}/openrouteservice/v2/directions/${profile}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`,
            'User-Agent': 'Wayfare/1.0 (OpenStreetMap trip planner)',
          },
          body: JSON.stringify({
            coordinates: [
              [request.origin.lng, request.origin.lat],
              [request.destination.lng, request.destination.lat],
            ],
          }),
          signal: controller.signal,
        },
      );
    } catch (error) {
      if (isAbortError(error)) {
        throw new AppError(
          'OpenRouteService timed out while calculating the leg',
          504,
          'ROUTING_TIMEOUT',
        );
      }
      throw new AppError('Failed to reach OpenRouteService', 502, 'ROUTING_UPSTREAM_ERROR');
    } finally {
      clearTimeout(timer);
    }

    let payload: OrsRouteResponse | null = null;
    try {
      payload = (await response.json()) as OrsRouteResponse;
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const message =
        payload?.error?.message ??
        payload?.metadata?.error_message ??
        `OpenRouteService returned ${response.status}`;
      if (
        response.status === 401 ||
        response.status === 403 ||
        /invalid.{0,20}(key|token)|(?:key|token).{0,20}invalid|unauthori[sz]ed/i.test(message)
      ) {
        throw new AppError(
          'OpenRouteService key invalid. Check ORS_API_KEY in server/.env.',
          502,
          'ROUTING_INVALID_KEY',
        );
      }
      if (response.status === 429) {
        throw new AppError(
          'OpenRouteService rate limit reached. Try again shortly.',
          429,
          'ROUTING_RATE_LIMITED',
        );
      }
      throw new AppError(
        `OpenRouteService could not calculate this route: ${message}`,
        502,
        'ROUTING_API_ERROR',
      );
    }

    const route = payload?.routes?.[0];
    if (!route) {
      throw new AppError(
        'No route found between the selected origin and destination',
        404,
        'ROUTE_NOT_FOUND',
      );
    }

    const distanceMeters = Math.max(0, Math.round(route.summary?.distance ?? 0));
    const durationSeconds = Math.max(0, Math.round(route.summary?.duration ?? 0));
    let polyline = '';
    if (typeof route.geometry === 'string') {
      polyline = route.geometry;
    } else if (route.geometry?.coordinates) {
      polyline = encodePolyline(route.geometry.coordinates);
    }

    const result: Omit<RoutingLegResult, 'cached'> = {
      distanceMeters,
      distanceKm: Math.round((distanceMeters / 1000) * 100) / 100,
      durationSeconds,
      durationMin: durationSeconds > 0 ? Math.round((durationSeconds / 60) * 10) / 10 : 0,
      polyline,
    };
    await this.cache.set(cacheKey, result, this.cacheTtlSeconds);
    return { ...result, cached: false };
  }
}

export function buildCacheKey(input: MapsLegRequest): string {
  return `maps:leg:v1:${input.mode}:${input.origin.lat.toFixed(5)},${input.origin.lng.toFixed(5)}:${input.destination.lat.toFixed(5)},${input.destination.lng.toFixed(5)}`;
}

export class MapsService {
  constructor(
    private readonly routingProvider: RoutingProvider | undefined,
    private readonly cache: CacheService,
  ) {}

  async computeLeg(input: MapsLegRequest): Promise<MapsLegResult> {
    if (!this.routingProvider) {
      throw new AppError(
        'ORS_BASE_URL and ORS_API_KEY must be configured for routing',
        503,
        'ROUTING_NOT_CONFIGURED',
      );
    }
    const cacheKey = buildCacheKey(input);
    const cached = await this.cache.get<Omit<MapsLegResult, 'cached'>>(cacheKey);
    if (cached) return { ...cached, cached: true };

    const result =
      input.mode === 'driving'
        ? await this.routingProvider.getDrivingLeg({
            origin: input.origin,
            destination: input.destination,
          })
        : input.mode === 'walking'
          ? await this.routingProvider.getWalkingLeg({
              origin: input.origin,
              destination: input.destination,
            })
          : null;

    if (!result) {
      throw new AppError(
        'Transit legs come from Wayfare timetable data',
        501,
        'TRANSIT_PROVIDER_NOT_CONFIGURED',
      );
    }
    const mapsResult: Omit<MapsLegResult, 'cached'> = {
      mode: input.mode,
      distanceMeters: result.distanceMeters,
      distanceKm: result.distanceKm,
      durationSeconds: result.durationSeconds,
      durationMin: result.durationMin,
      polyline: result.polyline,
    };
    await this.cache.set(cacheKey, mapsResult, 900);
    return { ...mapsResult, cached: false };
  }
}
