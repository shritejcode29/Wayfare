import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth.ts';
import { apiRequest } from '../lib/api.ts';
import type { ExplorePlace, ScoredRoute } from '../types/route.ts';
import type { TripMutationPayload } from '../types/trip.ts';

interface TripPlannerPanelProps {
  fromName: string;
  toName: string;
  date: string;
  travellers: number;
  budget: number;
  selectedRoute: ScoredRoute | null;
  addedPlaces: ExplorePlace[];
  onRemovePlace: (placeId: string) => void;
}

export default function TripPlannerPanel({
  fromName,
  toName,
  date,
  travellers,
  budget,
  selectedRoute,
  addedPlaces,
  onRemovePlace,
}: TripPlannerPanelProps) {
  const { user } = useAuth();
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [routeDay, setRouteDay] = useState(1);
  const [itineraryDays, setItineraryDays] = useState([{ day: 1, title: 'Day 1', notes: '' }]);
  const [placeDays, setPlaceDays] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  const handleSaveTrip = async () => {
    if (!selectedRoute) return;
    if (!user) {
      setSaveMessage('Sign in to save trips to your account.');
      return;
    }

    const toPlace = (
      place: {
        name: string;
        lat: number;
        lng: number;
        googlePlaceId?: string;
        category?: string;
      },
      fallbackCategory: 'origin' | 'destination' | 'other',
    ) => {
      const categories = [
        'origin',
        'destination',
        'transit',
        'viewpoint',
        'food',
        'lake',
        'landmark',
        'other',
      ];
      const category = place.category ?? '';
      return {
        name: place.name,
        lat: place.lat,
        lng: place.lng,
        googlePlaceId: place.googlePlaceId,
        category: categories.includes(category) ? category : fallbackCategory,
      };
    };

    const payload: TripMutationPayload = {
      from: toPlace(selectedRoute.legs[0].fromPlace, 'origin'),
      to: toPlace(selectedRoute.legs[selectedRoute.legs.length - 1].toPlace, 'destination'),
      date,
      travellers,
      budget,
      selectedRoute: {
        legs: selectedRoute.legs,
        totalDurationMin: selectedRoute.totalDurationMin,
        totalFareMin: selectedRoute.totalFareMin,
        totalFareMax: selectedRoute.totalFareMax,
        changes: selectedRoute.changes,
        labels: selectedRoute.labels,
      },
      routeDay,
      itinerary: itineraryDays.map((day) => ({
        ...day,
        notes: day.notes || undefined,
        places: addedPlaces
          .filter((place) => (placeDays[place.id] ?? 1) === day.day)
          .map((place) => toPlace(place, 'other')),
      })),
      addedPlaces: addedPlaces.map((place) => toPlace(place, 'other')),
    };

    setSaving(true);
    setSaveMessage(null);
    try {
      const { trip } = await apiRequest<{ trip: { _id: string } }>('/api/trips', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSaveMessage(`Trip saved. ${user.name}, manage it in My trips.`);
      setSaved(Boolean(trip._id));
    } catch (error) {
      setSaveMessage(error instanceof Error ? error.message : 'Unable to save this trip.');
    } finally {
      setSaving(false);
    }
  };

  const groupMin = (selectedRoute?.totalFareMin ?? 0) * travellers;
  const groupMax = (selectedRoute?.totalFareMax ?? 0) * travellers;
  const addItineraryDay = () => {
    setItineraryDays((days) => [
      ...days,
      { day: days.length + 1, title: `Day ${days.length + 1}`, notes: '' },
    ]);
  };

  return (
    <section
      aria-label="My trip planner"
      className="mt-10 rounded-card bg-wayfare-text p-6 text-white shadow-md sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/15 pb-5">
        <div className="space-y-1">
          <span className="inline-block rounded-full bg-wayfare-teal px-3 py-1 text-xs font-medium text-white">
            My trip planner
          </span>
          <h2 className="text-xl font-bold tracking-tight">
            {fromName} → {toName}
          </h2>
          <p className="text-xs font-light text-white/75">
            {date} · {travellers} traveller(s)
          </p>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-xs font-light text-white/75">Estimated transport total</p>
          {selectedRoute ? (
            <>
              <p className="text-xl font-bold text-wayfare-mintLight">
                approx. ₹{groupMin.toLocaleString('en-IN')}–₹{groupMax.toLocaleString('en-IN')}
              </p>
              <p className="text-xs font-light text-white/70">
                for {travellers} traveller(s) · approx. ₹
                {selectedRoute.totalFareMin.toLocaleString('en-IN')}–₹
                {selectedRoute.totalFareMax.toLocaleString('en-IN')} / person
              </p>
            </>
          ) : (
            <p className="text-sm text-white/75">Select a route above</p>
          )}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-wayfare-mintLight">
            Day {routeDay} · Travel &amp; route legs
          </h3>
          <label className="flex items-center gap-2 text-xs text-white/75">
            Travel route day
            <select
              aria-label="Travel route day"
              value={routeDay}
              onChange={(event) => setRouteDay(Number(event.target.value))}
              className="min-h-touch rounded-input border border-white/20 bg-wayfare-text px-2 text-white"
            >
              {itineraryDays.map((day) => (
                <option key={day.day} value={day.day}>
                  {day.title}
                </option>
              ))}
            </select>
          </label>
          {selectedRoute ? (
            <ol className="space-y-2 text-sm font-light text-white/90">
              {selectedRoute.legs.map((leg, idx) => (
                <li key={idx} className="rounded-input bg-white/10 px-3.5 py-2.5">
                  <span className="font-medium capitalize text-wayfare-mintLight">{leg.mode}:</span>{' '}
                  {leg.fromPlace.name} to {leg.toPlace.name} ({leg.durationMin} min · approx. ₹
                  {leg.fareMin}–₹{leg.fareMax})
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm font-light text-white/70">No route selected yet.</p>
          )}
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-wayfare-mintLight">
            Itinerary days · Added stops &amp; notes
          </h3>
          <div className="space-y-3">
            {itineraryDays.map((day) => (
              <label key={day.day} className="block space-y-1 text-xs text-white/75">
                {day.title} notes
                <input
                  aria-label={`${day.title} notes`}
                  value={day.notes}
                  onChange={(event) =>
                    setItineraryDays((days) =>
                      days.map((item) =>
                        item.day === day.day ? { ...item, notes: event.target.value } : item,
                      ),
                    )
                  }
                  placeholder="Add plans or notes for this day"
                  className="min-h-touch w-full rounded-input border border-white/20 bg-white/10 px-3 text-sm text-white placeholder:text-white/50"
                />
              </label>
            ))}
            <button
              type="button"
              onClick={addItineraryDay}
              className="min-h-touch rounded-input border border-white/25 px-3 text-xs text-white hover:bg-white/10"
            >
              Add itinerary day
            </button>
          </div>
          <ul className="space-y-2 text-sm font-light text-white/90">
            {addedPlaces.map((place) => (
              <li key={place.id} className="rounded-input bg-white/10 px-3.5 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    <strong className="font-medium text-wayfare-mintLight">{place.name}</strong> ·{' '}
                    {place.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemovePlace(place.id)}
                    className="min-h-touch px-2 text-xs text-white/75 hover:text-white"
                  >
                    Remove
                  </button>
                </div>
                <label className="mt-1 flex items-center gap-2 text-xs text-white/70">
                  Assign to
                  <select
                    aria-label={`Assign ${place.name} to day`}
                    value={placeDays[place.id] ?? 1}
                    onChange={(event) =>
                      setPlaceDays((days) => ({ ...days, [place.id]: Number(event.target.value) }))
                    }
                    className="min-h-touch rounded-input border border-white/20 bg-wayfare-text px-2 text-white"
                  >
                    {itineraryDays.map((day) => (
                      <option key={day.day} value={day.day}>
                        {day.title}
                      </option>
                    ))}
                  </select>
                </label>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-5">
        <div className="text-xs font-light text-white/75">
          {saveMessage ? (
            <span role="status">
              {saveMessage}{' '}
              {!user && (
                <Link to="/login" className="text-wayfare-mintLight underline">
                  Sign in
                </Link>
              )}{' '}
              {saved && (
                <Link to="/trips" className="text-wayfare-mintLight underline">
                  View trips
                </Link>
              )}
            </span>
          ) : (
            <>
              Approximate fares only — Wayfare does not book tickets.{' '}
              {!user && (
                <Link to="/login" className="text-wayfare-mintLight underline">
                  Sign in
                </Link>
              )}
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleSaveTrip()}
          disabled={!selectedRoute || saving}
          className="min-h-touch rounded-input bg-wayfare-teal px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save trip'}
        </button>
      </div>
    </section>
  );
}
