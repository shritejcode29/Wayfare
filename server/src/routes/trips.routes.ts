import { Router } from 'express';
import { createTripsController } from '../controllers/trips.controller.js';
import { createRequireAuth } from '../middleware/auth.middleware.js';
import { validateBody, validateParams } from '../middleware/validate.middleware.js';
import {
  shareTokenParamsSchema,
  tripIdParamsSchema,
  tripMutationSchema,
} from '../schemas/trip.schema.js';
import type { AuthService } from '../services/auth.service.js';
import type { TripsService } from '../services/trips.service.js';

export function createTripsRouter(service: TripsService, authService: AuthService): Router {
  const router = Router();
  const controller = createTripsController(service);

  router.get('/shared/:shareToken', validateParams(shareTokenParamsSchema), controller.shared);

  router.use(createRequireAuth(authService));
  router.post('/', validateBody(tripMutationSchema), controller.create);
  router.get('/', controller.list);
  router.get('/:tripId', validateParams(tripIdParamsSchema), controller.get);
  router.put(
    '/:tripId',
    validateParams(tripIdParamsSchema),
    validateBody(tripMutationSchema),
    controller.update,
  );
  router.delete('/:tripId', validateParams(tripIdParamsSchema), controller.delete);

  return router;
}
