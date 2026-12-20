import type { NextFunction, Request, Response } from 'express';
import type { GeocodeReverseQuery, GeocodeSearchQuery } from '../schemas/geocode.schema.js';
import type { GeocodeService } from '../services/geocode.service.js';

export function createGeocodeController(geocodeService: GeocodeService) {
  return {
    search: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = res.locals.validatedQuery as GeocodeSearchQuery;
        const results = await geocodeService.search(query);
        res.status(200).json({ results });
      } catch (error) {
        next(error);
      }
    },
    reverse: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = res.locals.validatedQuery as GeocodeReverseQuery;
        const place = await geocodeService.reverse(query);
        res.status(200).json({ place });
      } catch (error) {
        next(error);
      }
    },
  };
}
