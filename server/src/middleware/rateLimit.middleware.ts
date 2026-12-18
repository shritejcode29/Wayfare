import { rateLimit, type RateLimitRequestHandler } from 'express-rate-limit';
import { AppError } from './errorHandler.js';

export interface AuthRateLimitOptions {
  windowMs?: number;
  max?: number;
}

/** Creates rate-limiting middleware for authentication endpoints. */
export function createAuthRateLimiter(options: AuthRateLimitOptions = {}): RateLimitRequestHandler {
  return rateLimit({
    windowMs: options.windowMs ?? 15 * 60 * 1000,
    max: options.max ?? 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler(_req, _res, next) {
      next(
        new AppError(
          'Too many authentication requests, please try again later.',
          429,
          'RATE_LIMITED',
        ),
      );
    },
  });
}
