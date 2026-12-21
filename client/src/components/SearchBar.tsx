import { type FormEvent, useState } from 'react';
import { reverseGeocode } from '../lib/geocode.ts';
import type { PickedPlace, TripSearchParams } from '../types/tripSearch.ts';
import MapPinPicker from './MapPinPicker.tsx';
import PlaceAutocompleteInput from './PlaceAutocompleteInput.tsx';

interface SearchBarProps {
  initialValues: TripSearchParams;
  loading: boolean;
  onSearch: (params: TripSearchParams) => void;
}

function isChosenPlace(place: PickedPlace): place is PickedPlace & { lat: number; lng: number } {
  return (
    place.name.trim().length > 0 &&
    typeof place.lat === 'number' &&
    Number.isFinite(place.lat) &&
    typeof place.lng === 'number' &&
    Number.isFinite(place.lng)
  );
}

export default function SearchBar({ initialValues, loading, onSearch }: SearchBarProps) {
  const [from, setFrom] = useState<PickedPlace>(initialValues.from);
  const [to, setTo] = useState<PickedPlace>(initialValues.to);
  const [date, setDate] = useState(initialValues.date);
  const [departureTime, setDepartureTime] = useState(initialValues.departureTime);
  const [travellers, setTravellers] = useState(initialValues.travellers);
  const [budget, setBudget] = useState(initialValues.budget);
  const [activeMap, setActiveMap] = useState<'From' | 'To' | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const updateFrom = (place: PickedPlace) => {
    setFrom(place);
    setLocationError(null);
    if (isChosenPlace(place) && isChosenPlace(to)) setValidationError(null);
  };

  const updateTo = (place: PickedPlace) => {
    setTo(place);
    if (isChosenPlace(from) && isChosenPlace(place)) setValidationError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isChosenPlace(from) || !isChosenPlace(to)) {
      setValidationError('Choose both a From and To place using search results or map pins.');
      return;
    }

    setValidationError(null);
    onSearch({ from, to, date, departureTime, travellers, budget });
  };

  const handleCurrentLocation = () => {
    setLocationError(null);
    if (!navigator.geolocation) {
      setLocationError('Location access is unavailable in this browser.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        void reverseGeocode(position.coords.latitude, position.coords.longitude)
          .then((place) => {
            updateFrom({
              name: place.name,
              address: place.address,
              lat: position.coords.latitude,
              lng: position.coords.longitude,
            });
          })
          .catch((error: unknown) => {
            setLocationError(
              error instanceof Error ? error.message : 'Unable to identify your current location.',
            );
          })
          .finally(() => setLocating(false));
      },
      () => {
        setLocationError('Could not access your location. Allow location access or pin a place.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const mapToggleButton = (label: 'From' | 'To') => (
    <button
      type="button"
      aria-expanded={activeMap === label}
      onClick={() => setActiveMap((current) => (current === label ? null : label))}
      className="inline-flex min-h-[28px] items-center rounded-full border border-wayfare-mintBorder bg-wayfare-mintSoft px-2.5 text-xs font-normal text-mode-trainText transition-colors hover:bg-wayfare-mintLight"
    >
      {activeMap === label ? `Hide ${label} map` : `Pin ${label} on map`}
    </button>
  );

  return (
    <section
      aria-label="Trip search"
      className="mt-8 rounded-card border border-wayfare-mintBorder/80 bg-wayfare-surface p-5 shadow-sm sm:p-6"
    >
      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <PlaceAutocompleteInput
          label="From"
          placeholder="Starting city or place"
          value={from}
          onChange={(place) => {
            updateFrom(place);
          }}
          actionButton={
            <div className="flex flex-wrap justify-end gap-2">
              {mapToggleButton('From')}
              <button
                type="button"
                onClick={handleCurrentLocation}
                disabled={locating}
                className="inline-flex min-h-[28px] items-center rounded-full border border-wayfare-mintBorder bg-wayfare-surface px-2.5 text-xs font-normal text-mode-trainText transition-colors hover:bg-wayfare-mintSoft disabled:opacity-60"
              >
                {locating ? 'Finding location…' : 'Use my current location'}
              </button>
            </div>
          }
        />

        <PlaceAutocompleteInput
          label="To"
          placeholder="Search or pin destination"
          value={to}
          onChange={updateTo}
          actionButton={mapToggleButton('To')}
        />

        <label className="block space-y-1.5">
          <span className="text-sm font-light text-wayfare-textSecondary">Date</span>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="min-h-touch w-full rounded-input border border-wayfare-border bg-wayfare-surface px-3.5 py-2 text-sm font-normal text-wayfare-text outline-none transition-colors focus:border-wayfare-greenAccent focus:ring-2 focus:ring-wayfare-mintLight"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-sm font-light text-wayfare-textSecondary">Departure time</span>
          <input
            type="time"
            required
            value={departureTime}
            onChange={(event) => setDepartureTime(event.target.value)}
            className="min-h-touch w-full rounded-input border border-wayfare-border bg-wayfare-surface px-3.5 py-2 text-sm font-normal text-wayfare-text outline-none transition-colors focus:border-wayfare-greenAccent focus:ring-2 focus:ring-wayfare-mintLight"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-sm font-light text-wayfare-textSecondary">Travellers</span>
          <input
            type="number"
            min={1}
            max={20}
            value={travellers}
            onChange={(event) => setTravellers(Math.max(1, Number(event.target.value) || 1))}
            className="min-h-touch w-full rounded-input border border-wayfare-border bg-wayfare-surface px-3.5 py-2 text-sm font-normal text-wayfare-text outline-none transition-colors focus:border-wayfare-greenAccent focus:ring-2 focus:ring-wayfare-mintLight"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-sm font-light text-wayfare-textSecondary">
            Budget (max per person)
          </span>
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-3.5 text-sm font-light text-wayfare-textSecondary">
              ₹
            </span>
            <input
              id="wayfare-budget-input"
              type="number"
              min={0}
              step={50}
              value={budget}
              onChange={(event) => setBudget(Math.max(0, Number(event.target.value) || 0))}
              className="min-h-touch w-full rounded-input border border-wayfare-border bg-wayfare-surface py-2 pl-8 pr-3.5 text-sm font-normal text-wayfare-text outline-none transition-colors focus:border-wayfare-greenAccent focus:ring-2 focus:ring-wayfare-mintLight"
            />
          </div>
        </label>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={loading}
            className="min-h-touch w-full rounded-input bg-wayfare-teal px-5 py-2.5 text-sm font-normal tracking-wide text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {loading ? 'Comparing routes...' : 'Compare routes'}
          </button>
        </div>

        {activeMap && (
          <div className="sm:col-span-2 lg:col-span-3">
            <MapPinPicker
              label={activeMap}
              value={activeMap === 'From' ? from : to}
              onPick={(place) => {
                if (activeMap === 'From') updateFrom(place);
                else updateTo(place);
                setActiveMap(null);
              }}
              onClose={() => setActiveMap(null)}
            />
          </div>
        )}
      </form>

      {locationError && (
        <p role="alert" className="mt-3 text-sm text-wayfare-amberText">
          {locationError}
        </p>
      )}
      {validationError && (
        <p role="alert" className="mt-3 text-sm text-wayfare-amberText">
          {validationError}
        </p>
      )}
    </section>
  );
}
