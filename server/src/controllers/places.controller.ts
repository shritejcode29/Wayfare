import type { NextFunction, Request, Response } from 'express';
import type { AlongRouteQuery } from '../schemas/places.schema.js';
import type { PlacesService } from '../services/places.service.js';

/** Builds Express controllers for /api/places endpoints. */
export function createPlacesController(placesService: PlacesService) {
  return {
    alongRoute: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = res.locals.validatedQuery as AlongRouteQuery;
        const result = await placesService.findAlongRoute(query);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },
  };
}
