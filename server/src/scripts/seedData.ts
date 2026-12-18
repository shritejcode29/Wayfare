import {
  type FareConfigInput,
  fareConfigSchema,
  type PlaceInput,
  placeSchema,
  type TripInput,
  tripSchema,
} from '../schemas/index.js';

export const DEFAULT_FARE_CONFIGS: FareConfigInput[] = [
  fareConfigSchema.parse({
    mode: 'train',
    baseFare: 30,
    perKmRate: 0.9,
    speedKmh: 55,
    comfortScore: 4,
    varianceFactor: 0.25,
    currency: 'INR',
    isActive: true,
  }),
  fareConfigSchema.parse({
    mode: 'metro',
    baseFare: 15,
    perKmRate: 2.0,
    speedKmh: 35,
    comfortScore: 4,
    varianceFactor: 0.15,
    currency: 'INR',
    isActive: true,
  }),
  fareConfigSchema.parse({
    mode: 'bus',
    baseFare: 15,
    perKmRate: 1.4,
    speedKmh: 32,
    comfortScore: 3,
    varianceFactor: 0.2,
    currency: 'INR',
    isActive: true,
  }),
  fareConfigSchema.parse({
    mode: 'cab',
    baseFare: 50,
    perKmRate: 16,
    speedKmh: 30,
    comfortScore: 5,
    varianceFactor: 0.2,
    currency: 'INR',
    isActive: true,
  }),
  fareConfigSchema.parse({
    mode: 'auto',
    baseFare: 25,
    perKmRate: 12,
    speedKmh: 25,
    comfortScore: 3,
    varianceFactor: 0.15,
    currency: 'INR',
    isActive: true,
  }),
  fareConfigSchema.parse({
    mode: 'walk',
    baseFare: 0,
    perKmRate: 0,
    speedKmh: 4.8,
    comfortScore: 2,
    varianceFactor: 0,
    currency: 'INR',
    isActive: true,
  }),
  fareConfigSchema.parse({
    mode: 'flight',
    baseFare: 2200,
    perKmRate: 5.5,
    speedKmh: 650,
    comfortScore: 5,
    varianceFactor: 0.3,
    currency: 'INR',
    isActive: true,
  }),
  fareConfigSchema.parse({
    mode: 'self-drive',
    baseFare: 300,
    perKmRate: 9.5,
    speedKmh: 48,
    comfortScore: 4,
    varianceFactor: 0.15,
    currency: 'INR',
    isActive: true,
  }),
];

export const SAMPLE_PLACES: Record<string, PlaceInput> = {
  pune: placeSchema.parse({
    name: 'Pune',
    lat: 18.5204,
    lng: 73.8567,
    category: 'origin',
  }),
  thane: placeSchema.parse({
    name: 'Thane',
    lat: 19.2183,
    lng: 72.9781,
    category: 'transit',
  }),
  powai: placeSchema.parse({
    name: 'Powai',
    lat: 19.1197,
    lng: 72.9051,
    category: 'transit',
  }),
  iitBombay: placeSchema.parse({
    name: 'IIT Bombay Main Gate',
    lat: 19.1334,
    lng: 72.9133,
    category: 'destination',
  }),
  powaiLake: placeSchema.parse({
    name: 'Powai Lake',
    lat: 19.1269,
    lng: 72.9046,
    category: 'lake',
  }),
};

/** Builds and validates the sample Pune -> IIT Bombay Main Gate trip payload. */
export function buildSampleTripPayload(userId: string): TripInput {
  const legs = [
    {
      mode: 'train' as const,
      fromPlace: SAMPLE_PLACES.pune,
      toPlace: SAMPLE_PLACES.thane,
      distanceKm: 138,
      durationMin: 150,
      fareMin: 95,
      fareMax: 220,
      comfortScore: 4,
      switchableModes: ['bus' as const, 'cab' as const, 'self-drive' as const],
    },
    {
      mode: 'metro' as const,
      fromPlace: SAMPLE_PLACES.thane,
      toPlace: SAMPLE_PLACES.powai,
      distanceKm: 16,
      durationMin: 35,
      fareMin: 30,
      fareMax: 50,
      comfortScore: 4,
      switchableModes: ['bus' as const, 'cab' as const, 'auto' as const],
    },
    {
      mode: 'cab' as const,
      fromPlace: SAMPLE_PLACES.powai,
      toPlace: SAMPLE_PLACES.iitBombay,
      distanceKm: 3.5,
      durationMin: 12,
      fareMin: 70,
      fareMax: 110,
      comfortScore: 5,
      switchableModes: ['auto' as const, 'walk' as const, 'bus' as const],
    },
  ];

  const totalDurationMin = legs.reduce((sum, leg) => sum + leg.durationMin, 0);
  const totalFareMin = legs.reduce((sum, leg) => sum + leg.fareMin, 0);
  const totalFareMax = legs.reduce((sum, leg) => sum + leg.fareMax, 0);
  const travellers = 2;

  return tripSchema.parse({
    user: userId,
    from: SAMPLE_PLACES.pune,
    to: SAMPLE_PLACES.iitBombay,
    date: new Date('2027-01-12T00:00:00.000Z'),
    travellers,
    budget: 1000,
    selectedRoute: {
      legs,
      totalDurationMin,
      totalFareMin,
      totalFareMax,
      changes: legs.length - 1,
      labels: ['Recommended', 'Within my budget', 'Within your budget'],
    },
    itinerary: [
      {
        day: 1,
        title: 'Pune to IIT Bombay Main Gate via Thane and Powai',
        notes: 'Morning train to Thane, metro to Powai, and last-mile cab to campus.',
        places: [SAMPLE_PLACES.powaiLake, SAMPLE_PLACES.iitBombay],
      },
    ],
    addedPlaces: [SAMPLE_PLACES.powaiLake],
    estimatedTotal: {
      perPersonMin: totalFareMin,
      perPersonMax: totalFareMax,
      min: totalFareMin * travellers,
      max: totalFareMax * travellers,
      currency: 'INR',
      isApprox: true,
    },
  });
}
