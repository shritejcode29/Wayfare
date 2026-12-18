import { type FormEvent, useState } from 'react';
import type { PickedPlace, TripSearchParams } from '../types/tripSearch.ts';
import MapPinPicker from './MapPinPicker.tsx';
import PlaceAutocompleteInput from './PlaceAutocompleteInput.tsx';

interface SearchBarProps {
  initialValues: TripSearchParams;
  loading: boolean;
  onSearch: (params: TripSearchParams) => void;
}

export default function SearchBar({ initialValues, loading, onSearch }: SearchBarProps) {
  const [from, setFrom] = useState<PickedPlace>(initialValues.from);
  const [to, setTo] = useState<PickedPlace>(initialValues.to);
  const [date, setDate] = useState(initialValues.date);
  const [travellers, setTravellers] = useState(initialValues.travellers);
  const [budget, setBudget] = useState(initialValues.budget);
  const [showPinMap, setShowPinMap] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSearch({
      from: {
        ...from,
        name: from.name.trim() || 'Origin',
        lat: from.lat ?? 18.5204,
        lng: from.lng ?? 73.8567,
      },
      to: {
        ...to,
        name: to.name.trim() || 'Destination',
        lat: to.lat ?? 19.1334,
        lng: to.lng ?? 72.9133,
      },
      date,
      travellers,
      budget,
    });
  };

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
          onChange={setFrom}
        />

        <PlaceAutocompleteInput
          label="To"
          placeholder="Search or pin destination"
          value={to}
          onChange={setTo}
          actionButton={
            <button
              type="button"
              onClick={() => setShowPinMap((prev) => !prev)}
              className="inline-flex min-h-[28px] items-center rounded-full border border-wayfare-mintBorder bg-wayfare-mintSoft px-2.5 text-xs font-normal text-mode-trainText transition-colors hover:bg-wayfare-mintLight"
            >
              {showPinMap ? 'Hide pin map' : 'Pin on map'}
            </button>
          }
        />

        <label className="block space-y-1.5">
          <span className="text-sm font-light text-wayfare-textSecondary">Date</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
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
            onChange={(e) => setTravellers(Math.max(1, Number(e.target.value) || 1))}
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
              onChange={(e) => setBudget(Math.max(0, Number(e.target.value) || 0))}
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

        {showPinMap && (
          <div className="sm:col-span-2 lg:col-span-3">
            <MapPinPicker
              value={to}
              onPick={(picked) => setTo(picked)}
              onClose={() => setShowPinMap(false)}
            />
          </div>
        )}
      </form>
    </section>
  );
}
