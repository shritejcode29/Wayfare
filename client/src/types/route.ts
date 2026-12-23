export type TransportMode =
  'train' | 'metro' | 'bus' | 'cab' | 'auto' | 'walk' | 'flight' | 'self-drive';

export type RouteLabel =
  | 'Recommended'
  | 'Cheapest'
  | 'Fastest'
  | 'Fewest changes'
  | 'Within my budget'
  | 'Within your budget'
  | 'Over your budget';

export interface RoutePlace {
  name: string;
  lat: number;
  lng: number;
  osmPlaceId?: string;
  category: string;
}

export interface RouteLeg {
  mode: TransportMode;
  fromPlace: RoutePlace;
  toPlace: RoutePlace;
  distanceKm: number;
  durationMin: number;
  fareMin: number;
  fareMax: number;
  comfortScore: number;
  switchableModes: TransportMode[];
  polyline?: string;
  dataConfidence?: 'provider' | 'scheduled' | 'unverified' | 'estimated';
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

export interface ScoredRoute {
  legs: RouteLeg[];
  totalDurationMin: number;
  totalFareMin: number;
  totalFareMax: number;
  changes: number;
  labels: RouteLabel[];
  comfortScoreAvg: number;
  fareLabel: 'approx.';
  withinBudget: boolean;
  recommendationScore: number;
}

export interface RouteSearchResponse {
  routes: ScoredRoute[];
  bestWithinBudget: ScoredRoute | null;
  meta: {
    fareLabel: 'approx.';
    travellers: number;
    budget: number;
    currency: string;
  };
}

export interface RecalculateRouteResponse {
  route: ScoredRoute;
  budgetWarning: boolean;
  fareLabel: 'approx.';
  estimatedTotal: {
    min: number;
    max: number;
    perPersonMin: number;
    perPersonMax: number;
    currency: string;
    isApprox: true;
  };
}

export interface ExplorePlace {
  id: string;
  osmPlaceId?: string;
  name: string;
  category: string;
  note?: string;
  address?: string;
  rating?: number | null;
  distanceFromRouteKm?: number;
  detourMin?: number;
  lat: number;
  lng: number;
}

export interface AlongRoutePlacesResponse {
  places: ExplorePlace[];
  sampledPointsCount: number;
  cached: boolean;
}

export interface PlannerDay {
  day: number;
  title: string;
  items: string[];
}
