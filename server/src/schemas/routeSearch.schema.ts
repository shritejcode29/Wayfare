import { z } from 'zod';
import { TRANSPORT_MODES } from '../types/domain.js';
import { placeSchema } from './place.schema.js';
import { routeSchema } from './route.schema.js';

export const routeWeightsSchema = z.object({
  timeWeight: z.number().min(0).max(100).default(0.4),
  costWeight: z.number().min(0).max(100).default(0.15),
  comfortWeight: z.number().min(0).max(100).default(25),
  changePenalty: z.number().min(0).max(1000).default(20),
});

export const routeSearchSchema = z.object({
  from: placeSchema,
  to: placeSchema,
  date: z.coerce.date(),
  departureTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Departure time must use 24-hour HH:mm format')
    .default('08:00'),
  travellers: z.number().int().min(1).max(50).default(1),
  budget: z.number().min(0, 'Budget cannot be negative'),
  withinBudgetOnly: z.boolean().default(false),
  weights: routeWeightsSchema.optional(),
});

export const recalculateRouteSchema = z.object({
  route: routeSchema,
  legIndex: z.number().int().min(0),
  newMode: z.enum(TRANSPORT_MODES),
  budget: z.number().min(0).optional(),
  travellers: z.number().int().min(1).max(50).default(1),
});

export type RouteWeights = z.infer<typeof routeWeightsSchema>;
export type RouteSearchInput = z.infer<typeof routeSearchSchema>;
export type RecalculateRouteInput = z.infer<typeof recalculateRouteSchema>;
