import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api.ts';
import type { TripMutationPayload, TripRecord } from '../types/trip.ts';

function dateInputValue(value: string): string {
  return new Date(value).toISOString().slice(0, 10);
}

export default function MyTripsPage() {
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [editing, setEditing] = useState<TripRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadTrips = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ trips: TripRecord[] }>('/api/trips');
      setTrips(data.trips);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load trips.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTrips();
  }, [loadTrips]);

  const saveEdit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    const payload: TripMutationPayload = {
      from: editing.from,
      to: editing.to,
      date: editing.date,
      travellers: editing.travellers,
      budget: editing.budget,
      selectedRoute: editing.selectedRoute,
      routeDay: editing.routeDay,
      itinerary: editing.itinerary,
      addedPlaces: editing.addedPlaces,
    };
    try {
      const result = await apiRequest<{ trip: TripRecord }>(`/api/trips/${editing._id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setTrips((current) => current.map((trip) => (trip._id === editing._id ? result.trip : trip)));
      setEditing(null);
      setNotice('Trip updated.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update trip.');
    }
  };

  const deleteTrip = async (tripId: string) => {
    if (!window.confirm('Delete this trip? This cannot be undone.')) return;
    try {
      await apiRequest<{ message: string }>(`/api/trips/${tripId}`, { method: 'DELETE' });
      setTrips((current) => current.filter((trip) => trip._id !== tripId));
      if (editing?._id === tripId) setEditing(null);
      setNotice('Trip deleted.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to delete trip.');
    }
  };

  const copyShareLink = async (trip: TripRecord) => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/trips/share/${trip.shareToken}`,
      );
      setNotice('Read-only trip link copied.');
    } catch {
      setError('Could not copy the share link. Check clipboard permissions and try again.');
    }
  };

  const addItineraryDay = () => {
    setEditing((trip) => {
      if (!trip) return trip;
      const day = trip.itinerary.length + 1;
      return {
        ...trip,
        itinerary: [...trip.itinerary, { day, title: `Day ${day}`, notes: '', places: [] }],
      };
    });
  };

  const beginEdit = (trip: TripRecord) => {
    setEditing({
      ...trip,
      itinerary: trip.itinerary.length
        ? trip.itinerary.map((day) => ({ ...day, places: [...day.places] }))
        : [{ day: 1, title: 'Day 1', notes: '', places: [] }],
    });
  };

  const movePlace = (place: TripRecord['addedPlaces'][number], dayNumber: number) => {
    setEditing((trip) => {
      if (!trip) return trip;
      const itinerary = trip.itinerary.map((day) => ({
        ...day,
        places: day.places.filter(
          (existing) =>
            !(place.osmPlaceId && existing.osmPlaceId === place.osmPlaceId) &&
            !(
              existing.name === place.name &&
              existing.lat === place.lat &&
              existing.lng === place.lng
            ),
        ),
      }));
      return {
        ...trip,
        itinerary: itinerary.map((day) =>
          day.day === dayNumber ? { ...day, places: [...day.places, place] } : day,
        ),
      };
    });
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-wayfare-teal">Your plans</p>
          <h1 className="text-3xl font-bold text-wayfare-text">My trips</h1>
          <p className="mt-1 text-sm text-wayfare-textSecondary">
            Review itineraries, update day plans, and share read-only links.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex min-h-touch items-center rounded-input bg-wayfare-teal px-4 text-sm text-white"
        >
          Plan a trip
        </Link>
      </header>

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-input bg-wayfare-amberBg p-3 text-sm text-wayfare-amberText"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mb-4 text-sm text-wayfare-teal">
          {notice}
        </p>
      )}
      {loading ? (
        <p className="text-sm text-wayfare-textSecondary">Loading trips…</p>
      ) : trips.length === 0 ? (
        <section className="rounded-card border border-wayfare-mintBorder bg-wayfare-surface p-8 text-center">
          <p className="font-semibold text-wayfare-text">No saved trips yet</p>
          <p className="mt-1 text-sm text-wayfare-textSecondary">
            Save a route from the trip planner to start an itinerary.
          </p>
        </section>
      ) : (
        <div className="space-y-5">
          {trips.map((trip) => (
            <article
              key={trip._id}
              className="rounded-card border border-wayfare-mintBorder bg-wayfare-surface p-5 shadow-sm sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-wayfare-text">
                    {trip.from.name} → {trip.to.name}
                  </h2>
                  <p className="mt-1 text-sm text-wayfare-textSecondary">
                    {dateInputValue(trip.date)} · {trip.travellers} traveller(s)
                  </p>
                  <p className="mt-2 text-sm font-semibold text-wayfare-teal">
                    Estimated transport total: approx. ₹
                    {trip.estimatedTotal.min.toLocaleString('en-IN')}–₹
                    {trip.estimatedTotal.max.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void copyShareLink(trip)}
                    className="min-h-touch rounded-input border border-wayfare-mintBorder px-3 text-sm text-wayfare-teal"
                  >
                    Copy share link
                  </button>
                  <button
                    type="button"
                    onClick={() => (editing?._id === trip._id ? setEditing(null) : beginEdit(trip))}
                    className="min-h-touch rounded-input border border-wayfare-border px-3 text-sm text-wayfare-textSecondary"
                  >
                    {editing?._id === trip._id ? 'Cancel edit' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteTrip(trip._id)}
                    className="min-h-touch rounded-input border border-red-200 px-3 text-sm text-red-700"
                  >
                    Delete
                  </button>
                </div>
              </div>

              {editing?._id === trip._id ? (
                <form
                  onSubmit={(event) => void saveEdit(event)}
                  className="mt-5 space-y-4 border-t border-wayfare-border pt-5"
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="text-xs text-wayfare-textSecondary">
                      Date
                      <input
                        type="date"
                        required
                        value={dateInputValue(editing.date)}
                        onChange={(event) => setEditing({ ...editing, date: event.target.value })}
                        className="mt-1 min-h-touch w-full rounded-input border border-wayfare-border px-3 text-sm text-wayfare-text"
                      />
                    </label>
                    <label className="text-xs text-wayfare-textSecondary">
                      Travellers
                      <input
                        type="number"
                        min="1"
                        max="50"
                        required
                        value={editing.travellers}
                        onChange={(event) =>
                          setEditing({ ...editing, travellers: Number(event.target.value) })
                        }
                        className="mt-1 min-h-touch w-full rounded-input border border-wayfare-border px-3 text-sm text-wayfare-text"
                      />
                    </label>
                    <label className="text-xs text-wayfare-textSecondary">
                      Budget per person
                      <input
                        type="number"
                        min="0"
                        required
                        value={editing.budget}
                        onChange={(event) =>
                          setEditing({ ...editing, budget: Number(event.target.value) })
                        }
                        className="mt-1 min-h-touch w-full rounded-input border border-wayfare-border px-3 text-sm text-wayfare-text"
                      />
                    </label>
                  </div>
                  <label className="block text-xs text-wayfare-textSecondary">
                    Travel route day
                    <select
                      value={editing.routeDay}
                      onChange={(event) =>
                        setEditing({ ...editing, routeDay: Number(event.target.value) })
                      }
                      className="mt-1 min-h-touch rounded-input border border-wayfare-border px-3 text-sm text-wayfare-text"
                    >
                      {editing.itinerary.map((day) => (
                        <option key={day.day} value={day.day}>
                          {day.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="space-y-3">
                    {editing.itinerary.map((day) => (
                      <div key={day.day} className="rounded-input bg-wayfare-bg p-3">
                        <div className="grid gap-2 sm:grid-cols-2">
                          <label className="text-xs text-wayfare-textSecondary">
                            Day {day.day} title
                            <input
                              value={day.title}
                              onChange={(event) =>
                                setEditing({
                                  ...editing,
                                  itinerary: editing.itinerary.map((item) =>
                                    item.day === day.day
                                      ? { ...item, title: event.target.value }
                                      : item,
                                  ),
                                })
                              }
                              className="mt-1 min-h-touch w-full rounded-input border border-wayfare-border px-3 text-sm text-wayfare-text"
                            />
                          </label>
                          <label className="text-xs text-wayfare-textSecondary">
                            Notes
                            <input
                              value={day.notes ?? ''}
                              onChange={(event) =>
                                setEditing({
                                  ...editing,
                                  itinerary: editing.itinerary.map((item) =>
                                    item.day === day.day
                                      ? { ...item, notes: event.target.value }
                                      : item,
                                  ),
                                })
                              }
                              className="mt-1 min-h-touch w-full rounded-input border border-wayfare-border px-3 text-sm text-wayfare-text"
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={addItineraryDay}
                      className="min-h-touch rounded-input border border-wayfare-mintBorder px-3 text-sm text-wayfare-teal"
                    >
                      Add day
                    </button>
                  </div>
                  {editing.addedPlaces.length > 0 && (
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-semibold text-wayfare-text">
                        Assign added places
                      </legend>
                      {editing.addedPlaces.map((place, index) => {
                        const assignedDay =
                          editing.itinerary.find((day) =>
                            day.places.some(
                              (item) =>
                                item.name === place.name &&
                                item.lat === place.lat &&
                                item.lng === place.lng,
                            ),
                          )?.day ?? 1;
                        return (
                          <label
                            key={`${place.name}-${index}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-input border border-wayfare-border px-3 py-2 text-sm"
                          >
                            {place.name}
                            <select
                              aria-label={`Assign ${place.name} to day`}
                              value={assignedDay}
                              onChange={(event) => movePlace(place, Number(event.target.value))}
                              className="min-h-touch rounded-input border border-wayfare-border px-2"
                            >
                              {editing.itinerary.map((day) => (
                                <option key={day.day} value={day.day}>
                                  {day.title}
                                </option>
                              ))}
                            </select>
                          </label>
                        );
                      })}
                    </fieldset>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      className="min-h-touch rounded-input bg-wayfare-teal px-4 text-sm text-white"
                    >
                      Save changes
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      className="min-h-touch rounded-input border border-wayfare-border px-4 text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="mt-5 grid gap-5 border-t border-wayfare-border pt-5 sm:grid-cols-2">
                  <div>
                    <h3 className="text-sm font-semibold text-wayfare-text">
                      Route · Day {trip.routeDay}
                    </h3>
                    <ol className="mt-2 space-y-1 text-sm text-wayfare-textSecondary">
                      {trip.selectedRoute.legs.map((leg, index) => (
                        <li key={`${leg.mode}-${index}`}>
                          {leg.mode}: {leg.fromPlace.name} → {leg.toPlace.name}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <div className="space-y-2">
                    {trip.itinerary.map((day) => (
                      <div key={day.day}>
                        <h3 className="text-sm font-semibold text-wayfare-text">
                          Day {day.day}: {day.title}
                        </h3>
                        {day.notes && (
                          <p className="text-sm text-wayfare-textSecondary">{day.notes}</p>
                        )}
                        {day.places.map((place, index) => (
                          <p
                            key={`${place.name}-${index}`}
                            className="text-sm text-wayfare-textSecondary"
                          >
                            • {place.name}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
