import { Router } from 'express';
import { createRoutesController } from '../controllers/routes.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { recalculateRouteSchema, routeSearchSchema } from '../schemas/routeSearch.schema.js';
import type { RouteEngineService } from '../services/routeEngine.service.js';

/** Builds /api/routes router with Zod validation. */
export function createRoutesRouter(routeEngine: RouteEngineService): Router {
  const router = Router();
  const controller = createRoutesController(routeEngine);

  router.post('/search', validateBody(routeSearchSchema), controller.search);
  router.post('/recalculate', validateBody(recalculateRouteSchema), controller.recalculate);

  return router;
}
