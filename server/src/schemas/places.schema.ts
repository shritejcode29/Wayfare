import { z } from 'zod';

export const alongRouteQuerySchema = z.object({
  polyline: z.string().trim().min(2, 'Encoded polyline is required').max(10000),
  radiusMeters: z.coerce.number().int().min(200).max(20000).default(3000),
  limit: z.coerce.number().int().min(1).max(25).default(10),
});

export type AlongRouteQuery = z.infer<typeof alongRouteQuerySchema>;
