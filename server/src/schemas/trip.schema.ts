import { z } from 'zod';
import { placeSchema } from './place.schema.js';
import { routeSchema } from './route.schema.js';

const objectIdPattern = /^[a-f\d]{24}$/i;

export const itineraryDaySchema = z.object({
  day: z.number().int().min(1, 'Day number must be at least 1'),
  title: z.string().trim().min(1, 'Day title is required').max(160),
  notes: z.string().trim().max(1000).optional(),
  places: z.array(placeSchema).max(100).default([]),
});

export const tripMutationSchema = z
  .object({
    from: placeSchema,
    to: placeSchema,
    date: z.coerce.date(),
    travellers: z.number().int().min(1, 'At least 1 traveller is required').max(50),
    budget: z.number().min(0, 'Budget cannot be negative'),
    selectedRoute: routeSchema,
    routeDay: z.number().int().min(1).default(1),
    itinerary: z.array(itineraryDaySchema).max(30).default([]),
    addedPlaces: z.array(placeSchema).max(100).default([]),
  })
  .superRefine((trip, context) => {
    const dayNumbers = new Set<number>();
    for (const [index, day] of trip.itinerary.entries()) {
      if (dayNumbers.has(day.day)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['itinerary', index, 'day'],
          message: 'Itinerary day numbers must be unique',
        });
      }
      dayNumbers.add(day.day);
    }

    if (
      (trip.itinerary.length > 0 && !dayNumbers.has(trip.routeDay)) ||
      (trip.itinerary.length === 0 && trip.routeDay !== 1)
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['routeDay'],
        message: 'Travel route day must exist in the itinerary',
      });
    }
  });

export const estimatedTotalSchema = z
  .object({
    min: z.number().min(0),
    max: z.number().min(0),
    perPersonMin: z.number().min(0),
    perPersonMax: z.number().min(0),
    currency: z.string().trim().min(1).max(10).default('INR'),
    isApprox: z.literal(true).default(true),
  })
  .refine((total) => total.max >= total.min && total.perPersonMax >= total.perPersonMin, {
    message: 'Maximum estimated total must be greater than or equal to minimum',
    path: ['max'],
  });

export const tripSchema = z.object({
  user: z.string().regex(objectIdPattern, 'Invalid User ObjectId'),
  from: placeSchema,
  to: placeSchema,
  date: z.coerce.date(),
  travellers: z.number().int().min(1, 'At least 1 traveller is required').max(50),
  budget: z.number().min(0, 'Budget cannot be negative'),
  selectedRoute: routeSchema,
  routeDay: z.number().int().min(1).default(1),
  itinerary: z.array(itineraryDaySchema).default([]),
  addedPlaces: z.array(placeSchema).default([]),
  estimatedTotal: estimatedTotalSchema,
  shareToken: z.string().min(32).optional(),
});

export type TripInput = z.infer<typeof tripSchema>;
export type TripMutationInput = z.infer<typeof tripMutationSchema>;

export const tripIdParamsSchema = z.object({
  tripId: z.string().regex(objectIdPattern, 'Invalid Trip ObjectId'),
});

export const shareTokenParamsSchema = z.object({
  shareToken: z.string().regex(/^[a-f\d]{48}$/i, 'Invalid share token'),
});
