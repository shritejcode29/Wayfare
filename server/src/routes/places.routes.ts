import { Router } from 'express';
import { createPlacesController } from '../controllers/places.controller.js';
import { validateQuery } from '../middleware/validate.middleware.js';
import { alongRouteQuerySchema } from '../schemas/places.schema.js';
import type { PlacesService } from '../services/places.service.js';

/** Builds /api/places router with Zod query validation. */
export function createPlacesRouter(placesService: PlacesService): Router {
  const router = Router();
  const controller = createPlacesController(placesService);

  router.get('/along-route', validateQuery(alongRouteQuerySchema), controller.alongRoute);

  return router;
}
