import type { NextFunction, Request, Response } from 'express';
import type { MapsLegRequest } from '../schemas/maps.schema.js';
import type { MapsService } from '../services/maps.service.js';

/** Builds Express controllers for /api/maps endpoints. */
export function createMapsController(mapsService: MapsService) {
  return {
    computeLeg: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const leg = await mapsService.computeLeg(req.body as MapsLegRequest);
        res.status(200).json({ leg });
      } catch (error) {
        next(error);
      }
    },
  };
}
