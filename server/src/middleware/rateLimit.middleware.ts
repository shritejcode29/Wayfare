import { rateLimit, type RateLimitRequestHandler, type Store } from 'express-rate-limit';
import { AppError } from './errorHandler.js';

export interface ApiRateLimitOptions {
  windowMs?: number;
  max?: number;
}

export interface AuthRateLimitOptions {
  windowMs?: number;
  max?: number;
}

export interface AiRateLimitOptions {
  windowMs?: number;
  max?: number;
}

function buildRateLimiter(
  options: ApiRateLimitOptions,
  store: Store | undefined,
  message: string,
  code: string,
): RateLimitRequestHandler {
  return rateLimit({
    windowMs: options.windowMs ?? 15 * 60 * 1000,
    max: options.max ?? 120,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store,
    passOnStoreError: true,
    handler(_req, _res, next) {
      next(new AppError(message, 429, code));
    },
  });
}

/** Limits general API traffic, using Redis when configured and in-memory storage otherwise. */
export function createApiRateLimiter(
  options: ApiRateLimitOptions = {},
  store?: Store,
): RateLimitRequestHandler {
  return buildRateLimiter(
    options,
    store,
    'Too many requests, please try again later.',
    'API_RATE_LIMITED',
  );
}

/** Creates a rate limit for cost-incurring AI endpoints. */
export function createAiRateLimiter(
  options: AiRateLimitOptions = {},
  store?: Store,
): RateLimitRequestHandler {
  return buildRateLimiter(
    { windowMs: options.windowMs ?? 60_000, max: options.max ?? 10 },
    store,
    'Too many AI requests, please try again later.',
    'AI_RATE_LIMITED',
  );
}

/** Creates rate-limiting middleware for authentication endpoints. */
export function createAuthRateLimiter(
  options: AuthRateLimitOptions = {},
  store?: Store,
): RateLimitRequestHandler {
  return buildRateLimiter(
    { windowMs: options.windowMs ?? 15 * 60 * 1000, max: options.max ?? 20 },
    store,
    'Too many authentication requests, please try again later.',
    'RATE_LIMITED',
  );
}
