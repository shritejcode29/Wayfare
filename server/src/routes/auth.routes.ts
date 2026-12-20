import { Router } from 'express';
import type { Store } from 'express-rate-limit';
import { createAuthController } from '../controllers/auth.controller.js';
import { createRequireAuth } from '../middleware/auth.middleware.js';
import {
  type AuthRateLimitOptions,
  createAuthRateLimiter,
} from '../middleware/rateLimit.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { loginSchema, registerSchema } from '../schemas/auth.schema.js';
import type { AuthService } from '../services/auth.service.js';

export interface AuthRouterOptions {
  authService: AuthService;
  isProduction: boolean;
  rateLimit?: AuthRateLimitOptions;
  rateLimitStore?: Store;
}

/** Builds /api/auth router with rate limiting, Zod validation, and JWT auth middleware. */
export function createAuthRouter({
  authService,
  isProduction,
  rateLimit,
  rateLimitStore,
}: AuthRouterOptions): Router {
  const router = Router();
  const controller = createAuthController(authService, isProduction);
  const requireAuth = createRequireAuth(authService);
  const authLimiter = createAuthRateLimiter(rateLimit, rateLimitStore);

  router.use(authLimiter);

  router.post('/register', validateBody(registerSchema), controller.register);
  router.post('/login', validateBody(loginSchema), controller.login);
  router.post('/refresh', controller.refresh);
  router.post('/logout', controller.logout);
  router.get('/me', requireAuth, controller.me);

  return router;
}
