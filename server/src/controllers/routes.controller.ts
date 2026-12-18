import type { NextFunction, Request, Response } from 'express';
import type { RecalculateRouteInput, RouteSearchInput } from '../schemas/routeSearch.schema.js';
import type { RouteEngineService } from '../services/routeEngine.service.js';

/** Builds Express controllers for /api/routes endpoints. */
export function createRoutesController(routeEngine: RouteEngineService) {
  return {
    search: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await routeEngine.searchRoutes(req.body as RouteSearchInput);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },

    recalculate: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await routeEngine.recalculateRoute(req.body as RecalculateRouteInput);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },
  };
}
