import { Schema } from 'mongoose';
import { type ILeg, TRANSPORT_MODES } from '../types/domain.js';
import { EmbeddedPlaceSchema } from './Place.model.js';

const ScheduledFrequencySchema = new Schema(
  {
    firstTrain: { type: String, required: true },
    lastTrain: { type: String, required: true },
    headwayPeakMin: { type: [Number], required: true },
    headwayOffPeakMin: { type: [Number], required: true },
  },
  { _id: false },
);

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
      enum: ['provider', 'scheduled', 'unverified', 'estimated'],
      required: true,
      default: 'estimated',
    },
    scheduledDepartureAt: { type: String, default: undefined },
    scheduledArrivalAt: { type: String, default: undefined },
    nextDepartures: {
      type: [
        new Schema(
          {
            departureAt: { type: String, required: true },
            arrivalAt: { type: String, required: true },
            serviceName: { type: String, required: true },
          },
          { _id: false },
        ),
      ],
      default: undefined,
    },
    scheduledFrequency: {
      type: ScheduledFrequencySchema,
      default: undefined,
    },
    bookingUrl: { type: String, default: undefined },
  },
  { _id: false },
);
