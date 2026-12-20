import { useEffect, useState } from 'react';
import { searchPlaces, type GeocodePlace } from '../lib/geocode.ts';
import type { PickedPlace } from '../types/tripSearch.ts';

interface PlaceAutocompleteInputProps {
  label: string;
  placeholder: string;
  value: PickedPlace;
  onChange: (place: PickedPlace) => void;
  actionButton?: React.ReactNode;
}

export default function PlaceAutocompleteInput({
  label,
  placeholder,
  value,
  onChange,
  actionButton,
}: PlaceAutocompleteInputProps) {
  const [suggestions, setSuggestions] = useState<GeocodePlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchCompleted, setSearchCompleted] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const inputId = label.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-place-input';

  useEffect(() => {
    const query = value.name.trim();
    if ((value.lat !== null && value.lng !== null) || query.length < 2) {
      setSuggestions([]);
      setSearching(false);
      setSearchCompleted(false);
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    setSuggestions([]);
    setSearching(false);
    setSearchCompleted(false);
    setSearchError(null);

    const timeout = window.setTimeout(() => {
      setSearching(true);
      void searchPlaces(query, controller.signal)
        .then((results) => {
          if (!controller.signal.aborted) {
            setSuggestions(results);
            setSearchCompleted(true);
          }
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) {
            setSearchError(
              error instanceof Error ? error.message : 'Unable to search for places right now.',
            );
            setSearchCompleted(true);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 350);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [value.name, value.lat, value.lng]);

  const selectPlace = (place: GeocodePlace) => {
    onChange({
      name: place.name,
      address: place.address,
      lat: place.lat,
      lng: place.lng,
    });
    setSuggestions([]);
    setSearchError(null);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-sm font-light text-wayfare-textSecondary">
          {label}
        </label>
        {actionButton}
      </div>
      <input
        id={inputId}
        type="text"
        value={value.name}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={suggestions.length > 0}
        aria-controls={`${inputId}-suggestions`}
        onChange={(event) =>
          onChange({
            name: event.target.value,
            lat: null,
            lng: null,
          })
        }
        placeholder={placeholder}
        className="min-h-touch w-full rounded-input border border-wayfare-border bg-wayfare-surface px-3.5 py-2 text-sm font-normal text-wayfare-text outline-none transition-colors focus:border-wayfare-greenAccent focus:ring-2 focus:ring-wayfare-mintLight"
      />
      {value.lat !== null && value.lng !== null && (
        <p role="status" className="text-[11px] font-light text-mode-trainText">
          {value.address ? `Address: ${value.address}` : value.name}
        </p>
      )}
      {searching && (
        <p className="text-xs font-light text-wayfare-textSecondary" role="status">
          Searching places…
        </p>
      )}
      {searchError && (
        <p className="text-xs text-wayfare-amberText" role="alert">
          {searchError}
        </p>
      )}
      {!searching &&
        searchCompleted &&
        !searchError &&
        value.lat === null &&
        value.name.trim().length >= 2 && (
          <ul
            id={`${inputId}-suggestions`}
            role="listbox"
            className="max-h-56 overflow-y-auto rounded-input border border-wayfare-border bg-wayfare-surface shadow-lg"
          >
            {suggestions.map((place) => (
              <li key={place.id} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected="false"
                  aria-label={`${place.name}${place.address ? `, ${place.address}` : ''}`}
                  onClick={() => selectPlace(place)}
                  className="min-h-touch w-full px-3 py-2 text-left hover:bg-wayfare-mintSoft"
                >
                  <span className="block text-sm text-wayfare-text">{place.name}</span>
                  {place.address && (
                    <span className="block text-xs font-light text-wayfare-textSecondary">
                      {place.address}
                    </span>
                  )}
                </button>
              </li>
            ))}
            {suggestions.length === 0 && (
              <li className="px-3 py-2 text-xs text-wayfare-textSecondary" role="presentation">
                No matching places found. Try another search or pin a place on the map.
              </li>
            )}
          </ul>
        )}
    </div>
  );
}
