import crypto from 'node:crypto';
import { TripModel } from '../models/Trip.model.js';
import type { TripMutationInput } from '../schemas/trip.schema.js';
import { AppError } from '../middleware/errorHandler.js';

export interface TripsService {
  create(userId: string, input: TripMutationInput): Promise<unknown>;
  list(userId: string): Promise<unknown[]>;
  get(userId: string, tripId: string): Promise<unknown>;
  update(userId: string, tripId: string, input: TripMutationInput): Promise<unknown>;
  delete(userId: string, tripId: string): Promise<void>;
  getShared(shareToken: string): Promise<unknown>;
}

function calculateEstimatedTotal(input: TripMutationInput) {
  return {
    min: input.selectedRoute.totalFareMin * input.travellers,
    max: input.selectedRoute.totalFareMax * input.travellers,
    perPersonMin: input.selectedRoute.totalFareMin,
    perPersonMax: input.selectedRoute.totalFareMax,
    currency: 'INR',
    isApprox: true as const,
  };
}

export class MongooseTripsService implements TripsService {
  async create(userId: string, input: TripMutationInput): Promise<unknown> {
    const trip = await TripModel.create({
      ...input,
      user: userId,
      shareToken: crypto.randomBytes(24).toString('hex'),
      estimatedTotal: calculateEstimatedTotal(input),
    });
    return trip.toJSON();
  }

  async list(userId: string): Promise<unknown[]> {
    const trips = await TripModel.find({ user: userId }).sort({ date: 1, createdAt: -1 });
    return Promise.all(
      trips.map(async (trip) => {
        if (!trip.shareToken) {
          trip.shareToken = crypto.randomBytes(24).toString('hex');
          await trip.save();
        }
        return trip.toJSON();
      }),
    );
  }

  async get(userId: string, tripId: string): Promise<unknown> {
    const trip = await TripModel.findOne({ _id: tripId, user: userId }).lean();
    if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
    return trip;
  }

  async update(userId: string, tripId: string, input: TripMutationInput): Promise<unknown> {
    const trip = await TripModel.findOneAndUpdate(
      { _id: tripId, user: userId },
      {
        $set: {
          ...input,
          estimatedTotal: calculateEstimatedTotal(input),
        },
      },
      { new: true, runValidators: true },
    );
    if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
    return trip.toJSON();
  }

  async delete(userId: string, tripId: string): Promise<void> {
    const result = await TripModel.deleteOne({ _id: tripId, user: userId });
    if (result.deletedCount === 0) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
  }

  async getShared(shareToken: string): Promise<unknown> {
    const trip = await TripModel.findOne({ shareToken }).lean();
    if (!trip) throw new AppError('Shared trip not found', 404, 'TRIP_NOT_FOUND');
    return Object.fromEntries(Object.entries(trip).filter(([key]) => key !== 'user'));
  }
}
