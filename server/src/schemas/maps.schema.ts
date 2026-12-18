import { z } from 'zod';

export const MAPS_TRAVEL_MODES = ['driving', 'walking', 'transit'] as const;
export type MapsTravelMode = (typeof MAPS_TRAVEL_MODES)[number];

export const mapPointSchema = z.object({
  lat: z.number().min(-90, 'Latitude must be >= -90').max(90, 'Latitude must be <= 90'),
  lng: z.number().min(-180, 'Longitude must be >= -180').max(180, 'Longitude must be <= 180'),
  name: z.string().trim().max(200).optional(),
  googlePlaceId: z.string().trim().max(255).optional(),
});

export const mapsLegRequestSchema = z.object({
  origin: mapPointSchema,
  destination: mapPointSchema,
  mode: z.enum(MAPS_TRAVEL_MODES),
});

export type MapPointInput = z.infer<typeof mapPointSchema>;
export type MapsLegRequest = z.infer<typeof mapsLegRequestSchema>;
