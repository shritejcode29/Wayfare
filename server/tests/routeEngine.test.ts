import { DEFAULT_FARE_CONFIGS } from '../src/scripts/seedData.js';
import { buildFareConfigMap } from '../src/services/fareEngine.service.js';
import type { RoutingProvider, RoutingLegResult } from '../src/services/maps.service.js';
import { RouteEngineService } from '../src/services/routeEngine.service.js';
import type { TransitStopProvider } from '../src/services/transitStops.service.js';
import type { TimetableSearchProvider } from '../src/services/timetable.service.js';

function mockProvider(distanceKm = 10): RoutingProvider {
  const result = (
    _origin: { lat: number; lng: number },
    _destination: { lat: number; lng: number },
  ) =>
    ({
      distanceMeters: Math.round(distanceKm * 1000),
      distanceKm,
      durationSeconds: 3600,
      durationMin: 60,
      polyline: 'mock-provider-polyline',
      cached: false,
    }) as RoutingLegResult;
  return {
    getDrivingLeg: jest.fn(async ({ origin, destination }) => result(origin, destination)),
    getWalkingLeg: jest.fn(async ({ origin, destination }) => result(origin, destination)),
  };
}

function mockTransitStops(): TransitStopProvider {
  return {
    findNearbyStops: jest.fn(async (point) => [
      {
        place: {
          name: 'OSM transit stop',
          lat: point.lat + 0.01,
          lng: point.lng + 0.01,
          category: 'transit',
        },
        modes: ['train', 'bus'],
        distanceKm: 1,
      },
    ]),
  };
}

