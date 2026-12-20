import { Router } from 'express';
import { createSavedPlacesController } from '../controllers/savedPlaces.controller.js';
import { createRequireAuth } from '../middleware/auth.middleware.js';
import { validateBody, validateParams } from '../middleware/validate.middleware.js';
import { savedPlaceIdParamsSchema, savedPlaceSchema } from '../schemas/savedPlace.schema.js';
import type { AuthService } from '../services/auth.service.js';
import type { SavedPlacesService } from '../services/savedPlaces.service.js';

export function createSavedPlacesRouter(
  service: SavedPlacesService,
  authService: AuthService,
): Router {
  const router = Router();
  const controller = createSavedPlacesController(service);

  router.use(createRequireAuth(authService));
  router.get('/saved', controller.list);
  router.post('/saved', validateBody(savedPlaceSchema), controller.create);
  router.put(
    '/saved/:placeId',
    validateParams(savedPlaceIdParamsSchema),
    validateBody(savedPlaceSchema),
    controller.update,
  );
  router.delete('/saved/:placeId', validateParams(savedPlaceIdParamsSchema), controller.delete);

  return router;
}
