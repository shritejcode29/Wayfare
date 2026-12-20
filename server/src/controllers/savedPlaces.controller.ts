import type { NextFunction, Request, Response } from 'express';
import type { SavedPlaceInput } from '../schemas/savedPlace.schema.js';
import type { SavedPlacesService } from '../services/savedPlaces.service.js';

interface PlaceIdParams {
  placeId: string;
}

export function createSavedPlacesController(service: SavedPlacesService) {
  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const places = await service.list(req.user!.id);
        res.status(200).json({ places });
      } catch (error) {
        next(error);
      }
    },
    create: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const place = await service.create(req.user!.id, req.body as SavedPlaceInput);
        res.status(201).json({ place });
      } catch (error) {
        next(error);
      }
    },
    update: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { placeId } = res.locals.validatedParams as PlaceIdParams;
        const place = await service.update(req.user!.id, placeId, req.body as SavedPlaceInput);
        res.status(200).json({ place });
      } catch (error) {
        next(error);
      }
    },
    delete: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { placeId } = res.locals.validatedParams as PlaceIdParams;
        await service.delete(req.user!.id, placeId);
        res.status(200).json({ message: 'Saved place deleted' });
      } catch (error) {
        next(error);
      }
    },
  };
}