describe('Maharashtra route engine', () => {
  const fareMap = buildFareConfigMap(DEFAULT_FARE_CONFIGS);

  it('builds a city trip and ends exactly at the pinned destination', async () => {
    const engine = new RouteEngineService(fareMap, mockProvider(5));
    const result = await engine.searchRoutes({
      from: { name: 'Shivajinagar, Pune', lat: 18.5308, lng: 73.8475, category: 'origin' },
      to: { name: 'FC Road, Pune', lat: 18.5208, lng: 73.8412, category: 'destination' },
      date: new Date('2027-01-12'),
      departureTime: '08:00',
      travellers: 1,
      budget: 500,
    });

    expect(result.routes.length).toBeGreaterThan(0);
    for (const route of result.routes) {
      expect(route.legs.at(-1)?.toPlace.name).toBe('FC Road, Pune');
      expect(route.legs.at(-1)?.toPlace.lat).toBe(18.5208);
      expect(route.legs.at(-1)?.toPlace.lng).toBe(73.8412);
      expect(route.fareLabel).toBe('approx.');
    }
  });

  it('routes Pune to Nashik with provider and estimated alternatives', async () => {
    const engine = new RouteEngineService(fareMap, mockProvider(210), mockTransitStops());
    const result = await engine.searchRoutes({
      from: { name: 'Pune', lat: 18.5204, lng: 73.8567, category: 'origin' },
      to: { name: 'Nashik', lat: 19.9975, lng: 73.7898, category: 'destination' },
      date: new Date('2027-01-12'),
      departureTime: '08:00',
      travellers: 2,
      budget: 1500,
    });
    expect(result.routes.length).toBeGreaterThan(0);
    expect(result.routes.some((route) => route.legs.some((leg) => leg.mode === 'train'))).toBe(
      true,
    );
    expect(
      result.routes.some((route) => route.legs.some((leg) => leg.dataConfidence === 'provider')),
    ).toBe(true);
  });

  it('routes Mumbai to Nagpur with a final exact-destination leg', async () => {
    const engine = new RouteEngineService(fareMap, mockProvider(820), mockTransitStops());
    const result = await engine.searchRoutes({
      from: { name: 'Mumbai', lat: 19.076, lng: 72.8777, category: 'origin' },
      to: { name: 'Nagpur', lat: 21.1458, lng: 79.0882, category: 'destination' },
      date: new Date('2027-01-12'),
      departureTime: '08:00',
      travellers: 1,
      budget: 3000,
    });
    expect(result.routes.length).toBeGreaterThan(0);
    expect(result.routes.some((route) => route.legs.some((leg) => leg.mode === 'train'))).toBe(
      true,
    );
    for (const route of result.routes) {
      expect(route.legs.at(-1)?.toPlace).toMatchObject({ lat: 21.1458, lng: 79.0882 });
    }
  });

  it('uses verified timetable departures as scheduled and retains estimated-only fallback', async () => {
    const origin = { name: 'Pune', lat: 18.5204, lng: 73.8567, category: 'origin' as const };
    const destination = {
      name: 'Nashik',
      lat: 19.9975,
      lng: 73.7898,
      category: 'destination' as const,
    };
    const departureAt = '2027-01-12T03:45:00.000Z';
    const arrivalAt = '2027-01-12T07:30:00.000Z';
    const timetableProvider: TimetableSearchProvider = {
      findNextDepartures: jest.fn(async () => [
        {
          serviceKey: 'verified-pune-nashik',
          serviceName: 'Verified express',
          operator: 'Official operator',
          mode: 'train',
          verified: true,
          fromStation: {
            id: 'pune',
            stationKey: 'PUNE',
            name: 'Pune Station',
            mode: 'train',
            lat: origin.lat,
            lng: origin.lng,
            city: 'Pune',
          },
          toStation: {
            id: 'nashik',
            stationKey: 'NASHIK',
            name: 'Nashik Station',
            mode: 'train',
            lat: destination.lat,
            lng: destination.lng,
            city: 'Nashik',
          },
          departureAt,
          arrivalAt,
          distanceKm: 164,
          bookingUrl: 'https://www.irctc.co.in/nget/train-search',
        },
      ]),
    };
    const engine = new RouteEngineService(fareMap, mockProvider(210), undefined, timetableProvider);
    const result = await engine.searchRoutes({
      from: origin,
      to: destination,
      date: new Date('2027-01-12'),
      departureTime: '08:00',
      travellers: 1,
      budget: 2000,
    });

    const scheduledRoute = result.routes.find((route) =>
      route.legs.some((leg) => leg.dataConfidence === 'scheduled'),
    );
    expect(scheduledRoute).toBeDefined();
    expect(scheduledRoute?.legs.find((leg) => leg.dataConfidence === 'scheduled')).toMatchObject({
      scheduledDepartureAt: departureAt,
      scheduledArrivalAt: arrivalAt,
      bookingUrl: 'https://www.irctc.co.in/nget/train-search',
      nextDepartures: [{ departureAt, arrivalAt, serviceName: 'Verified express' }],
    });
    expect(scheduledRoute?.legs.at(-1)?.toPlace).toMatchObject({
      lat: destination.lat,
      lng: destination.lng,
    });

    const estimatedEngine = new RouteEngineService(fareMap, mockProvider(210), mockTransitStops());
    const estimatedResult = await estimatedEngine.searchRoutes({
      from: origin,
      to: destination,
      date: new Date('2027-01-12'),
      departureTime: '08:00',
      travellers: 1,
      budget: 2000,
    });
    expect(
      estimatedResult.routes.some((route) =>
        route.legs.some((leg) => leg.dataConfidence === 'scheduled'),
      ),
    ).toBe(false);
    expect(
      estimatedResult.routes.some((route) =>
        route.legs.some((leg) => leg.mode === 'train' && leg.dataConfidence === 'estimated'),
      ),
    ).toBe(true);
  });

  it('marks an opted-in unverified timetable leg as unverified, not scheduled', async () => {
    const origin = { name: 'Pune', lat: 18.5204, lng: 73.8567, category: 'origin' as const };
    const destination = {
      name: 'Nashik',
      lat: 19.9975,
      lng: 73.7898,
      category: 'destination' as const,
    };
    const timetableProvider: TimetableSearchProvider = {
      findNextDepartures: jest.fn(async () => [
        {
          serviceKey: 'unverified-pune-nashik',
          serviceName: 'Unverified express',
          operator: 'Sample operator',
          mode: 'train',
          verified: false,
          fromStation: {
            id: 'pune',
            stationKey: 'PUNE',
            name: 'Pune Station',
            mode: 'train',
            lat: origin.lat,
            lng: origin.lng,
            city: 'Pune',
          },
          toStation: {
            id: 'nashik',
            stationKey: 'NASHIK',
            name: 'Nashik Station',
            mode: 'train',
            lat: destination.lat,
            lng: destination.lng,
            city: 'Nashik',
          },
          departureAt: '2027-01-12T03:45:00.000Z',
          arrivalAt: '2027-01-12T07:30:00.000Z',
          distanceKm: 164,
          bookingUrl: 'https://www.irctc.co.in/nget/train-search',
        },
      ]),
    };
    const engine = new RouteEngineService(fareMap, mockProvider(210), undefined, timetableProvider);
    const result = await engine.searchRoutes({
      from: origin,
      to: destination,
      date: new Date('2027-01-12'),
      departureTime: '08:00',
      travellers: 1,
      budget: 2000,
    });

    const unverifiedLeg = result.routes
      .flatMap((route) => route.legs)
      .find((leg) => leg.dataConfidence === 'unverified');
    expect(unverifiedLeg).toMatchObject({
      dataConfidence: 'unverified',
      scheduledDepartureAt: '2027-01-12T03:45:00.000Z',
      scheduledArrivalAt: '2027-01-12T07:30:00.000Z',
    });
    expect(
      result.routes.some((route) => route.legs.some((leg) => leg.dataConfidence === 'scheduled')),
    ).toBe(false);
  });

  it('returns limited coverage outside Maharashtra', async () => {
    const engine = new RouteEngineService(fareMap, mockProvider());
    await expect(
      engine.searchRoutes({
        from: { name: 'Hyderabad', lat: 17.385, lng: 78.4867, category: 'origin' },
        to: { name: 'Goa', lat: 15.2993, lng: 74.124, category: 'destination' },
        date: new Date('2027-01-12'),
        departureTime: '08:00',
        travellers: 1,
        budget: 1000,
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'LIMITED_AREA_COVERAGE',
    });
  });
});
