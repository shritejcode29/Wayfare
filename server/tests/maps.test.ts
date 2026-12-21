import request from 'supertest';
import { createApp } from '../src/app.js';
import { InMemoryCacheService } from '../src/services/cache.service.js';
import {
  type FetchLike,
  MapsService,
  OpenRouteServiceProvider,
} from '../src/services/maps.service.js';

function createMockFetch(payload: unknown, status = 200) {
  return jest.fn<FetchLike>(async () => {
    return new Response(JSON.stringify(payload), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
}

describe('OpenRouteService maps legs', () => {
  const sampleBody = {
    origin: { lat: 18.5204, lng: 73.8567, name: 'Pune' },
    destination: { lat: 19.1334, lng: 72.9133, name: 'IIT Bombay Main Gate' },
    mode: 'driving' as const,
  };

  it('calls ORS, returns leg metrics, and caches identical requests', async () => {
    const cache = new InMemoryCacheService();
    const fetchMock = createMockFetch({
      routes: [
        {
          summary: { distance: 152340, duration: 10800 },
          geometry: 'abc123polyline',
        },
      ],
    });
    const provider = new OpenRouteServiceProvider(
      'https://api.heigit.org',
      'test-ors-key',
      cache,
      fetchMock,
    );
    const app = createApp({
      corsOrigins: ['http://localhost:5173'],
      mapsService: new MapsService(provider, cache),
    });

    const first = await request(app).post('/api/maps/leg').send(sampleBody);
    expect(first.status).toBe(200);
    expect(first.body.leg.distanceKm).toBe(152.34);
    expect(first.body.leg.durationMin).toBe(180);
    expect(first.body.leg.polyline).toBe('abc123polyline');
    expect(first.body.leg.cached).toBe(false);

    const requestInit = fetchMock.mock.calls[0]?.[1];
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://api.heigit.org/openrouteservice/v2/directions/driving-car',
    );
    expect(requestInit?.headers).toMatchObject({ Authorization: 'Bearer test-ors-key' });
    expect(JSON.parse(String(requestInit?.body)).coordinates).toEqual([
      [73.8567, 18.5204],
      [72.9133, 19.1334],
    ]);

    const second = await request(app).post('/api/maps/leg').send(sampleBody);
    expect(second.body.leg.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('supports walking legs', async () => {
    const fetchMock = createMockFetch({
      routes: [{ summary: { distance: 2400, duration: 1800 }, geometry: 'walkpoly' }],
    });
    const cache = new InMemoryCacheService();
    const provider = new OpenRouteServiceProvider(
      'https://api.heigit.org',
      'test-ors-key',
      cache,
      fetchMock,
    );
    const app = createApp({
      corsOrigins: ['http://localhost:5173'],
      mapsService: new MapsService(provider, cache),
    });
    const response = await request(app)
      .post('/api/maps/leg')
      .send({ ...sampleBody, mode: 'walking' });
    expect(response.status).toBe(200);
    expect(response.body.leg.distanceKm).toBe(2.4);
  });

  it('returns clean missing-key and upstream errors', async () => {
    const cache = new InMemoryCacheService();
    const missingKeyApp = createApp({
      corsOrigins: ['http://localhost:5173'],
      mapsService: new MapsService(
        new OpenRouteServiceProvider(
          'https://api.heigit.org',
          undefined,
          cache,
          createMockFetch({}),
        ),
        cache,
      ),
    });
    const missingKey = await request(missingKeyApp).post('/api/maps/leg').send(sampleBody);
    expect(missingKey.status).toBe(503);
    expect(missingKey.body.error.code).toBe('ROUTING_NOT_CONFIGURED');

    const upstreamApp = createApp({
      corsOrigins: ['http://localhost:5173'],
      mapsService: new MapsService(
        new OpenRouteServiceProvider(
          'https://api.heigit.org',
          'test',
          cache,
          createMockFetch({ error: { message: 'Invalid key' } }, 403),
        ),
        cache,
      ),
    });
    const upstream = await request(upstreamApp).post('/api/maps/leg').send(sampleBody);
    expect(upstream.status).toBe(502);
    expect(upstream.body.error.code).toBe('ROUTING_INVALID_KEY');
    expect(upstream.body.error.message).toBe(
      'OpenRouteService key invalid. Check ORS_API_KEY in server/.env.',
    );
  });

  it('returns a clear rate-limit message from ORS', async () => {
    const cache = new InMemoryCacheService();
    const app = createApp({
      corsOrigins: ['http://localhost:5173'],
      mapsService: new MapsService(
        new OpenRouteServiceProvider(
          'https://api.heigit.org',
          'test',
          cache,
          createMockFetch({ error: { message: 'Daily limit exceeded' } }, 429),
        ),
        cache,
      ),
    });

    const response = await request(app).post('/api/maps/leg').send(sampleBody);
    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe('ROUTING_RATE_LIMITED');
    expect(response.body.error.message).toMatch(/rate limit reached/i);
  });

  it('returns a clear timeout message from ORS', async () => {
    const cache = new InMemoryCacheService();
    const fetchMock = jest.fn<FetchLike>(async () => {
      throw new DOMException('Request aborted', 'AbortError');
    });
    const app = createApp({
      corsOrigins: ['http://localhost:5173'],
      mapsService: new MapsService(
        new OpenRouteServiceProvider('https://api.heigit.org', 'test', cache, fetchMock),
        cache,
      ),
    });

    const response = await request(app).post('/api/maps/leg').send(sampleBody);
    expect(response.status).toBe(504);
    expect(response.body.error.code).toBe('ROUTING_TIMEOUT');
    expect(response.body.error.message).toMatch(/timed out/i);
  });
});
