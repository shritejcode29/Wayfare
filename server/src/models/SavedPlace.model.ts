import { type HydratedDocument, model, Schema, type Types } from 'mongoose';
import type { IPlace } from '../types/domain.js';
import { placeDefinition } from './Place.model.js';

export interface ISavedPlaceDoc extends IPlace {
  user: Types.ObjectId;
}

export const SavedPlaceSchema = new Schema<ISavedPlaceDoc>(
  {
    ...placeDefinition,
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true },
);

SavedPlaceSchema.index({ user: 1, createdAt: -1 });
SavedPlaceSchema.index({ user: 1, googlePlaceId: 1 }, { sparse: true });

export type SavedPlaceDocument = HydratedDocument<ISavedPlaceDoc>;
export const SavedPlaceModel = model<ISavedPlaceDoc>('SavedPlace', SavedPlaceSchema);
