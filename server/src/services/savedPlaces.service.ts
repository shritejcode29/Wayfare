import { SavedPlaceModel } from '../models/SavedPlace.model.js';
import { UserModel } from '../models/User.model.js';
import type { SavedPlaceInput } from '../schemas/savedPlace.schema.js';
import { AppError } from '../middleware/errorHandler.js';

export interface SavedPlacesService {
  list(userId: string): Promise<unknown[]>;
  create(userId: string, input: SavedPlaceInput): Promise<unknown>;
  update(userId: string, placeId: string, input: SavedPlaceInput): Promise<unknown>;
  delete(userId: string, placeId: string): Promise<void>;
}

function serializePlace(place: {
  _id: { toString(): string };
  name: string;
  lat: number;
  lng: number;
  googlePlaceId?: string;
  category: string;
  createdAt?: Date;
}) {
  return {
    id: place._id.toString(),
    name: place.name,
    lat: place.lat,
    lng: place.lng,
    googlePlaceId: place.googlePlaceId,
    category: place.category,
    createdAt: place.createdAt,
  };
}

export class MongooseSavedPlacesService implements SavedPlacesService {
  async list(userId: string): Promise<unknown[]> {
    const places = await SavedPlaceModel.find({ user: userId }).sort({ createdAt: -1 }).lean();
    return places.map(serializePlace);
  }

  async create(userId: string, input: SavedPlaceInput): Promise<unknown> {
    const place = await SavedPlaceModel.create({ ...input, user: userId });
    const user = await UserModel.findByIdAndUpdate(userId, {
      $addToSet: { savedPlaces: place._id },
    });
    if (!user) {
      await place.deleteOne();
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }
    return serializePlace(place);
  }

  async update(userId: string, placeId: string, input: SavedPlaceInput): Promise<unknown> {
    const place = await SavedPlaceModel.findOneAndUpdate(
      { _id: placeId, user: userId },
      { $set: input },
      { new: true, runValidators: true },
    );
    if (!place) throw new AppError('Saved place not found', 404, 'SAVED_PLACE_NOT_FOUND');
    return serializePlace(place);
  }

  async delete(userId: string, placeId: string): Promise<void> {
    const place = await SavedPlaceModel.findOneAndDelete({ _id: placeId, user: userId });
    if (!place) throw new AppError('Saved place not found', 404, 'SAVED_PLACE_NOT_FOUND');
    await UserModel.findByIdAndUpdate(userId, { $pull: { savedPlaces: place._id } });
  }
}
