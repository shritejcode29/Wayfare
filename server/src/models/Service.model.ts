import { model, Schema, Types } from 'mongoose';
import type { TimetableServiceInput } from '../schemas/timetable.schema.js';

export interface IService extends Omit<TimetableServiceInput, 'stops' | 'daysOfOperation'> {
  daysOfOperation: TimetableServiceInput['daysOfOperation'] | null;
  stops: Array<{
    station: Types.ObjectId;
    sequence: number;
    arrivalTime: string | null;
    departureTime: string | null;
    arrivalDaysOffset: number;
  }>;
}

const ServiceStopSchema = new Schema<IService['stops'][number]>(
  {
    station: { type: Schema.Types.ObjectId, ref: 'Station', required: true },
    sequence: { type: Number, required: true, min: 1 },
    arrivalTime: { type: String, default: null },
    departureTime: { type: String, default: null },
    arrivalDaysOffset: { type: Number, min: 0, max: 7, default: 0 },
  },
  { _id: false },
);

export const ServiceSchema = new Schema<IService>(
  {
    serviceKey: { type: String, required: true, unique: true, trim: true },
    operator: { type: String, required: true, trim: true },
    mode: { type: String, enum: ['train', 'bus', 'metro'], required: true },
    number: { type: String, trim: true },
    name: { type: String, required: true, trim: true },
    stops: {
      type: [ServiceStopSchema],
      required: true,
      validate: [
        (stops: unknown[]) => stops.length >= 2,
        'Service must include at least two stops',
      ],
    },
    daysOfOperation: {
      type: [String],
      enum: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
      required: false,
      default: undefined,
    },
    fareHint: { type: Number, min: 0 },
    sourceNote: { type: String, required: true, trim: true },
    verified: { type: Boolean, required: true, default: false },
    operatorUrl: { type: String, default: undefined },
    frequencyBased: { type: Boolean, default: false },
    firstTrain: { type: String, default: undefined },
    lastTrain: { type: String, default: undefined },
    headwayPeakMin: { type: [Number], default: undefined },
    headwayOffPeakMin: { type: [Number], default: undefined },
    travelTimeMin: { type: Number, min: 1, max: 1440, default: undefined },
  },
  { timestamps: true },
);

ServiceSchema.index({ verified: 1, mode: 1 });
ServiceSchema.index({ 'stops.station': 1 });

export const ServiceModel = model<IService>('Service', ServiceSchema);
