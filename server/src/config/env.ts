import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  SHOW_UNVERIFIED_TIMETABLES: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CORS_ORIGIN: z
    .string()
    .default('http://localhost:5173,http://127.0.0.1:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  MONGODB_URI: z
    .string()
    .min(1, 'MONGODB_URI is required')
    .default('mongodb://localhost:27017/wayfare'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  ORS_BASE_URL: z.string().trim().url('ORS_BASE_URL must be a valid URL').optional(),
  ORS_API_KEY: z.string().trim().optional(),
  OVERPASS_BASE_URL: z
    .string()
    .trim()
    .url('OVERPASS_BASE_URL must be a valid URL')
    .default('https://overpass-api.de/api/interpreter'),
  TIMETABLE_IMPORT_ADMIN_EMAIL: z.preprocess(
    (value) => (typeof value === 'string' && !value.trim() ? undefined : value),
    z.string().trim().email().optional(),
  ),
  ANTHROPIC_API_KEY: z.preprocess(
    (value) => (typeof value === 'string' && !value.trim() ? undefined : value),
    z.string().trim().min(1).optional(),
  ),
  ANTHROPIC_MODEL: z.string().trim().min(1).default('claude-sonnet-4-5'),
  ANTHROPIC_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  ANTHROPIC_INPUT_COST_PER_MILLION_USD: z.coerce.number().min(0).default(3),
  ANTHROPIC_OUTPUT_COST_PER_MILLION_USD: z.coerce.number().min(0).default(15),
  AI_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
  AI_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  API_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(900000),
  API_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(900000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16, 'JWT_ACCESS_SECRET must be at least 16 characters (set it in server/.env)'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16, 'JWT_REFRESH_SECRET must be at least 16 characters (set it in server/.env)'),
  JWT_ACCESS_EXPIRES_IN: z.string().min(1).default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().min(1).default('7d'),
});

export type EnvConfig = z.infer<typeof envSchema>;

/** Parses and validates environment variables with Zod. */
export function parseEnv(rawEnv: Record<string, string | undefined>): EnvConfig {
  const result = envSchema.safeParse(rawEnv);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(
      `Invalid server environment:\n${issues}\nSet the required values in server/.env (copy server/.env.example to get started).`,
    );
  }

  const env = result.data;
  env.SHOW_UNVERIFIED_TIMETABLES = env.NODE_ENV === 'development' && env.SHOW_UNVERIFIED_TIMETABLES;
  if (env.NODE_ENV === 'development') {
    env.CORS_ORIGIN = [
      ...new Set([...env.CORS_ORIGIN, 'http://localhost:5173', 'http://127.0.0.1:5173']),
    ];
  }
  return env;
}
