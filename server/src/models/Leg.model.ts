import { Schema } from 'mongoose';
import { type ILeg, TRANSPORT_MODES } from '../types/domain.js';
import { EmbeddedPlaceSchema } from './Place.model.js';

export const LegSchema = new Schema<ILeg>(
  {
    mode: {
      type: String,
      enum: TRANSPORT_MODES,
      required: true,
    },
    fromPlace: {
      type: EmbeddedPlaceSchema,
      required: true,
    },
    toPlace: {
      type: EmbeddedPlaceSchema,
      required: true,
    },
    distanceKm: {
      type: Number,
      required: true,
      min: 0,
    },
    durationMin: {
      type: Number,
      required: true,
      min: 0,
    },
    fareMin: {
      type: Number,
      required: true,
      min: 0,
    },
    fareMax: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator(value: number) {
          return value >= Number(this.get('fareMin'));
        },
        message: 'fareMax must be greater than or equal to fareMin',
      },
    },
    comfortScore: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    switchableModes: {
      type: [String],
      enum: TRANSPORT_MODES,
      default: [],
    },
    polyline: {
      type: String,
      default: undefined,
    },
    dataConfidence: {
      type: String,
      enum: ['provider', 'estimated'],
      required: true,
      default: 'estimated',
    },
  },
  { _id: false },
);
