import request from 'supertest';
import { createApp } from '../src/app.js';
import { InMemoryCacheService } from '../src/services/cache.service.js';
import { type FetchLike, MapsService } from '../src/services/maps.service.js';

function createMockFetch(payload: unknown, status = 200) {
  return jest.fn<FetchLike>(async () => {
    return new Response(JSON.stringify(payload), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
}

describe('Step 4: Maps service and POST /api/maps/leg', () => {
  const sampleBody = {
    origin: { lat: 18.5204, lng: 73.8567, name: 'Pune' },
    destination: { lat: 19.1334, lng: 72.9133, name: 'IIT Bombay Main Gate' },
    mode: 'driving' as const,
  };

  it('calls Google Routes API, maps travel modes, and serves subsequent identical requests from cache', async () => {
    const cache = new InMemoryCacheService();
    const cacheWrite = jest.spyOn(cache, 'set');
    const fetchMock = createMockFetch({
      routes: [
        {
          distanceMeters: 152340,
          duration: '10800s',
          polyline: { encodedPolyline: 'abc123polyline' },
        },
      ],
    });

    const mapsService = new MapsService('test-maps-key', cache, fetchMock);
    const app = createApp({ corsOrigins: ['http://localhost:5173'], mapsService });

    const first = await request(app).post('/api/maps/leg').send(sampleBody);
    expect(first.status).toBe(200);
    expect(first.body.leg).toEqual({
      mode: 'driving',
      distanceMeters: 152340,
      distanceKm: 152.34,
      durationSeconds: 10800,
      durationMin: 180,
      polyline: 'abc123polyline',
      cached: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cacheWrite.mock.calls[0]?.[2]).toBe(900);

    const requestInit = fetchMock.mock.calls[0]?.[1];
    expect(JSON.parse(String(requestInit?.body)).travelMode).toBe('DRIVE');

    const second = await request(app).post('/api/maps/leg').send(sampleBody);
    expect(second.status).toBe(200);
    expect(second.body.leg.cached).toBe(true);
    expect(second.body.leg.polyline).toBe('abc123polyline');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('maps walking and transit modes properly', async () => {
    const cache = new InMemoryCacheService();
    const fetchMock = createMockFetch({
      routes: [
        { distanceMeters: 2400, duration: '1800s', polyline: { encodedPolyline: 'walkpoly' } },
      ],
    });
    const mapsService = new MapsService('test-maps-key', cache, fetchMock);
    const app = createApp({ corsOrigins: ['http://localhost:5173'], mapsService });

    const walkRes = await request(app)
      .post('/api/maps/leg')
      .send({ ...sampleBody, mode: 'walking' });
    expect(walkRes.status).toBe(200);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)).travelMode).toBe('WALK');

    const transitRes = await request(app)
      .post('/api/maps/leg')
      .send({ ...sampleBody, mode: 'transit' });
    expect(transitRes.status).toBe(200);
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)).travelMode).toBe('TRANSIT');
  });

  it('validates coordinates and travel mode with Zod', async () => {
    const mapsService = new MapsService(
      'test-maps-key',
      new InMemoryCacheService(),
      createMockFetch({}),
    );
    const app = createApp({ corsOrigins: ['http://localhost:5173'], mapsService });

    const res = await request(app)
      .post('/api/maps/leg')
      .send({
        origin: { lat: 120, lng: 73.85 },
        destination: { lat: 19.13, lng: 72.91 },
        mode: 'teleport',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 503 when GOOGLE_MAPS_API_KEY is missing, 404 when no routes found, and 502 on upstream error', async () => {
    const noKeyApp = createApp({
      corsOrigins: ['http://localhost:5173'],
      mapsService: new MapsService(undefined, new InMemoryCacheService(), createMockFetch({})),
    });
    const noKeyRes = await request(noKeyApp).post('/api/maps/leg').send(sampleBody);
    expect(noKeyRes.status).toBe(503);
    expect(noKeyRes.body.error.code).toBe('MAPS_NOT_CONFIGURED');

    const emptyApp = createApp({
      corsOrigins: ['http://localhost:5173'],
      mapsService: new MapsService(
        'key',
        new InMemoryCacheService(),
        createMockFetch({ routes: [] }),
      ),
    });
    const emptyRes = await request(emptyApp).post('/api/maps/leg').send(sampleBody);
    expect(emptyRes.status).toBe(404);
    expect(emptyRes.body.error.code).toBe('ROUTE_NOT_FOUND');

    const errorApp = createApp({
      corsOrigins: ['http://localhost:5173'],
      mapsService: new MapsService(
        'key',
        new InMemoryCacheService(),
        createMockFetch({ error: { message: 'API key invalid' } }, 403),
      ),
    });
    const errorRes = await request(errorApp).post('/api/maps/leg').send(sampleBody);
    expect(errorRes.status).toBe(502);
    expect(errorRes.body.error.code).toBe('MAPS_API_ERROR');
  });
});
