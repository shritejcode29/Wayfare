import { z } from 'zod';

export const TIMETABLE_MODES = ['train', 'bus', 'metro'] as const;
export const TIMETABLE_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

const stationKeySchema = z.string().trim().min(1).max(100);
const clockTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must use 24-hour HH:mm format');
const optionalClockTimeSchema = clockTimeSchema.nullable();
const headwaySchema = z
  .tuple([z.number().int().min(1).max(180), z.number().int().min(1).max(180)])
  .refine(([min, max]) => min <= max, 'Headway range minimum must not exceed its maximum');

export const timetableStationSchema = z.object({
  stationKey: stationKeySchema,
  name: z.string().trim().min(1).max(160),
  mode: z.enum(TIMETABLE_MODES),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  city: z.string().trim().min(1).max(120),
  operatorUrl: z
    .string()
    .url()
    .refine((value) => value.startsWith('https://'))
    .optional(),
});

export const timetableServiceStopSchema = z.object({
  stationKey: stationKeySchema,
  sequence: z.number().int().min(1),
  arrivalTime: optionalClockTimeSchema,
  departureTime: optionalClockTimeSchema,
  arrivalDaysOffset: z.number().int().min(0).max(7).default(0),
});

export const timetableServiceSchema = z
  .object({
    serviceKey: z.string().trim().min(1).max(160),
    operator: z.string().trim().min(1).max(160),
    mode: z.enum(TIMETABLE_MODES),
    number: z.string().trim().max(40).optional(),
    name: z.string().trim().min(1).max(160),
    stops: z.array(timetableServiceStopSchema).min(2),
    daysOfOperation: z.array(z.enum(TIMETABLE_DAYS)).min(1).nullable(),
    fareHint: z.number().min(0).optional(),
    sourceNote: z.string().trim().min(1).max(1000),
    verified: z.boolean().default(false),
    operatorUrl: z
      .string()
      .url()
      .refine((value) => value.startsWith('https://'))
      .optional(),
    frequencyBased: z.boolean().optional(),
    firstTrain: clockTimeSchema.optional(),
    lastTrain: clockTimeSchema.optional(),
    headwayPeakMin: headwaySchema.optional(),
    headwayOffPeakMin: headwaySchema.optional(),
    travelTimeMin: z.number().int().min(1).max(1440).optional(),
  })
  .superRefine((service, context) => {
    const sequences = service.stops.map((stop) => stop.sequence);
    if (
      new Set(sequences).size !== sequences.length ||
      sequences.some((value, i) => value !== i + 1)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['stops'],
        message: 'Stop sequence numbers must be unique and ordered from 1',
      });
    }

    if (service.frequencyBased) {
      if (service.mode !== 'metro') {
        context.addIssue({
          code: 'custom',
          path: ['mode'],
          message: 'Frequency-based service is currently supported for metro only',
        });
      }
      if (
        !service.firstTrain ||
        !service.lastTrain ||
        !service.headwayPeakMin ||
        !service.headwayOffPeakMin ||
        !service.travelTimeMin
      ) {
        context.addIssue({
          code: 'custom',
          path: ['frequencyBased'],
          message:
            'Frequency-based services require firstTrain, lastTrain, both headway ranges, and travelTimeMin',
        });
      }
      if (service.stops.some((stop) => stop.arrivalTime !== null || stop.departureTime !== null)) {
        context.addIssue({
          code: 'custom',
          path: ['stops'],
          message:
            'Frequency-based services use service hours and must not contain fixed stop times',
        });
      }
    } else if (
      service.verified &&
      (!service.stops[0]?.departureTime || !service.stops[service.stops.length - 1]?.arrivalTime)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['stops'],
        message: 'Verified services require an origin departure and destination arrival time',
      });
    }
    if (service.verified && service.mode === 'metro' && !service.operatorUrl) {
      context.addIssue({
        code: 'custom',
        path: ['operatorUrl'],
        message: 'Verified metro services require the operator’s official HTTPS site',
      });
    }
  });

export const timetableFileSchema = z
  .object({
    formatVersion: z.literal(1),
    stations: z.array(timetableStationSchema),
    services: z.array(timetableServiceSchema),
  })
  .superRefine((file, context) => {
    const stationKeys = file.stations.map((station) => station.stationKey);
    if (new Set(stationKeys).size !== stationKeys.length) {
      context.addIssue({
        code: 'custom',
        path: ['stations'],
        message: 'Station keys must be unique within a file',
      });
    }

    const serviceKeys = file.services.map((service) => service.serviceKey);
    if (new Set(serviceKeys).size !== serviceKeys.length) {
      context.addIssue({
        code: 'custom',
        path: ['services'],
        message: 'Service keys must be unique within a file',
      });
    }

    const stationByKey = new Map(file.stations.map((station) => [station.stationKey, station]));
    file.services.forEach((service, serviceIndex) => {
      service.stops.forEach((stop, stopIndex) => {
        const station = stationByKey.get(stop.stationKey);
        if (!station) {
          context.addIssue({
            code: 'custom',
            path: ['services', serviceIndex, 'stops', stopIndex, 'stationKey'],
            message: `Unknown stationKey "${stop.stationKey}"`,
          });
        } else if (station.mode !== service.mode) {
          context.addIssue({
            code: 'custom',
            path: ['services', serviceIndex, 'stops', stopIndex, 'stationKey'],
            message: `Station "${stop.stationKey}" mode does not match service mode`,
          });
        }
      });
    });
  });

export type TimetableStationInput = z.infer<typeof timetableStationSchema>;
export type TimetableServiceInput = z.infer<typeof timetableServiceSchema>;
export type TimetableServiceStopInput = z.infer<typeof timetableServiceStopSchema>;
export type TimetableFileInput = z.infer<typeof timetableFileSchema>;
