import { z } from 'zod';

const objectIdPattern = /^[a-f\d]{24}$/i;

export const userSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  passwordHash: z.string().min(1, 'Password hash is required'),
  role: z.enum(['user', 'admin']).default('user'),
  savedPlaces: z.array(z.string().regex(objectIdPattern, 'Invalid Place ObjectId')).default([]),
});

export type UserInput = z.infer<typeof userSchema>;
