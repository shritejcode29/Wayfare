import crypto from 'node:crypto';
import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { parseEnv } from '../config/env.js';
import { FareConfigModel, PlaceModel, TripModel, UserModel } from '../models/index.js';
import { buildSampleTripPayload, DEFAULT_FARE_CONFIGS, SAMPLE_PLACES } from './seedData.js';

function createRandomPasswordHash(): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const randomSecret = crypto.randomBytes(24).toString('hex');
  const derived = crypto.scryptSync(randomSecret, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

/** Seeds default FareConfig entries, sample places, a demo user, and one sample trip. */
export async function seedDatabase(): Promise<void> {
  for (const config of DEFAULT_FARE_CONFIGS) {
    await FareConfigModel.findOneAndUpdate(
      { mode: config.mode },
      { $set: config },
      { upsert: true, new: true, runValidators: true },
    );
  }

  const savedPlaceIds: string[] = [];
  for (const place of Object.values(SAMPLE_PLACES)) {
    const doc = await PlaceModel.findOneAndUpdate(
      { name: place.name, lat: place.lat, lng: place.lng },
      { $set: place },
      { upsert: true, new: true, runValidators: true },
    );
    savedPlaceIds.push(doc._id.toString());
  }

  const demoUser = await UserModel.findOneAndUpdate(
    { email: 'demo@wayfare.app' },
    {
      $setOnInsert: {
        name: 'Wayfare Demo Traveller',
        email: 'demo@wayfare.app',
        passwordHash: createRandomPasswordHash(),
      },
      $addToSet: {
        savedPlaces: { $each: savedPlaceIds },
      },
    },
    { upsert: true, new: true, runValidators: true },
  );

  const sampleTrip = buildSampleTripPayload(demoUser._id.toString());

  await TripModel.findOneAndUpdate(
    {
      user: demoUser._id,
      'from.name': sampleTrip.from.name,
      'to.name': sampleTrip.to.name,
    },
    { $set: sampleTrip },
    { upsert: true, new: true, runValidators: true },
  );

  console.log(
    `[seed] Seeded ${DEFAULT_FARE_CONFIGS.length} FareConfig entries and sample trip: ${sampleTrip.from.name} -> ${sampleTrip.to.name}`,
  );
}

async function run(): Promise<void> {
  const env = parseEnv(process.env);
  const connected = await connectDatabase(env.MONGODB_URI);
  if (!connected) {
    throw new Error('Could not connect to MongoDB for seeding');
  }

  try {
    await seedDatabase();
  } finally {
    await disconnectDatabase();
  }
}

const isDirectExecution =
  process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isDirectExecution) {
  run().catch((error) => {
    console.error('[seed] Failed:', error);
    process.exit(1);
  });
}
