import { z } from 'zod';
import { routeSchema } from './route.schema.js';

const placeQuerySchema = z.object({
  name: z.string().trim().min(1).max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const planToolInputSchema = z.object({
  from: placeQuerySchema,
  to: placeQuerySchema,
  date: z.string().date(),
  travellers: z.number().int().min(1).max(50),
  budget: z.number().min(0).max(10000000),
  motionSickness: z.boolean(),
});

export const aiPlanRequestSchema = z.object({
  prompt: z.string().trim().min(3).max(2000),
});

const explainRouteSchema = routeSchema
  .extend({
    comfortScoreAvg: z.number().min(1).max(5),
    fareLabel: z.literal('approx.'),
    withinBudget: z.boolean(),
    recommendationScore: z.number(),
  })
  .refine((route) => route.totalFareMax >= route.totalFareMin, {
    message: 'totalFareMax must be greater than or equal to totalFareMin',
    path: ['totalFareMax'],
  })
  .refine((route) => route.labels.includes('Recommended'), {
    message: 'Route must have the Recommended label',
    path: ['labels'],
  });

export const explainRouteRequestSchema = z.object({
  route: explainRouteSchema,
});

export type PlanToolInput = z.infer<typeof planToolInputSchema>;
export type AiPlanRequest = z.infer<typeof aiPlanRequestSchema>;
export type ExplainRouteRequest = z.infer<typeof explainRouteRequestSchema>;
