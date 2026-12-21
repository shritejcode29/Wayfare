import { model, Schema, type Types } from 'mongoose';
import type { TimetableStationInput } from '../schemas/timetable.schema.js';

export interface IStation extends Omit<TimetableStationInput, 'lat' | 'lng'> {
  lat: number;
  lng: number;
  location: {
    type: 'Point';
    coordinates: [number, number];
  };
}

export const StationSchema = new Schema<IStation>(
  {
    stationKey: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    mode: { type: String, enum: ['train', 'bus', 'metro'], required: true },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: true,
      },
    },
    city: { type: String, required: true, trim: true },
    operatorUrl: { type: String, default: undefined },
  },
  { timestamps: true },
);

StationSchema.index({ location: '2dsphere' });
StationSchema.index({ mode: 1, city: 1 });

export type StationId = Types.ObjectId;
export const StationModel = model<IStation>('Station', StationSchema);
