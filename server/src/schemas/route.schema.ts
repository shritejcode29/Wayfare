import { z } from 'zod';
import { ROUTE_LABELS } from '../types/domain.js';
import { legSchema } from './leg.schema.js';

export const routeSchema = z
  .object({
    legs: z.array(legSchema).min(1, 'Route must have at least one leg'),
    totalDurationMin: z.number().min(0, 'Total duration cannot be negative'),
    totalFareMin: z.number().min(0, 'Total minimum fare cannot be negative'),
    totalFareMax: z.number().min(0, 'Total maximum fare cannot be negative'),
    changes: z.number().int().min(0, 'Changes cannot be negative'),
    labels: z.array(z.enum(ROUTE_LABELS)).default([]),
  })
  .refine((route) => route.totalFareMax >= route.totalFareMin, {
    message: 'totalFareMax must be greater than or equal to totalFareMin',
    path: ['totalFareMax'],
  });

export type RouteInput = z.infer<typeof routeSchema>;
