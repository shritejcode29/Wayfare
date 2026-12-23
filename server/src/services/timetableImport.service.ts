import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { ServiceModel } from '../models/Service.model.js';
import { StationModel } from '../models/Station.model.js';
import { timetableFileSchema, type TimetableFileInput } from '../schemas/timetable.schema.js';

const sourceDayMap = {
  Mon: 'mon',
  Tue: 'tue',
  Wed: 'wed',
  Thu: 'thu',
  Fri: 'fri',
  Sat: 'sat',
  Sun: 'sun',
} as const;

const sourceStationSchema = z.object({
  station: z.string().trim().min(1),
  code: z.string().trim().min(1).nullable(),
});
const sourceTimetableSchema = z.object({
  meta: z.object({
    title: z.string().min(1),
    createdOn: z.string().optional(),
    status: z.string().optional(),
    howToUse: z.string().optional(),
    notes: z.array(z.string()).optional(),
  }),
  services: z.array(
    z.object({
      id: z.string().trim().min(1),
      city: z.string().trim().min(1),
      mode: z.enum(['high', 'medium', 'low', 'metro']),
      operator: z.string().trim().min(1),
      trainNumber: z.string().optional(),
      trainName: z.string().optional(),
      line: z.string().optional(),
      origin: sourceStationSchema,
      destination: sourceStationSchema,
      departs: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .optional(),
      arrives: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .optional(),
      arrivesNextDays: z.number().int().min(0).max(7).default(0),
      runningDays: z
        .array(z.enum(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']))
        .min(1)
        .nullable(),
      verified: z.boolean().default(false),
      checkedOn: z.string().nullable().optional(),
      sources: z.array(z.string()).optional(),
      sourceNote: z.string().trim().min(1),
      dataCollectionConfidence: z.string().optional(),
      frequencyBased: z.boolean().optional(),
      operatorUrl: z
        .string()
        .url()
        .refine((value) => value.startsWith('https://'))
        .optional(),
      firstTrain: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .optional(),
      lastTrain: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .optional(),
      headwayPeakMin: z
        .tuple([z.number().int().positive(), z.number().int().positive()])
        .optional(),
      headwayOffPeakMin: z
        .tuple([z.number().int().positive(), z.number().int().positive()])
        .optional(),
      travelTimeMin: z.number().int().positive().optional(),
    }),
  ),
});

type SourceStation = z.infer<typeof sourceStationSchema>;
type SourceTimetable = z.infer<typeof sourceTimetableSchema>;

export interface TimetableStationCoordinatesRequest {
  stationKey: string;
  name: string;
  mode: 'train' | 'bus' | 'metro';
  city: string;
  operatorUrl?: string;
}

export type TimetableCoordinateResolver = (
  station: TimetableStationCoordinatesRequest,
) => Promise<{ lat: number; lng: number }>;

interface PreparedTimetableFile {
  filePath: string;
  data: TimetableFileInput;
  servicesByCity: Record<string, number>;
}

function parseJsonFile(filePath: string, contents: string): unknown {
  try {
    return JSON.parse(contents) as unknown;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${filePath}: invalid JSON: ${reason}`);
  }
}

export function parseTimetableFile(filePath: string, contents: string): TimetableFileInput {
  const value = parseJsonFile(filePath, contents);
  const parsed = timetableFileSchema.safeParse(value);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`${filePath}: timetable validation failed:\n${details}`);
  }
  return parsed.data;
}

function stationKeyFor(mode: 'train' | 'metro', station: SourceStation, line?: string): string {
  if (mode === 'train') return `rail:${station.code ?? station.station.trim().toLowerCase()}`;
  const slug = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  return `metro:${slug(line ?? 'metro')}:${slug(station.station)}`;
}

function stationCity(station: SourceStation, sourceCity: string, mode: 'train' | 'metro'): string {
  if (
    station.code?.toUpperCase() === 'PUNE' ||
    station.station.toLowerCase().includes('pune') ||
    station.station.toLowerCase() === 'swargate'
  ) {
    return 'Pune';
  }
  if (mode === 'metro' && station.station.toLowerCase().includes('pcmc')) {
    return 'Pimpri Chinchwad';
  }
  return sourceCity;
}

function sourceTimetableToDraft(source: SourceTimetable): {
  stations: Array<Omit<TimetableFileInput['stations'][number], 'lat' | 'lng'>>;
  services: TimetableFileInput['services'];
  servicesByCity: Record<string, number>;
} {
  const stationMap = new Map<string, Omit<TimetableFileInput['stations'][number], 'lat' | 'lng'>>();
  const services: TimetableFileInput['services'] = source.services.map((service) => {
    const mode: 'train' | 'metro' = service.mode === 'metro' ? 'metro' : 'train';
    const getStation = (station: SourceStation) => {
      const stationKey = stationKeyFor(mode, station, service.line);
      if (!stationMap.has(stationKey)) {
        stationMap.set(stationKey, {
          stationKey,
          name: station.station,
          mode,
          city: stationCity(station, service.city, mode),
        });
      }
      return stationKey;
    };
    const originKey = getStation(service.origin);
    const destinationKey = getStation(service.destination);
    const frequencyBased = service.frequencyBased === true;

    return {
      serviceKey: service.id,
      operator: service.operator,
      mode,
      ...(service.trainNumber ? { number: service.trainNumber } : {}),
      name: service.trainName ?? service.line ?? service.id,
      stops: [
        {
          stationKey: originKey,
          sequence: 1,
          arrivalTime: null,
          departureTime: frequencyBased ? null : (service.departs ?? null),
          arrivalDaysOffset: 0,
        },
        {
          stationKey: destinationKey,
          sequence: 2,
          arrivalTime: frequencyBased ? null : (service.arrives ?? null),
          departureTime: null,
          arrivalDaysOffset: service.arrivesNextDays,
        },
      ],
      daysOfOperation: service.runningDays?.map((day) => sourceDayMap[day]) ?? null,
      sourceNote: service.sourceNote,
      verified: service.verified,
      ...(service.operatorUrl ? { operatorUrl: service.operatorUrl } : {}),
      ...(frequencyBased
        ? {
            frequencyBased: true,
            firstTrain: service.firstTrain,
            lastTrain: service.lastTrain,
            headwayPeakMin: service.headwayPeakMin,
            headwayOffPeakMin: service.headwayOffPeakMin,
            travelTimeMin: service.travelTimeMin,
          }
        : {}),
    };
  });

  const servicesByCity = source.services.reduce<Record<string, number>>((counts, service) => {
    counts[service.city] = (counts[service.city] ?? 0) + 1;
    return counts;
  }, {});

  return {
    stations: [...stationMap.values()],
    services,
    servicesByCity,
  };
}

export function parseMaharashtraTimetableDraft(
  filePath: string,
  contents: string,
): ReturnType<typeof sourceTimetableToDraft> {
  const rawValue = parseJsonFile(filePath, contents);
  const source = sourceTimetableSchema.safeParse(rawValue);
  if (!source.success) {
    const details = source.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`${filePath}: source timetable validation failed:\n${details}`);
  }
  return sourceTimetableToDraft(source.data);
}

export async function importTimetableDirectory(
  directory: string,
  resolveCoordinates?: TimetableCoordinateResolver,
): Promise<{
  files: number;
  stations: number;
  services: number;
  servicesByCity: Record<string, number>;
  unverifiedServices: number;
  verifiedServices: number;
}> {
  let fileNames: string[];
  try {
    fileNames = (await readdir(directory)).filter((name) => name.toLowerCase().endsWith('.json'));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not read timetable directory ${directory}: ${reason}`);
  }

  const validatedFiles: PreparedTimetableFile[] = [];
  const errors: string[] = [];
  for (const fileName of fileNames.sort()) {
    const filePath = path.join(directory, fileName);
    try {
      const contents = await readFile(filePath, 'utf8');
      const rawValue = parseJsonFile(filePath, contents);
      if (
        typeof rawValue === 'object' &&
        rawValue !== null &&
        'meta' in rawValue &&
        'services' in rawValue
      ) {
        if (!resolveCoordinates) {
          throw new Error(
            `${filePath}: station coordinates are absent; configure a station coordinate resolver to import this source format`,
          );
        }
        const draft = parseMaharashtraTimetableDraft(filePath, contents);
        const stations: TimetableFileInput['stations'] = [];
        for (const station of draft.stations) {
          try {
            stations.push({ ...station, ...(await resolveCoordinates(station)) });
          } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            throw new Error(`${filePath}: could not resolve "${station.name}": ${reason}`);
          }
        }
        const parsed = timetableFileSchema.safeParse({
          formatVersion: 1,
          stations,
          services: draft.services,
        });
        if (!parsed.success) {
          const details = parsed.error.issues
            .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
            .join('\n');
          throw new Error(`${filePath}: converted timetable validation failed:\n${details}`);
        }
        validatedFiles.push({
          filePath,
          data: parsed.data,
          servicesByCity: draft.servicesByCity,
        });
      } else {
        validatedFiles.push({
          filePath,
          data: parseTimetableFile(filePath, contents),
          servicesByCity: {},
        });
      }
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
  let verifiedServices = 0;
  let unverifiedServices = 0;
  const servicesByCity: Record<string, number> = {};
  for (const { data, servicesByCity: fileCityCounts } of validatedFiles) {
    for (const [city, count] of Object.entries(fileCityCounts)) {
      servicesByCity[city] = (servicesByCity[city] ?? 0) + count;
    }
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
        { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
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
          arrivalDaysOffset: stop.arrivalDaysOffset ?? 0,
        };
      });
      await ServiceModel.findOneAndUpdate(
        { serviceKey: service.serviceKey },
        { $set: { ...service, stops } },
        { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
      );
      serviceCount += 1;
      if (service.verified) verifiedServices += 1;
      else unverifiedServices += 1;
    }
  }

  return {
    files: validatedFiles.length,
    stations: stationCount,
    services: serviceCount,
    servicesByCity,
    unverifiedServices,
    verifiedServices,
  };
}
