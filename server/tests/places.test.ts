import request from 'supertest';
import { createApp } from '../src/app.js';
import { InMemoryCacheService } from '../src/services/cache.service.js';
import type { FetchLike } from '../src/services/maps.service.js';
import { PlacesService } from '../src/services/places.service.js';
import { decodePolyline, encodePolyline } from '../src/utils/polyline.js';

describe('Step 7: Polyline utils, PlacesService, and GET /api/places/along-route', () => {
  const sampleRoutePoints = [
    { lat: 18.5204, lng: 73.8567 }, // Pune
    { lat: 19.2183, lng: 72.9781 }, // Thane
    { lat: 19.1197, lng: 72.9051 }, // Powai
    { lat: 19.1334, lng: 72.9133 }, // IIT Bombay
  ];
  const encodedPolyline = encodePolyline(sampleRoutePoints);

  it('encodes and decodes Google polylines accurately', () => {
    const decoded = decodePolyline(encodedPolyline);
    expect(decoded).toHaveLength(sampleRoutePoints.length);
    expect(decoded[0].lat).toBeCloseTo(18.5204, 4);
    expect(decoded[0].lng).toBeCloseTo(73.8567, 4);
    expect(decoded[3].lat).toBeCloseTo(19.1334, 4);
    expect(decoded[3].lng).toBeCloseTo(72.9133, 4);
  });

  it('samples corridor points, deduplicates, classifies categories, ranks by rating+distance, and caches', async () => {
    const cache = new InMemoryCacheService();
    const cacheWrite = jest.spyOn(cache, 'set');
    let callCount = 0;

    const mockFetch = jest.fn<FetchLike>(async () => {
      callCount++;
      // Return overlapping duplicate Powai Lake across sample calls plus distinct stops
      return new Response(
        JSON.stringify({
          places: [
            {
              id: 'place-powai-lake',
              displayName: { text: 'Powai Lake' },
              formattedAddress: 'Powai, Mumbai',
              location: { latitude: 19.1269, longitude: 72.9046 },
              rating: 4.6,
              types: ['natural_feature', 'tourist_attraction'],
              primaryType: 'natural_feature',
            },
            {
              id: 'place-cafe',
              displayName: { text: 'Hiranandani Espresso Bar' },
              formattedAddress: 'Powai Plaza, Mumbai',
              location: { latitude: 19.1195, longitude: 72.911 },
              rating: 4.4,
              types: ['cafe', 'restaurant'],
              primaryType: 'cafe',
            },
            {
              id: 'place-far-low',
              displayName: { text: 'Far Landmark' },
              formattedAddress: 'Far away',
              location: { latitude: 19.19, longitude: 72.81 },
              rating: 3.4,
              types: ['tourist_attraction'],
              primaryType: 'tourist_attraction',
            },
            {
              id: 'place-hill',
              displayName: { text: 'Sameer Hill Viewpoint' },
              formattedAddress: 'IIT Bombay, Powai',
              location: { latitude: 19.1319, longitude: 72.915 },
              rating: 4.8,
              types: ['park', 'scenic_spot'],
              primaryType: 'scenic_spot',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const placesService = new PlacesService('test-maps-key', cache, mockFetch);
    const app = createApp({ corsOrigins: ['http://localhost:5173'], placesService });

    const first = await request(app)
      .get('/api/places/along-route')
      .query({ polyline: encodedPolyline, radiusMeters: 3500, limit: 10 });

    expect(first.status).toBe(200);
    expect(first.body.cached).toBe(false);
    expect(first.body.sampledPointsCount).toBe(4);
    expect(callCount).toBe(4);
    expect(cacheWrite.mock.calls[0]?.[2]).toBe(300);

    // Deduplicated to 4 unique places despite 4 sample queries returning overlaps
    expect(first.body.places).toHaveLength(4);
    const categories = first.body.places.map((p: { category: string }) => p.category);
    expect(categories).toContain('lake');
    expect(categories).toContain('viewpoint');
    expect(categories).toContain('food');
    expect(categories).toContain('landmark');

    // Highest rating + closest to route ranks first; far low-rated place ranks last
    expect(first.body.places[0].name).toBe('Sameer Hill Viewpoint');
    expect(first.body.places[first.body.places.length - 1].name).toBe('Far Landmark');

    // Second request hits Redis/cache with zero additional Google Places calls
    const second = await request(app)
      .get('/api/places/along-route')
      .query({ polyline: encodedPolyline, radiusMeters: 3500, limit: 10 });

    expect(second.status).toBe(200);
    expect(second.body.cached).toBe(true);
    expect(callCount).toBe(4);
  });

  it('validates query params and handles missing key or upstream errors', async () => {
    const noKeyApp = createApp({
      corsOrigins: ['http://localhost:5173'],
      placesService: new PlacesService(undefined, new InMemoryCacheService(), jest.fn()),
    });

    const badQuery = await request(noKeyApp).get('/api/places/along-route');
    expect(badQuery.status).toBe(400);
    expect(badQuery.body.error.code).toBe('VALIDATION_ERROR');

    const noKeyRes = await request(noKeyApp)
      .get('/api/places/along-route')
      .query({ polyline: encodedPolyline });
    expect(noKeyRes.status).toBe(503);
    expect(noKeyRes.body.error.code).toBe('PLACES_NOT_CONFIGURED');

    const upstreamFailApp = createApp({
      corsOrigins: ['http://localhost:5173'],
      placesService: new PlacesService(
        'test-key',
        new InMemoryCacheService(),
        jest.fn<FetchLike>(async () => new Response('Server error', { status: 500 })),
      ),
    });

    const failRes = await request(upstreamFailApp)
      .get('/api/places/along-route')
      .query({ polyline: encodedPolyline });
    expect(failRes.status).toBe(502);
    expect(failRes.body.error.code).toBe('PLACES_API_ERROR');
  });
});
