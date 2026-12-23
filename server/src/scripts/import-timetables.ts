import 'dotenv/config';
import path from 'node:path';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { parseEnv } from '../config/env.js';
import { StationModel } from '../models/Station.model.js';
import { UserModel } from '../models/User.model.js';
import { RedisCacheService } from '../services/cache.service.js';
import { GeocodeService } from '../services/geocode.service.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  importTimetableDirectory,
  type TimetableCoordinateResolver,
} from '../services/timetableImport.service.js';

async function main(): Promise<void> {
  const env = parseEnv(process.env);
  const adminEmail = env.TIMETABLE_IMPORT_ADMIN_EMAIL;
  if (!adminEmail) {
    throw new Error(
      'TIMETABLE_IMPORT_ADMIN_EMAIL is required. Set it to the email of an existing admin user.',
    );
  }
  if (!(await connectDatabase(env.MONGODB_URI))) {
    throw new Error('MongoDB is unavailable. Start it with `docker compose up -d mongodb`.');
  }

  const cache = new RedisCacheService(env.REDIS_URL);
  await cache.connect();
  const geocoder = new GeocodeService(cache);
  const resolveCoordinates: TimetableCoordinateResolver = async (station) => {
    const existing = await StationModel.findOne({ stationKey: station.stationKey })
      .select('lat lng')
      .lean();
    if (existing) return { lat: existing.lat, lng: existing.lng };

    const typeLabel = station.mode === 'train' ? 'railway station' : 'metro station';
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const results = await geocoder.search({
          q: `${station.name} ${typeLabel}, ${station.city}, Maharashtra, India`,
        });
        const lowerCity = station.city.toLowerCase();
        const result =
          results.find(
            (place) =>
              place.address.toLowerCase().includes('maharashtra') &&
              place.address.toLowerCase().includes(lowerCity),
          ) ?? results.find((place) => place.address.toLowerCase().includes('maharashtra'));
        if (!result) {
          throw new Error(
            `No Maharashtra result for "${station.name}" in ${station.city} from Photon`,
          );
        }
        return { lat: result.lat, lng: result.lng };
      } catch (error) {
        const retryable = error instanceof AppError && [429, 502, 503].includes(error.statusCode);
        if (!retryable || attempt === 2) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
      }
    }
    throw new Error(`Could not resolve station "${station.name}"`);
  };

  try {
    const admin = await UserModel.findOne({ email: adminEmail.toLowerCase(), role: 'admin' })
      .select('_id')
      .lean();
    if (!admin) {
      throw new Error(
        `Timetable import denied: ${adminEmail} is not an admin user. Promote the account through the documented admin process.`,
      );
    }

    const directory = path.resolve(process.cwd(), '..', 'data', 'timetables');
    const result = await importTimetableDirectory(directory, resolveCoordinates);
    console.log(
      [
        `Imported ${result.files} timetable file(s): ${result.stations} station record(s), ${result.services} service record(s).`,
        `Verified: ${result.verifiedServices}; unverified: ${result.unverifiedServices}.`,
        ...Object.entries(result.servicesByCity)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([city, count]) => `${city}: ${count} service(s)`),
      ].join('\n'),
    );
  } finally {
    await cache.disconnect();
    await disconnectDatabase();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
