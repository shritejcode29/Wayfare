import { type FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth.ts';
import type { ExplorePlace, ScoredRoute } from '../types/route.ts';

interface TripPlannerPanelProps {
  fromName: string;
  toName: string;
  date: string;
  travellers: number;
  selectedRoute: ScoredRoute | null;
  addedPlaces: ExplorePlace[];
  onRemovePlace: (placeId: string) => void;
}

export default function TripPlannerPanel({
  fromName,
  toName,
  date,
  travellers,
  selectedRoute,
  addedPlaces,
  onRemovePlace,
}: TripPlannerPanelProps) {
  const { user } = useAuth();
  const [customNotes, setCustomNotes] = useState<string[]>([
    'Check into campus guest house / hostel near destination',
  ]);
  const [newNote, setNewNote] = useState('');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const handleAddNote = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = newNote.trim();
    if (!trimmed) return;
    setCustomNotes((prev) => [...prev, trimmed]);
    setNewNote('');
  };

  const handleSaveTrip = () => {
    if (!selectedRoute) return;
    const draft = {
      fromName,
      toName,
      date,
      travellers,
      selectedRoute,
      addedPlaces,
      customNotes,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem('wayfare_last_trip_draft', JSON.stringify(draft));
    setSaveMessage(
      user
        ? `Saved draft for ${user.name}. Server-side MongoDB trip saving connects in the Trips API step.`
        : 'Saved locally in this browser. Sign in to sync trips when the Trips API is connected.',
    );
  };

  const groupMin = (selectedRoute?.totalFareMin ?? 0) * travellers;
  const groupMax = (selectedRoute?.totalFareMax ?? 0) * travellers;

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
            Day 1 · Travel &amp; route legs
          </h3>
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
            Day 1 &amp; Day 2 · Added stops &amp; notes
          </h3>
          <ul className="space-y-2 text-sm font-light text-white/90">
            {addedPlaces.map((place) => (
              <li
                key={place.id}
                className="flex items-center justify-between gap-2 rounded-input bg-white/10 px-3.5 py-2"
              >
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
              </li>
            ))}

            {customNotes.map((note, idx) => (
              <li key={idx} className="rounded-input bg-white/5 px-3.5 py-2 text-white/85">
                {note}
              </li>
            ))}
          </ul>

          <form onSubmit={handleAddNote} className="flex gap-2 pt-1">
            <input
              type="text"
              aria-label="Add itinerary item"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Add day-by-day activity..."
              className="min-h-touch flex-1 rounded-input border border-white/20 bg-white/10 px-3.5 text-sm text-white placeholder:text-white/50 outline-none focus:border-wayfare-mintLight"
            />
            <button
              type="submit"
              className="min-h-touch rounded-input border border-white/25 px-4 text-xs font-medium text-white hover:bg-white/10"
            >
              Add
            </button>
          </form>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-5">
        <div className="text-xs font-light text-white/75">
          {saveMessage ?? (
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
          onClick={handleSaveTrip}
          disabled={!selectedRoute}
          className="min-h-touch rounded-input bg-wayfare-teal px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-50"
        >
          Save trip
        </button>
      </div>
    </section>
  );
}
