import type { RouteLeg, RouteLabel, RoutePlace } from './route.ts';

export interface TripDay {
  day: number;
  title: string;
  notes?: string;
  places: RoutePlace[];
}

export interface TripRecord {
  _id: string;
  from: RoutePlace;
  to: RoutePlace;
  date: string;
  travellers: number;
  budget: number;
  selectedRoute: {
    legs: RouteLeg[];
    totalDurationMin: number;
    totalFareMin: number;
    totalFareMax: number;
    changes: number;
    labels: RouteLabel[];
  };
  routeDay: number;
  itinerary: TripDay[];
  addedPlaces: RoutePlace[];
  estimatedTotal: {
    min: number;
    max: number;
    perPersonMin: number;
    perPersonMax: number;
    currency: string;
    isApprox: true;
  };
  shareToken: string;
  createdAt: string;
  updatedAt: string;
}

export interface TripMutationPayload {
  from: RoutePlace;
  to: RoutePlace;
  date: string;
  travellers: number;
  budget: number;
  selectedRoute: TripRecord['selectedRoute'];
  routeDay: number;
  itinerary: TripDay[];
  addedPlaces: RoutePlace[];
}
