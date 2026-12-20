import { type HydratedDocument, model, Schema, type Types } from 'mongoose';
import type { IEstimatedTotal, IItineraryDay, IPlace, IRoute } from '../types/domain.js';
import { EmbeddedPlaceSchema } from './Place.model.js';
import { RouteSchema } from './Route.model.js';

export interface ITripDoc {
  user: Types.ObjectId;
  from: IPlace;
  to: IPlace;
  date: Date;
  travellers: number;
  budget: number;
  selectedRoute: IRoute;
  routeDay: number;
  itinerary: IItineraryDay[];
  addedPlaces: IPlace[];
  estimatedTotal: IEstimatedTotal;
  shareToken?: string;
}

const ItineraryDaySchema = new Schema<IItineraryDay>(
  {
    day: {
      type: Number,
      required: true,
      min: 1,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    places: {
      type: [EmbeddedPlaceSchema],
      default: [],
    },
  },
  { _id: false },
);

const EstimatedTotalSchema = new Schema<IEstimatedTotal>(
  {
    min: { type: Number, required: true, min: 0 },
    max: { type: Number, required: true, min: 0 },
    perPersonMin: { type: Number, required: true, min: 0 },
    perPersonMax: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, default: 'INR' },
    isApprox: { type: Boolean, required: true, default: true },
  },
  { _id: false },
);

export const TripSchema = new Schema<ITripDoc>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    from: {
      type: EmbeddedPlaceSchema,
      required: true,
    },
    to: {
      type: EmbeddedPlaceSchema,
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    travellers: {
      type: Number,
      required: true,
      min: 1,
      max: 50,
    },
    budget: {
      type: Number,
      required: true,
      min: 0,
    },
    selectedRoute: {
      type: RouteSchema,
      required: true,
    },
    routeDay: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    itinerary: {
      type: [ItineraryDaySchema],
      default: [],
    },
    addedPlaces: {
      type: [EmbeddedPlaceSchema],
      default: [],
    },
    estimatedTotal: {
      type: EstimatedTotalSchema,
      required: true,
    },
    shareToken: {
      type: String,
      minlength: 32,
    },
  },
  {
    timestamps: true,
  },
);

TripSchema.index({ user: 1, createdAt: -1 });
TripSchema.index({ user: 1, date: 1 });
TripSchema.index({ 'from.name': 1, 'to.name': 1 });
TripSchema.index({ shareToken: 1 }, { unique: true, sparse: true });

export type TripDocument = HydratedDocument<ITripDoc>;
export const TripModel = model<ITripDoc>('Trip', TripSchema);
