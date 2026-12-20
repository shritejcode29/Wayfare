import { AppError } from '../middleware/errorHandler.js';
import type { GeocodeReverseQuery, GeocodeSearchQuery } from '../schemas/geocode.schema.js';
import type { CacheService } from './cache.service.js';

export interface GeocodePlace {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    countrycode?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    locality?: string;
    city?: string;
    town?: string;
    village?: string;
    district?: string;
    county?: string;
    state?: string;
    postcode?: string;
    country?: string;
    osm_id?: number | string;
    osm_type?: string;
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

interface NominatimResponse {
  name?: string;
  display_name?: string;
  address?: Record<string, string | undefined>;
}

const PHOTON_SEARCH_ENDPOINT = 'https://photon.komoot.io/api/';
const NOMINATIM_REVERSE_ENDPOINT = 'https://nominatim.openstreetmap.org/reverse';
const INDIA_BOUNDS = '68.1,6.5,97.4,35.7';
const MAHARASHTRA_BIAS = { lat: '19.7515', lon: '75.7139' };
const USER_AGENT = 'Wayfare/0.1.0 (+https://github.com/shritejcode29/Wayfare)';
const SEARCH_CACHE_TTL_SECONDS = 60;
const REVERSE_CACHE_TTL_SECONDS = 3600;
const PROVIDER_INTERVAL_MS = { photon: 250, nominatim: 1000 } as const;

function firstValue(...values: Array<string | undefined>): string | undefined {
  return values.find((value) => typeof value === 'string' && value.trim())?.trim();
}

function photonAddress(properties: NonNullable<PhotonFeature['properties']>): string {
  const street = [properties.housenumber, properties.street].filter(Boolean).join(' ');
  const locality = firstValue(
    properties.city,
    properties.town,
    properties.village,
    properties.locality,
  );
  return [
    street,
    locality,
    properties.district,
    properties.state,
    properties.postcode,
    properties.country,
  ]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .filter((part, index, parts) => parts.indexOf(part) === index)
    .join(', ');
}

function photonPlace(feature: PhotonFeature): GeocodePlace | null {
  const properties = feature.properties;
  const coordinates = feature.geometry?.coordinates;
  if (
    !properties ||
    properties.countrycode?.toUpperCase() !== 'IN' ||
    !coordinates ||
    coordinates.length !== 2
  ) {
    return null;
  }

  const [lng, lat] = coordinates;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const street = [properties.housenumber, properties.street].filter(Boolean).join(' ');
  const name = firstValue(
    properties.name,
    street,
    properties.city,
    properties.town,
    properties.village,
    properties.locality,
  );
  if (!name) return null;

  return {
    id: `${properties.osm_type ?? 'osm'}:${properties.osm_id ?? `${lat},${lng}`}`,
    name,
    address: photonAddress(properties),
    lat,
    lng,
  };
}

function nominatimAddress(address: NominatimResponse['address']): string {
  const fields = address ?? {};
  return [
    fields.road,
    fields.suburb,
    fields.city_district,
    fields.city,
    fields.town,
    fields.village,
    fields.county,
    fields.state,
    fields.postcode,
    fields.country,
  ]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .filter((part, index, parts) => parts.indexOf(part) === index)
    .join(', ');
}

function nominatimPlace(
  payload: NominatimResponse,
  { lat, lon }: GeocodeReverseQuery,
): GeocodePlace {
  const address = payload.address ?? {};
  const name =
    firstValue(
      payload.name,
      address.amenity,
      address.building,
      address.tourism,
      address.shop,
      address.road,
      address.suburb,
      address.city,
      address.town,
      address.village,
      address.county,
    ) ?? 'Pinned place';

  return {
    id: `reverse:${lat.toFixed(5)},${lon.toFixed(5)}`,
    name,
    address: payload.display_name?.trim() || nominatimAddress(address),
    lat,
    lng: lon,
  };
}

export class GeocodeService {
  private readonly nextProviderRequestAt = { photon: 0, nominatim: 0 };

  constructor(
    private readonly cache: CacheService,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async search({ q }: GeocodeSearchQuery): Promise<GeocodePlace[]> {
    const query = q.trim().replace(/\s+/g, ' ');
    const cacheKey = `geocode:search:v1:${query.toLowerCase()}`;
    const cached = await this.cache.get<GeocodePlace[]>(cacheKey);
    if (cached) return cached;

    const url = new URL(PHOTON_SEARCH_ENDPOINT);
    url.searchParams.set('q', query);
    url.searchParams.set('limit', '8');
    url.searchParams.set('lang', 'en');
    url.searchParams.set('bbox', INDIA_BOUNDS);
    url.searchParams.set('lat', MAHARASHTRA_BIAS.lat);
    url.searchParams.set('lon', MAHARASHTRA_BIAS.lon);
    url.searchParams.set('zoom', '6');

    const payload = await this.fetchJson<PhotonResponse>(url, 'Photon place search', 'photon');
    const results = (payload.features ?? [])
      .map(photonPlace)
      .filter((place): place is GeocodePlace => place !== null);
    await this.cache.set(cacheKey, results, SEARCH_CACHE_TTL_SECONDS);
    return results;
  }

  async reverse({ lat, lon }: GeocodeReverseQuery): Promise<GeocodePlace> {
    const cacheKey = `geocode:reverse:v1:${lat.toFixed(5)},${lon.toFixed(5)}`;
    const cached = await this.cache.get<GeocodePlace>(cacheKey);
    if (cached) return cached;

    const url = new URL(NOMINATIM_REVERSE_ENDPOINT);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('lat', String(lat));
    url.searchParams.set('lon', String(lon));
    const payload = await this.fetchJson<NominatimResponse>(
      url,
      'Nominatim reverse lookup',
      'nominatim',
    );
    const formattedAddress = nominatimAddress(payload.address);
    if (!payload.display_name?.trim() && !payload.name?.trim() && !formattedAddress) {
      throw new AppError('No place details were found for this map pin', 404, 'PLACE_NOT_FOUND');
    }

    const place = nominatimPlace(payload, { lat, lon });
    await this.cache.set(cacheKey, place, REVERSE_CACHE_TTL_SECONDS);
    return place;
  }

  private async fetchJson<T>(
    url: URL,
    provider: string,
    providerKey: keyof typeof PROVIDER_INTERVAL_MS,
  ): Promise<T> {
    const now = Date.now();
    const nextAllowedAt = this.nextProviderRequestAt[providerKey];
    this.nextProviderRequestAt[providerKey] =
      Math.max(now, nextAllowedAt) + PROVIDER_INTERVAL_MS[providerKey];
    const delay = Math.max(0, nextAllowedAt - now);
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));

    let response: Response;
    try {
      response = await this.fetchFn(url, {
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'en',
          'User-Agent': USER_AGENT,
        },
      });
    } catch {
      throw new AppError(`Unable to reach ${provider}`, 502, 'GEOCODE_UPSTREAM_ERROR');
    }

    if (!response.ok) {
      const status = response.status === 429 ? 429 : 502;
      throw new AppError(
        `${provider} returned HTTP ${response.status}`,
        status,
        'GEOCODE_UPSTREAM_ERROR',
      );
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new AppError(`${provider} returned an invalid response`, 502, 'GEOCODE_UPSTREAM_ERROR');
    }
  }
}
