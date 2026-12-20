import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest } from '../lib/api.ts';
import type { TripRecord } from '../types/trip.ts';

export default function SharedTripPage() {
  const { shareToken } = useParams();
  const [trip, setTrip] = useState<TripRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!shareToken) return;
    apiRequest<{ trip: TripRecord }>(`/api/trips/shared/${shareToken}`)
      .then((response) => setTrip(response.trip))
      .catch((requestError: unknown) =>
        setError(
          requestError instanceof Error ? requestError.message : 'Unable to load shared trip.',
        ),
      );
  }, [shareToken]);

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <p role="alert" className="rounded-card bg-wayfare-surface p-6 text-wayfare-amberText">
          {error}
        </p>
      </main>
    );
  }
  if (!trip) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 text-sm text-wayfare-textSecondary">
        Loading shared trip…
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <header className="rounded-card border border-wayfare-mintBorder bg-wayfare-surface p-6">
        <p className="text-sm font-medium text-wayfare-teal">Shared itinerary · read only</p>
        <h1 className="mt-1 text-3xl font-bold text-wayfare-text">
          {trip.from.name} → {trip.to.name}
        </h1>
        <p className="mt-2 text-sm text-wayfare-textSecondary">
          {new Date(trip.date).toLocaleDateString()} · {trip.travellers} traveller(s)
        </p>
        <p className="mt-3 text-lg font-semibold text-wayfare-teal">
          Estimated transport total: approx. ₹{trip.estimatedTotal.min.toLocaleString('en-IN')}–₹
          {trip.estimatedTotal.max.toLocaleString('en-IN')}
        </p>
      </header>
      <section className="mt-5 rounded-card border border-wayfare-mintBorder bg-wayfare-surface p-6">
        <h2 className="text-lg font-semibold text-wayfare-text">Route · Day {trip.routeDay}</h2>
        <ol className="mt-3 space-y-2 text-sm text-wayfare-textSecondary">
          {trip.selectedRoute.legs.map((leg, index) => (
            <li key={`${leg.mode}-${index}`}>
              {leg.mode}: {leg.fromPlace.name} → {leg.toPlace.name} · approx. ₹{leg.fareMin}–₹
              {leg.fareMax}
            </li>
          ))}
        </ol>
      </section>
      <section className="mt-5 rounded-card border border-wayfare-mintBorder bg-wayfare-surface p-6">
        <h2 className="text-lg font-semibold text-wayfare-text">Itinerary</h2>
        <div className="mt-3 space-y-4">
          {trip.itinerary.map((day) => (
            <div key={day.day} className="border-l-2 border-wayfare-mintBorder pl-4">
              <h3 className="font-semibold text-wayfare-text">
                Day {day.day}: {day.title}
              </h3>
              {day.notes && <p className="text-sm text-wayfare-textSecondary">{day.notes}</p>}
              <ul className="mt-1 list-inside list-disc text-sm text-wayfare-textSecondary">
                {day.places.map((place, index) => (
                  <li key={`${place.name}-${index}`}>{place.name}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <p className="mt-4 text-xs text-wayfare-textSecondary">
        Fares are approximate only. Wayfare does not book tickets.
      </p>
      <Link
        to="/"
        className="mt-5 inline-flex min-h-touch items-center rounded-input bg-wayfare-teal px-4 text-sm text-white"
      >
        Plan your own trip
      </Link>
    </main>
  );
}
