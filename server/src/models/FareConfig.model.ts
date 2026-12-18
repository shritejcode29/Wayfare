import { type HydratedDocument, model, Schema } from 'mongoose';
import { type IFareConfig, TRANSPORT_MODES } from '../types/domain.js';

export const FareConfigSchema = new Schema<IFareConfig>(
  {
    mode: {
      type: String,
      enum: TRANSPORT_MODES,
      required: true,
    },
    baseFare: {
      type: Number,
      required: true,
      min: 0,
    },
    perKmRate: {
      type: Number,
      required: true,
      min: 0,
    },
    speedKmh: {
      type: Number,
      required: true,
      min: 0.1,
    },
    comfortScore: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    varianceFactor: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
      default: 0.15,
    },
    currency: {
      type: String,
      required: true,
      trim: true,
      default: 'INR',
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

FareConfigSchema.index({ mode: 1 }, { unique: true });
FareConfigSchema.index({ isActive: 1 });

export type FareConfigDocument = HydratedDocument<IFareConfig>;
export const FareConfigModel = model<IFareConfig>('FareConfig', FareConfigSchema);
