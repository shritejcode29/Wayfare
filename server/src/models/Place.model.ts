import { type HydratedDocument, model, Schema } from 'mongoose';
import { type IPlace, PLACE_CATEGORIES } from '../types/domain.js';

export const placeDefinition = {
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200,
  },
  lat: {
    type: Number,
    required: true,
    min: -90,
    max: 90,
  },
  lng: {
    type: Number,
    required: true,
    min: -180,
    max: 180,
  },
  googlePlaceId: {
    type: String,
    trim: true,
    maxlength: 255,
  },
  category: {
    type: String,
    enum: PLACE_CATEGORIES,
    default: 'other',
    required: true,
  },
} as const;

export const EmbeddedPlaceSchema = new Schema<IPlace>(placeDefinition, { _id: false });

export const PlaceSchema = new Schema<IPlace>(placeDefinition, {
  timestamps: true,
});

PlaceSchema.index({ googlePlaceId: 1 }, { unique: true, sparse: true });
PlaceSchema.index({ lat: 1, lng: 1 });
PlaceSchema.index({ category: 1 });

export type PlaceDocument = HydratedDocument<IPlace>;
export const PlaceModel = model<IPlace>('Place', PlaceSchema);
