import type { NextFunction, Request, Response } from 'express';
import type { TripMutationInput } from '../schemas/trip.schema.js';
import type { TripsService } from '../services/trips.service.js';

interface TripIdParams {
  tripId: string;
}

interface ShareTokenParams {
  shareToken: string;
}

export function createTripsController(tripsService: TripsService) {
  return {
    create: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const trip = await tripsService.create(req.user!.id, req.body as TripMutationInput);
        res.status(201).json({ trip });
      } catch (error) {
        next(error);
      }
    },
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const trips = await tripsService.list(req.user!.id);
        res.status(200).json({ trips });
      } catch (error) {
        next(error);
      }
    },
    get: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { tripId } = res.locals.validatedParams as TripIdParams;
        const trip = await tripsService.get(req.user!.id, tripId);
        res.status(200).json({ trip });
      } catch (error) {
        next(error);
      }
    },
    update: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { tripId } = res.locals.validatedParams as TripIdParams;
        const trip = await tripsService.update(req.user!.id, tripId, req.body as TripMutationInput);
        res.status(200).json({ trip });
      } catch (error) {
        next(error);
      }
    },
    delete: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { tripId } = res.locals.validatedParams as TripIdParams;
        await tripsService.delete(req.user!.id, tripId);
        res.status(200).json({ message: 'Trip deleted' });
      } catch (error) {
        next(error);
      }
    },
    shared: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { shareToken } = res.locals.validatedParams as ShareTokenParams;
        const trip = await tripsService.getShared(shareToken);
        res.status(200).json({ trip });
      } catch (error) {
        next(error);
      }
    },
  };
}
