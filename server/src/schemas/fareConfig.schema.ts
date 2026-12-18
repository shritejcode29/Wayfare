import { z } from 'zod';
import { TRANSPORT_MODES } from '../types/domain.js';

export const fareConfigSchema = z.object({
  mode: z.enum(TRANSPORT_MODES),
  baseFare: z.number().min(0, 'Base fare cannot be negative'),
  perKmRate: z.number().min(0, 'Per-km rate cannot be negative'),
  speedKmh: z.number().positive('Speed must be greater than 0'),
  comfortScore: z.number().min(1, 'Comfort score must be 1-5').max(5, 'Comfort score must be 1-5'),
  varianceFactor: z.number().min(0).max(1).default(0.15),
  currency: z.string().trim().min(1).max(10).default('INR'),
  isActive: z.boolean().default(true),
});

export type FareConfigInput = z.infer<typeof fareConfigSchema>;
