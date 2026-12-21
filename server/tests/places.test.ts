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

  it('encodes and decodes route polylines accurately', () => {
    const decoded = decodePolyline(encodedPolyline);
    expect(decoded).toHaveLength(sampleRoutePoints.length);
    expect(decoded[0].lat).toBeCloseTo(18.5204, 4);
    expect(decoded[0].lng).toBeCloseTo(73.8567, 4);
    expect(decoded[3].lat).toBeCloseTo(19.1334, 4);
    expect(decoded[3].lng).toBeCloseTo(72.9133, 4);
  });

  it('samples corridor points, deduplicates, classifies categories, ranks by distance, and caches', async () => {
    const cache = new InMemoryCacheService();
    const cacheWrite = jest.spyOn(cache, 'set');
    let callCount = 0;

    const mockFetch = jest.fn<FetchLike>(async () => {
      callCount++;
      // Return overlapping OSM elements across sample calls.
      return new Response(
        JSON.stringify({
          elements: [
            {
              type: 'way',
              id: 100,
              center: { lat: 19.1269, lon: 72.9046 },
              tags: { name: 'Powai Lake', natural: 'water', water: 'lake' },
            },
            {
              type: 'node',
              id: 101,
              lat: 19.1195,
              lon: 72.911,
              tags: { name: 'Hiranandani Espresso Bar', amenity: 'cafe' },
            },
            {
              type: 'node',
              id: 102,
              lat: 19.19,
              lon: 72.81,
              tags: { name: 'Far Landmark', tourism: 'attraction' },
            },
            {
              type: 'way',
              id: 103,
              center: { lat: 19.1319, lon: 72.915 },
              tags: { name: 'Sameer Hill Viewpoint', leisure: 'park' },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const placesService = new PlacesService('https://overpass.test/api', cache, mockFetch);
    const app = createApp({ corsOrigins: ['http://localhost:5173'], placesService });

    const first = await request(app)
      .get('/api/places/along-route')
      .query({ polyline: encodedPolyline, radiusMeters: 3500, limit: 10 });

    expect(first.status).toBe(200);
    expect(first.body.cached).toBe(false);
    expect(first.body.sampledPointsCount).toBe(4);
    expect(callCount).toBe(4);
    expect(cacheWrite.mock.calls[0]?.[2]).toBe(300);

    // Deduplicated to four unique OSM elements despite overlapping sample responses.
    expect(first.body.places).toHaveLength(4);
    const categories = first.body.places.map((p: { category: string }) => p.category);
    expect(categories).toContain('lake');
    expect(categories).toContain('viewpoint');
    expect(categories).toContain('food');
    expect(categories).toContain('landmark');

    // Places closer to the route rank first.
    expect(first.body.places[0].name).toBe('Sameer Hill Viewpoint');
    expect(first.body.places[first.body.places.length - 1].name).toBe('Far Landmark');

    // Second request uses cache without another Overpass request.
    const second = await request(app)
      .get('/api/places/along-route')
      .query({ polyline: encodedPolyline, radiusMeters: 3500, limit: 10 });

    expect(second.status).toBe(200);
    expect(second.body.cached).toBe(true);
    expect(callCount).toBe(4);
  });

  it('validates query params and reports upstream errors', async () => {
    const app = createApp({
      corsOrigins: ['http://localhost:5173'],
      placesService: new PlacesService(
        'https://overpass.test/api',
        new InMemoryCacheService(),
        jest.fn<FetchLike>(async () => new Response('Server error', { status: 500 })),
      ),
    });

    const badQuery = await request(app).get('/api/places/along-route');
    expect(badQuery.status).toBe(400);
    expect(badQuery.body.error.code).toBe('VALIDATION_ERROR');

    const failRes = await request(app)
      .get('/api/places/along-route')
      .query({ polyline: encodedPolyline });
    expect(failRes.status).toBe(502);
    expect(failRes.body.error.code).toBe('OSM_PLACES_UPSTREAM_ERROR');
  });
});
