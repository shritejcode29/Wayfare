import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import type { SavedPlaceInput } from '../src/schemas/savedPlace.schema.js';
import type { TripMutationInput } from '../src/schemas/trip.schema.js';
import { AuthService } from '../src/services/auth.service.js';
import type { SavedPlacesService } from '../src/services/savedPlaces.service.js';
import type { TripsService } from '../src/services/trips.service.js';
import { buildSampleTripPayload } from '../src/scripts/seedData.js';

const userId = new Types.ObjectId().toString();
const accessSecret = 'test-access-secret-value-at-least-32-chars';
const accessToken = jwt.sign(
  { sub: userId, email: 'planner@example.com', name: 'Planner', type: 'access' },
  accessSecret,
  { expiresIn: '15m' },
);

class TestTripsService implements TripsService {
  private readonly trips = new Map<string, Record<string, unknown>>();

  async create(ownerId: string, input: TripMutationInput) {
    const trip = {
      ...input,
      _id: new Types.ObjectId().toString(),
      user: ownerId,
      shareToken: 'a'.repeat(48),
      estimatedTotal: {
        min: input.selectedRoute.totalFareMin * input.travellers,
        max: input.selectedRoute.totalFareMax * input.travellers,
        perPersonMin: input.selectedRoute.totalFareMin,
        perPersonMax: input.selectedRoute.totalFareMax,
        currency: 'INR',
        isApprox: true,
      },
    };
    this.trips.set(trip._id, trip);
    return trip;
  }

  async list(ownerId: string) {
    return [...this.trips.values()].filter((trip) => trip.user === ownerId);
  }

  async get(ownerId: string, tripId: string) {
    const trip = this.trips.get(tripId);
    if (!trip || trip.user !== ownerId) throw new Error('Trip not found');
    return trip;
  }

  async update(ownerId: string, tripId: string, input: TripMutationInput) {
    const existing = await this.get(ownerId, tripId);
    const updated = { ...existing, ...input };
    this.trips.set(tripId, updated);
    return updated;
  }

  async delete(ownerId: string, tripId: string) {
    await this.get(ownerId, tripId);
    this.trips.delete(tripId);
  }

  async getShared(token: string) {
    const trip = [...this.trips.values()].find((item) => item.shareToken === token);
    if (!trip) throw new Error('Trip not found');
    return Object.fromEntries(Object.entries(trip).filter(([key]) => key !== 'user'));
  }
}

class TestSavedPlacesService implements SavedPlacesService {
  private readonly places = new Map<string, SavedPlaceInput & { id: string; user: string }>();

  async list(ownerId: string) {
    return [...this.places.values()].filter((place) => place.user === ownerId);
  }

  async create(ownerId: string, input: SavedPlaceInput) {
    const place = { ...input, id: new Types.ObjectId().toString(), user: ownerId };
    this.places.set(place.id, place);
    return place;
  }

  async update(ownerId: string, placeId: string, input: SavedPlaceInput) {
    const existing = this.places.get(placeId);
    if (!existing || existing.user !== ownerId) throw new Error('Place not found');
    const place = { ...existing, ...input };
    this.places.set(placeId, place);
    return place;
  }

  async delete(ownerId: string, placeId: string) {
    const existing = this.places.get(placeId);
    if (!existing || existing.user !== ownerId) throw new Error('Place not found');
    this.places.delete(placeId);
  }
}

function buildTestApp() {
  const authService = new AuthService({
    accessSecret,
    refreshSecret: 'test-refresh-secret-value-at-least-32-chars',
    accessExpiresIn: '15m',
    refreshExpiresIn: '7d',
  });
  const app = createApp({
    corsOrigins: ['http://localhost:5173'],
    authService,
    tripsService: new TestTripsService(),
    savedPlacesService: new TestSavedPlacesService(),
  });
  return app;
}

describe('Step 8: Trip and saved-place APIs', () => {
  it('requires authentication, validates payloads, and supports trip CRUD and public read-only sharing', async () => {
    const app = buildTestApp();
    const unauthenticated = await request(app).get('/api/trips');
    expect(unauthenticated.status).toBe(401);

    const invalid = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ travellers: 0 });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const tripSeed = buildSampleTripPayload(userId);
    const input = { ...tripSeed };
    delete input.user;
    delete input.estimatedTotal;
    const invalidRouteDay = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        ...input,
        routeDay: 2,
        itinerary: [{ day: 1, title: 'Day 1', places: [] }],
      });
    expect(invalidRouteDay.status).toBe(400);

    const created = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(input);
    expect(created.status).toBe(201);
    expect(created.body.trip.estimatedTotal).toMatchObject({
      min: input.selectedRoute.totalFareMin * input.travellers,
      isApprox: true,
    });

    const tripId = created.body.trip._id as string;
    const listed = await request(app)
      .get('/api/trips')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(listed.status).toBe(200);
    expect(listed.body.trips).toHaveLength(1);

    const updated = await request(app)
      .put(`/api/trips/${tripId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        ...input,
        travellers: 3,
        routeDay: 2,
        itinerary: [
          { day: 1, title: 'Arrival', places: [] },
          { day: 2, title: 'Explore', places: [] },
        ],
      });
    expect(updated.status).toBe(200);
    expect(updated.body.trip.travellers).toBe(3);

    const shared = await request(app).get(`/api/trips/shared/${'a'.repeat(48)}`);
    expect(shared.status).toBe(200);
    expect(shared.body.trip.user).toBeUndefined();
    expect(shared.body.trip._id).toBe(tripId);

    const deleted = await request(app)
      .delete(`/api/trips/${tripId}`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(deleted.status).toBe(200);
    expect(
      (await request(app).get('/api/trips').set('Authorization', `Bearer ${accessToken}`)).body
        .trips,
    ).toHaveLength(0);
    expect((await request(app).get('/api/trips/shared/invalid')).status).toBe(400);
  });

  it('requires auth and validates and supports saved place CRUD', async () => {
    const app = buildTestApp();
    const unauthenticated = await request(app).post('/api/places/saved');
    expect(unauthenticated.status).toBe(401);

    const invalid = await request(app)
      .post('/api/places/saved')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Bad location', lat: 100, lng: 10 });
    expect(invalid.status).toBe(400);

    const created = await request(app)
      .post('/api/places/saved')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Powai Lake', lat: 19.1269, lng: 72.9046, category: 'lake' });
    expect(created.status).toBe(201);
    const placeId = created.body.place.id as string;
    expect(
      (await request(app).get('/api/places/saved').set('Authorization', `Bearer ${accessToken}`))
        .body.places,
    ).toHaveLength(1);

    const updated = await request(app)
      .put(`/api/places/saved/${placeId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Powai Lake View', lat: 19.1269, lng: 72.9046, category: 'landmark' });
    expect(updated.body.place.name).toBe('Powai Lake View');

    expect(
      (
        await request(app)
          .delete(`/api/places/saved/${placeId}`)
          .set('Authorization', `Bearer ${accessToken}`)
      ).status,
    ).toBe(200);
    expect(
      (await request(app).get('/api/places/saved').set('Authorization', `Bearer ${accessToken}`))
        .body.places,
    ).toHaveLength(0);
  });
});
