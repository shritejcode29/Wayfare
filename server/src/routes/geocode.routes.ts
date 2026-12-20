import { Router } from 'express';
import { createGeocodeController } from '../controllers/geocode.controller.js';
import { validateQuery } from '../middleware/validate.middleware.js';
import { geocodeReverseQuerySchema, geocodeSearchQuerySchema } from '../schemas/geocode.schema.js';
import type { GeocodeService } from '../services/geocode.service.js';

export function createGeocodeRouter(geocodeService: GeocodeService): Router {
  const router = Router();
  const controller = createGeocodeController(geocodeService);

  router.get('/search', validateQuery(geocodeSearchQuerySchema), controller.search);
  router.get('/reverse', validateQuery(geocodeReverseQuerySchema), controller.reverse);

  return router;
}
