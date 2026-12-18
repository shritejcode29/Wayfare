import { Router } from 'express';
import { createMapsController } from '../controllers/maps.controller.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { mapsLegRequestSchema } from '../schemas/maps.schema.js';
import type { MapsService } from '../services/maps.service.js';

/** Builds /api/maps router with Zod validation. */
export function createMapsRouter(mapsService: MapsService): Router {
  const router = Router();
  const controller = createMapsController(mapsService);

  router.post('/leg', validateBody(mapsLegRequestSchema), controller.computeLeg);

  return router;
}
