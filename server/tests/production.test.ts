import request from 'supertest';
import { createApp } from '../src/app.js';
import { InMemoryCacheService } from '../src/services/cache.service.js';
import type { FetchLike } from '../src/services/maps.service.js';
import { MapsService } from '../src/services/maps.service.js';

describe('Production security middleware', () => {
  it('sets security and request-id headers while omitting Express fingerprinting', async () => {
    const app = createApp({ corsOrigins: [] });
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-request-id']).toEqual(expect.any(String));
  });

  it('applies the configured API rate limit', async () => {
    const app = createApp({
      corsOrigins: [],
      apiRateLimit: { windowMs: 60_000, max: 1 },
    });

    expect((await request(app).get('/api/not-found')).status).toBe(404);
    const limited = await request(app).get('/api/not-found');
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('API_RATE_LIMITED');
  });

  it('sanitizes MongoDB operator keys before route validation', async () => {
    const fetch = jest.fn<FetchLike>();
    const app = createApp({
      corsOrigins: [],
      mapsService: new MapsService('test-key', new InMemoryCacheService(), fetch),
    });

    const response = await request(app)
      .post('/api/maps/leg')
      .send({
        origin: { $ne: null },
        destination: { lat: 19, lng: 72 },
        mode: 'driving',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(fetch).not.toHaveBeenCalled();
  });
});
