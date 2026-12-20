import { z } from 'zod';

export const geocodeSearchQuerySchema = z.object({
  q: z.string().trim().min(2, 'Search text must be at least 2 characters').max(120),
});

export const geocodeReverseQuerySchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lon: z.coerce.number().finite().min(-180).max(180),
});

export type GeocodeSearchQuery = z.infer<typeof geocodeSearchQuerySchema>;
export type GeocodeReverseQuery = z.infer<typeof geocodeReverseQuerySchema>;
