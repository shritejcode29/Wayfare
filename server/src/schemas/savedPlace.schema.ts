import { z } from 'zod';
import { placeSchema } from './place.schema.js';

const objectIdPattern = /^[a-f\d]{24}$/i;

export const savedPlaceSchema = placeSchema;

export const savedPlaceIdParamsSchema = z.object({
  placeId: z.string().regex(objectIdPattern, 'Invalid Saved Place ObjectId'),
});

export type SavedPlaceInput = z.infer<typeof savedPlaceSchema>;
