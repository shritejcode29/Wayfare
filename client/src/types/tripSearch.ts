export interface PickedPlace {
  name: string;
  address?: string;
  lat: number | null;
  lng: number | null;
}

export interface TripSearchParams {
  from: PickedPlace;
  to: PickedPlace;
  date: string;
  departureTime: string;
  travellers: number;
  budget: number;
}
