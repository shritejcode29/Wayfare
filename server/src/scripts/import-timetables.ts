import 'dotenv/config';
import path from 'node:path';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { parseEnv } from '../config/env.js';
import { UserModel } from '../models/User.model.js';
import { importTimetableDirectory } from '../services/timetableImport.service.js';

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
    const result = await importTimetableDirectory(directory);
    console.log(
      `Imported ${result.files} timetable file(s): ${result.stations} station record(s), ${result.services} service record(s).`,
    );
  } finally {
    await disconnectDatabase();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
