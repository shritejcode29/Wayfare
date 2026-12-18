import { z } from 'zod';
import { PLACE_CATEGORIES } from '../types/domain.js';

export const placeSchema = z.object({
  name: z.string().trim().min(1, 'Place name is required').max(200),
  lat: z.number().min(-90, 'Latitude must be >= -90').max(90, 'Latitude must be <= 90'),
  lng: z.number().min(-180, 'Longitude must be >= -180').max(180, 'Longitude must be <= 180'),
  googlePlaceId: z.string().trim().min(1).max(255).optional(),
  category: z.enum(PLACE_CATEGORIES).default('other'),
});

export type PlaceInput = z.infer<typeof placeSchema>;
