import { Router } from 'express';
import type { Store } from 'express-rate-limit';
import { createAiController } from '../controllers/ai.controller.js';
import {
  createAiRateLimiter,
  type AiRateLimitOptions,
} from '../middleware/rateLimit.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { aiPlanRequestSchema, explainRouteRequestSchema } from '../schemas/ai.schema.js';
import type { AiService } from '../services/ai.service.js';

export function createAiRouter(
  aiService: AiService,
  rateLimitOptions?: AiRateLimitOptions,
  rateLimitStore?: Store,
): Router {
  const router = Router();
  const controller = createAiController(aiService);

  router.use(createAiRateLimiter(rateLimitOptions, rateLimitStore));
  router.post('/plan', validateBody(aiPlanRequestSchema), controller.plan);
  router.post('/explain', validateBody(explainRouteRequestSchema), controller.explain);

  return router;
}
