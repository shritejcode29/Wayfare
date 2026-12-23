export const TRANSPORT_MODES = [
  'train',
  'metro',
  'bus',
  'cab',
  'auto',
  'walk',
  'flight',
  'self-drive',
] as const;

export type TransportMode = (typeof TRANSPORT_MODES)[number];

export const ROUTE_LABELS = [
  'Recommended',
  'Cheapest',
  'Fastest',
  'Fewest changes',
  'Within my budget',
  'Within your budget',
  'Over your budget',
] as const;

export type RouteLabel = (typeof ROUTE_LABELS)[number];

export const PLACE_CATEGORIES = [
  'origin',
  'destination',
  'transit',
  'viewpoint',
  'food',
  'lake',
  'landmark',
  'other',
] as const;

export type PlaceCategory = (typeof PLACE_CATEGORIES)[number];

export interface IPlace {
  name: string;
  lat: number;
  lng: number;
  osmPlaceId?: string;
  category: PlaceCategory;
}

export interface IUser {
  name: string;
  email: string;
  passwordHash: string;
  savedPlaces: string[];
}

export interface ILeg {
  mode: TransportMode;
  fromPlace: IPlace;
  toPlace: IPlace;
  distanceKm: number;
  durationMin: number;
  fareMin: number;
  fareMax: number;
  comfortScore: number;
  switchableModes: TransportMode[];
  polyline?: string;
  dataConfidence: 'provider' | 'scheduled' | 'unverified' | 'estimated';
  scheduledDepartureAt?: string;
  scheduledArrivalAt?: string;
  nextDepartures?: Array<{
    departureAt: string;
    arrivalAt: string;
    serviceName: string;
  }>;
  scheduledFrequency?: {
    firstTrain: string;
    lastTrain: string;
    headwayPeakMin: [number, number];
    headwayOffPeakMin: [number, number];
  };
  bookingUrl?: string;
}

export interface IRoute {
  legs: ILeg[];
  totalDurationMin: number;
  totalFareMin: number;
  totalFareMax: number;
  changes: number;
  labels: RouteLabel[];
}

export interface IItineraryDay {
  day: number;
  title: string;
  notes?: string;
  places: IPlace[];
}

export interface IEstimatedTotal {
  min: number;
  max: number;
  perPersonMin: number;
  perPersonMax: number;
  currency: string;
  isApprox: true;
}

export interface ITrip {
  user: string;
  from: IPlace;
  to: IPlace;
  date: Date;
  travellers: number;
  budget: number;
  selectedRoute: IRoute;
  itinerary: IItineraryDay[];
  addedPlaces: IPlace[];
  estimatedTotal: IEstimatedTotal;
}

export interface IFareConfig {
  mode: TransportMode;
  baseFare: number;
  perKmRate: number;
  speedKmh: number;
  comfortScore: number;
  varianceFactor: number;
  currency: string;
  isActive: boolean;
}
