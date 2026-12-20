import { Schema } from 'mongoose';
import { type IRoute, ROUTE_LABELS } from '../types/domain.js';
import { LegSchema } from './Leg.model.js';

export const RouteSchema = new Schema<IRoute>(
  {
    legs: {
      type: [LegSchema],
      required: true,
      validate: {
        validator(legs: IRoute['legs']) {
          return Array.isArray(legs) && legs.length >= 1;
        },
        message: 'Route must contain at least one leg',
      },
    },
    totalDurationMin: {
      type: Number,
      required: true,
      min: 0,
    },
    totalFareMin: {
      type: Number,
      required: true,
      min: 0,
    },
    totalFareMax: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator(value: number) {
          return value >= Number(this.get('totalFareMin'));
        },
        message: 'totalFareMax must be greater than or equal to totalFareMin',
      },
    },
    changes: {
      type: Number,
      required: true,
      min: 0,
    },
    labels: {
      type: [String],
      enum: ROUTE_LABELS,
      default: [],
    },
  },
  { _id: false },
);
