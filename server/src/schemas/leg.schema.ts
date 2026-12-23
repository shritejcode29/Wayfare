import { z } from 'zod';
import { TRANSPORT_MODES } from '../types/domain.js';
import { placeSchema } from './place.schema.js';

export const legSchema = z
  .object({
    mode: z.enum(TRANSPORT_MODES),
    fromPlace: placeSchema,
    toPlace: placeSchema,
    distanceKm: z.number().min(0, 'Distance cannot be negative'),
    durationMin: z.number().min(0, 'Duration cannot be negative'),
    fareMin: z.number().min(0, 'Minimum fare cannot be negative'),
    fareMax: z.number().min(0, 'Maximum fare cannot be negative'),
    comfortScore: z
      .number()
      .min(1, 'Comfort score must be 1-5')
      .max(5, 'Comfort score must be 1-5'),
    switchableModes: z.array(z.enum(TRANSPORT_MODES)).default([]),
    polyline: z.string().optional(),
    dataConfidence: z
      .enum(['provider', 'scheduled', 'unverified', 'estimated'])
      .default('estimated'),
    scheduledDepartureAt: z.string().datetime({ offset: true }).optional(),
    scheduledArrivalAt: z.string().datetime({ offset: true }).optional(),
    nextDepartures: z
      .array(
        z.object({
          departureAt: z.string().datetime({ offset: true }),
          arrivalAt: z.string().datetime({ offset: true }),
          serviceName: z.string().min(1),
        }),
      )
      .max(3)
      .optional(),
    scheduledFrequency: z
      .object({
        firstTrain: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        lastTrain: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        headwayPeakMin: z.tuple([z.number().int().positive(), z.number().int().positive()]),
        headwayOffPeakMin: z.tuple([z.number().int().positive(), z.number().int().positive()]),
      })
      .optional(),
    bookingUrl: z.string().url().optional(),
  })
  .refine((leg) => leg.fareMax >= leg.fareMin, {
    message: 'fareMax must be greater than or equal to fareMin',
    path: ['fareMax'],
  });

export type LegInput = z.infer<typeof legSchema>;
