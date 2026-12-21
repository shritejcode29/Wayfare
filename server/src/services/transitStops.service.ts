import { AppError } from '../middleware/errorHandler.js';
import type { IPlace, TransportMode } from '../types/domain.js';
import type { CacheService } from './cache.service.js';
import type { FetchLike } from './maps.service.js';
import { haversineKm } from './hubGraph.service.js';

export interface TransitStop {
  place: IPlace;
  modes: TransportMode[];
  distanceKm: number;
}

export interface TransitStopProvider {
  findNearbyStops(point: Pick<IPlace, 'lat' | 'lng'>): Promise<TransitStop[]>;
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

const CACHE_TTL_SECONDS = 3600;
const SEARCH_RADIUS_METERS = 8000;
const USER_AGENT = 'Wayfare/0.1.0 (+https://github.com/shritejcode29/Wayfare)';

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
  );
}

function stopModes(tags: Record<string, string | undefined>): TransportMode[] {
  const modes = new Set<TransportMode>();
  if (tags.railway === 'station' || tags.railway === 'halt') modes.add('train');
  if (tags.station === 'subway' || tags.subway === 'yes') modes.add('metro');
  if (
    tags.amenity === 'bus_station' ||
    tags.highway === 'bus_stop' ||
    tags.public_transport === 'platform'
  ) {
    modes.add('bus');
  }
  if (tags.public_transport === 'station' && modes.size === 0) {
    modes.add('train');
    modes.add('bus');
  }
  return [...modes];
}

export class OverpassTransitStopProvider implements TransitStopProvider {
  constructor(
    private readonly baseUrl: string,
    private readonly cache: CacheService,
    private readonly fetchFn: FetchLike = fetch,
  ) {}

  async findNearbyStops(point: Pick<IPlace, 'lat' | 'lng'>): Promise<TransitStop[]> {
    const cacheKey = `osm:transit-stops:v1:${point.lat.toFixed(3)},${point.lng.toFixed(3)}`;
    const cached = await this.cache.get<TransitStop[]>(cacheKey);
    if (cached) return cached;

    const { lat, lng } = point;
    const query = `
      [out:json][timeout:12];
      (
        nwr(around:${SEARCH_RADIUS_METERS},${lat},${lng})["railway"~"^(station|halt)$"];
        nwr(around:${SEARCH_RADIUS_METERS},${lat},${lng})["amenity"="bus_station"];
        nwr(around:${SEARCH_RADIUS_METERS},${lat},${lng})["highway"="bus_stop"];
        nwr(around:${SEARCH_RADIUS_METERS},${lat},${lng})["public_transport"="station"];
        nwr(around:${SEARCH_RADIUS_METERS},${lat},${lng})["public_transport"="platform"];
      );
      out center tags 40;
    `;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let response: Response;
    try {
      response = await this.fetchFn(this.baseUrl, {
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
        throw new AppError('OpenStreetMap transit lookup timed out', 504, 'OSM_TRANSIT_TIMEOUT');
      }
      throw new AppError(
        'Failed to reach OpenStreetMap transit data',
        502,
        'OSM_TRANSIT_UPSTREAM_ERROR',
      );
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      throw new AppError(
        `OpenStreetMap transit lookup returned HTTP ${response.status}`,
        response.status === 429 ? 429 : 502,
        'OSM_TRANSIT_UPSTREAM_ERROR',
      );
    }

    let payload: OverpassResponse;
    try {
      payload = (await response.json()) as OverpassResponse;
    } catch {
      throw new AppError(
        'OpenStreetMap returned an invalid transit response',
        502,
        'OSM_TRANSIT_UPSTREAM_ERROR',
      );
    }

    const unique = new Map<string, TransitStop>();
    for (const element of payload.elements ?? []) {
      const tags = element.tags ?? {};
      const latValue = element.lat ?? element.center?.lat;
      const lngValue = element.lon ?? element.center?.lon;
      const modes = stopModes(tags);
      if (latValue === undefined || lngValue === undefined || modes.length === 0) continue;

      const place: IPlace = {
        name: tags.name?.trim() || `${modes[0]} stop`,
        lat: latValue,
        lng: lngValue,
        category: 'transit',
      };
      unique.set(`${element.type}:${element.id}`, {
        place,
        modes,
        distanceKm: haversineKm(point, place),
      });
    }

    const stops = [...unique.values()].sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 20);
    await this.cache.set(cacheKey, stops, CACHE_TTL_SECONDS);
    return stops;
  }
}
