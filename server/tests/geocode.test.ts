import request from 'supertest';
import { createApp } from '../src/app.js';
import { InMemoryCacheService } from '../src/services/cache.service.js';
import { GeocodeService } from '../src/services/geocode.service.js';

describe('GET /api/geocode', () => {
  it('searches Photon within India, biases Maharashtra, and caches results', async () => {
    const cache = new InMemoryCacheService();
    const fetchMock = jest.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            features: [
              {
                geometry: { coordinates: [73.85, 18.52] },
                properties: {
                  countrycode: 'IN',
                  name: 'Pune',
                  city: 'Pune',
                  state: 'Maharashtra',
                  country: 'India',
                  osm_id: 123,
                  osm_type: 'R',
                },
              },
              {
                geometry: { coordinates: [85.32, 27.71] },
                properties: { countrycode: 'NP', name: 'Outside India' },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    );
    const cacheWrite = jest.spyOn(cache, 'set');
    const app = createApp({
      corsOrigins: [],
      geocodeService: new GeocodeService(cache, fetchMock),
    });

    const first = await request(app).get('/api/geocode/search').query({ q: ' pune ' });
    expect(first.status).toBe(200);
    expect(first.body.results).toEqual([
      {
        id: 'R:123',
        name: 'Pune',
        address: 'Pune, Maharashtra, India',
        lat: 18.52,
        lng: 73.85,
      },
    ]);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    const searchUrl = new URL(String(url));
    expect(searchUrl.hostname).toBe('photon.komoot.io');
    expect(searchUrl.searchParams.get('bbox')).toBe('68.1,6.5,97.4,35.7');
    expect(searchUrl.searchParams.get('lat')).toBe('19.7515');
    expect(searchUrl.searchParams.get('lon')).toBe('75.7139');
    expect(new Headers(init?.headers).get('user-agent')).toContain('Wayfare');
    expect(cacheWrite.mock.calls[0]?.[2]).toBe(60);

    const second = await request(app).get('/api/geocode/search').query({ q: 'PUNE' });
    expect(second.body.results).toEqual(first.body.results);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reverse-geocodes pins through Nominatim with a descriptive User-Agent', async () => {
    const fetchMock = jest.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            name: 'IIT Bombay',
            display_name: 'IIT Bombay, Powai, Mumbai, Maharashtra, India',
            address: { university: 'IIT Bombay', city: 'Mumbai', state: 'Maharashtra' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    );
    const app = createApp({
      corsOrigins: [],
      geocodeService: new GeocodeService(new InMemoryCacheService(), fetchMock),
    });

    const response = await request(app)
      .get('/api/geocode/reverse')
      .query({ lat: '19.1334', lon: '72.9133' });

    expect(response.status).toBe(200);
    expect(response.body.place).toEqual({
      id: 'reverse:19.13340,72.91330',
      name: 'IIT Bombay',
      address: 'IIT Bombay, Powai, Mumbai, Maharashtra, India',
      lat: 19.1334,
      lng: 72.9133,
    });
    expect(new URL(String(fetchMock.mock.calls[0]?.[0])).hostname).toBe(
      'nominatim.openstreetmap.org',
    );
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('user-agent')).toContain(
      'Wayfare',
    );
  });

  it('rejects short searches and invalid pin coordinates before contacting providers', async () => {
    const fetchMock = jest.fn<typeof fetch>();
    const app = createApp({
      corsOrigins: [],
      geocodeService: new GeocodeService(new InMemoryCacheService(), fetchMock),
    });

    const shortSearch = await request(app).get('/api/geocode/search').query({ q: 'x' });
    expect(shortSearch.status).toBe(400);

    const invalidPin = await request(app)
      .get('/api/geocode/reverse')
      .query({ lat: '91', lon: '72' });
    expect(invalidPin.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
