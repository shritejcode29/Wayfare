import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { ServiceModel } from '../models/Service.model.js';
import { StationModel } from '../models/Station.model.js';
import { timetableFileSchema, type TimetableFileInput } from '../schemas/timetable.schema.js';

export function parseTimetableFile(filePath: string, contents: string): TimetableFileInput {
  let value: unknown;
  try {
    value = JSON.parse(contents);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${filePath}: invalid JSON: ${reason}`);
  }

  const parsed = timetableFileSchema.safeParse(value);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`${filePath}: timetable validation failed:\n${details}`);
  }
  return parsed.data;
}

export async function importTimetableDirectory(directory: string): Promise<{
  files: number;
  stations: number;
  services: number;
}> {
  let fileNames: string[];
  try {
    fileNames = (await readdir(directory)).filter((name) => name.toLowerCase().endsWith('.json'));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not read timetable directory ${directory}: ${reason}`);
  }

  const validatedFiles: Array<{ filePath: string; data: TimetableFileInput }> = [];
  const errors: string[] = [];
  for (const fileName of fileNames.sort()) {
    const filePath = path.join(directory, fileName);
    try {
      validatedFiles.push({
        filePath,
        data: parseTimetableFile(filePath, await readFile(filePath, 'utf8')),
      });
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (errors.length > 0) {
    throw new Error(`Timetable import rejected; no records were written:\n${errors.join('\n')}`);
  }

  const stationSources = new Map<string, string>();
  const serviceSources = new Map<string, string>();
  for (const { filePath, data } of validatedFiles) {
    for (const station of data.stations) {
      const previousSource = stationSources.get(station.stationKey);
      if (previousSource) {
        errors.push(
          `${filePath}: stationKey "${station.stationKey}" is already declared in ${previousSource}`,
        );
      } else {
        stationSources.set(station.stationKey, filePath);
      }
    }
    for (const service of data.services) {
      const previousSource = serviceSources.get(service.serviceKey);
      if (previousSource) {
        errors.push(
          `${filePath}: serviceKey "${service.serviceKey}" is already declared in ${previousSource}`,
        );
      } else {
        serviceSources.set(service.serviceKey, filePath);
      }
    }
  }
  if (errors.length > 0) {
    throw new Error(`Timetable import rejected; no records were written:\n${errors.join('\n')}`);
  }

  let stationCount = 0;
  let serviceCount = 0;
  for (const { data } of validatedFiles) {
    const stationIds = new Map<string, string>();
    for (const station of data.stations) {
      const saved = await StationModel.findOneAndUpdate(
        { stationKey: station.stationKey },
        {
          $set: {
            ...station,
            location: { type: 'Point', coordinates: [station.lng, station.lat] },
          },
        },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
      );
      if (!saved) throw new Error(`Could not save station "${station.stationKey}"`);
      stationIds.set(station.stationKey, saved._id.toString());
      stationCount += 1;
    }

    for (const service of data.services) {
      const stops = service.stops.map((stop) => {
        const station = stationIds.get(stop.stationKey);
        if (!station) {
          throw new Error(
            `Service "${service.serviceKey}" references unknown station "${stop.stationKey}"`,
          );
        }
        return {
          station,
          sequence: stop.sequence,
          arrivalTime: stop.arrivalTime,
          departureTime: stop.departureTime,
        };
      });
      await ServiceModel.findOneAndUpdate(
        { serviceKey: service.serviceKey },
        { $set: { ...service, stops } },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
      );
      serviceCount += 1;
    }
  }

  return { files: validatedFiles.length, stations: stationCount, services: serviceCount };
}
