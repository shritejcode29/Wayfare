import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import {
  FareConfigModel,
  FareConfigSchema,
  PlaceModel,
  PlaceSchema,
  TripModel,
  TripSchema,
  UserModel,
  UserSchema,
} from '../src/models/index.js';
import {
  fareConfigSchema,
  legSchema,
  placeSchema,
  routeSchema,
  tripSchema,
  userSchema,
} from '../src/schemas/index.js';
import { buildSampleTripPayload, DEFAULT_FARE_CONFIGS } from '../src/scripts/seedData.js';
import { TRANSPORT_MODES } from '../src/types/domain.js';

describe('Step 2: Data models, Zod schemas, indexes, and seed payloads', () => {
  it('validates Place coordinates and rejects out-of-range lat/lng', () => {
    const valid = placeSchema.parse({
      name: 'Powai Lake',
      lat: 19.1269,
      lng: 72.9046,
      googlePlaceId: 'ChIJpowai',
      category: 'lake',
    });
    expect(valid.category).toBe('lake');

    expect(() => placeSchema.parse({ name: 'Bad', lat: 95, lng: 72, category: 'other' })).toThrow();
    expect(() =>
      placeSchema.parse({ name: 'Bad', lat: 19, lng: -190, category: 'other' }),
    ).toThrow();
  });

  it('validates User schema and strips passwordHash in Mongoose toJSON', () => {
    const placeId = new Types.ObjectId().toString();
    const parsed = userSchema.parse({
      name: 'Aarav',
      email: 'AARAV@Example.COM',
      passwordHash: 'salt:hash',
      savedPlaces: [placeId],
    });
    expect(parsed.email).toBe('aarav@example.com');

    const userDoc = new UserModel(parsed);
    expect(userDoc.validateSync()).toBeUndefined();
    const json = userDoc.toJSON() as Record<string, unknown>;
    expect(json.passwordHash).toBeUndefined();
    expect(json.email).toBe('aarav@example.com');
  });

  it('enforces Leg comfortScore 1-5 and fareMax >= fareMin in Zod and Mongoose', () => {
    const sampleUserId = new Types.ObjectId().toString();
    const validTrip = buildSampleTripPayload(sampleUserId);
    const firstLeg = validTrip.selectedRoute.legs[0];

    expect(legSchema.safeParse(firstLeg).success).toBe(true);
    expect(
      legSchema.safeParse({
        ...firstLeg,
        fareMin: 300,
        fareMax: 100,
      }).success,
    ).toBe(false);
    expect(
      legSchema.safeParse({
        ...firstLeg,
        comfortScore: 6,
      }).success,
    ).toBe(false);

    const badTripDoc = new TripModel({
      ...validTrip,
      selectedRoute: {
        ...validTrip.selectedRoute,
        legs: [{ ...firstLeg, fareMin: 500, fareMax: 100 }],
      },
    });
    const validationError = badTripDoc.validateSync();
    expect(validationError).toBeDefined();
  });

  it('enforces Route non-empty legs and FareConfig rules', () => {
    expect(
      routeSchema.safeParse({
        legs: [],
        totalDurationMin: 0,
        totalFareMin: 0,
        totalFareMax: 0,
        changes: 0,
        labels: [],
      }).success,
    ).toBe(false);

    expect(
      fareConfigSchema.safeParse({
        mode: 'cab',
        baseFare: 50,
        perKmRate: 16,
        speedKmh: 0,
        comfortScore: 5,
      }).success,
    ).toBe(false);

    const fareDoc = new FareConfigModel(DEFAULT_FARE_CONFIGS[0]);
    expect(fareDoc.validateSync()).toBeUndefined();
  });

  it('defines expected MongoDB indexes across User, Place, Trip, and FareConfig', () => {
    const userIndexes = UserSchema.indexes().map(([fields]) => fields);
    expect(userIndexes).toContainEqual({ email: 1 });

    const placeIndexes = PlaceSchema.indexes().map(([fields]) => fields);
    expect(placeIndexes).toContainEqual({ googlePlaceId: 1 });
    expect(placeIndexes).toContainEqual({ lat: 1, lng: 1 });

    const tripIndexes = TripSchema.indexes().map(([fields]) => fields);
    expect(tripIndexes).toContainEqual({ user: 1, createdAt: -1 });
    expect(tripIndexes).toContainEqual({ user: 1, date: 1 });

    const fareIndexes = FareConfigSchema.indexes().map(([fields]) => fields);
    expect(fareIndexes).toContainEqual({ mode: 1 });
  });

  it('builds valid default FareConfig values for all modes and the Pune -> IIT Bombay Main Gate trip', () => {
    expect(DEFAULT_FARE_CONFIGS.map((c) => c.mode).sort()).toEqual([...TRANSPORT_MODES].sort());

    const userId = new Types.ObjectId().toString();
    const tripPayload = buildSampleTripPayload(userId);
    const parsedTrip = tripSchema.parse(tripPayload);

    expect(parsedTrip.from.name).toBe('Pune');
    expect(parsedTrip.to.name).toBe('IIT Bombay Main Gate');
    expect(parsedTrip.selectedRoute.legs).toHaveLength(3);
    expect(
      parsedTrip.selectedRoute.legs.map((l) => ({
        mode: l.mode,
        from: l.fromPlace.name,
        to: l.toPlace.name,
      })),
    ).toEqual([
      { mode: 'train', from: 'Pune', to: 'Thane' },
      { mode: 'metro', from: 'Thane', to: 'Powai' },
      { mode: 'cab', from: 'Powai', to: 'IIT Bombay Main Gate' },
    ]);
    expect(parsedTrip.selectedRoute.changes).toBe(2);
    expect(parsedTrip.estimatedTotal.isApprox).toBe(true);

    const placeDoc = new PlaceModel(parsedTrip.from);
    expect(placeDoc.validateSync()).toBeUndefined();

    const tripDoc = new TripModel(parsedTrip);
    expect(tripDoc.validateSync()).toBeUndefined();
  });
});
