export interface PickedPlace {
  name: string;
  lat: number | null;
  lng: number | null;
  googlePlaceId?: string;
}

export interface TripSearchParams {
  from: PickedPlace;
  to: PickedPlace;
  date: string;
  travellers: number;
  budget: number;
}
