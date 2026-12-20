import { apiRequest } from './api.ts';

export interface GeocodePlace {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<GeocodePlace[]> {
  const params = new URLSearchParams({ q: query });
  const response = await apiRequest<{ results: GeocodePlace[] }>(
    `/api/geocode/search?${params.toString()}`,
    { signal },
  );
  return response.results;
}

export async function reverseGeocode(
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<GeocodePlace> {
  const params = new URLSearchParams({ lat: String(lat), lon: String(lon) });
  const response = await apiRequest<{ place: GeocodePlace }>(
    `/api/geocode/reverse?${params.toString()}`,
    { signal },
  );
  return response.place;
}
