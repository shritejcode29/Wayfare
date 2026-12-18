import { useEffect, useRef } from 'react';
import { GOOGLE_MAPS_API_KEY, loadGoogleMaps } from '../lib/googleMaps.ts';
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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!GOOGLE_MAPS_API_KEY || !inputRef.current) return;

    let cancelled = false;
    let listener: google.maps.MapsEventListener | undefined;

    void loadGoogleMaps(GOOGLE_MAPS_API_KEY)
      .then((g) => {
        if (cancelled || !inputRef.current) return;
        const autocomplete = new g.maps.places.Autocomplete(inputRef.current, {
          fields: ['formatted_address', 'geometry', 'name', 'place_id'],
        });

        listener = autocomplete.addListener('place_changed', () => {
          const place = autocomplete.getPlace();
          const location = place.geometry?.location;
          const displayName =
            place.name && place.formatted_address && !place.formatted_address.startsWith(place.name)
              ? `${place.name}, ${place.formatted_address}`
              : (place.formatted_address ?? place.name ?? inputRef.current?.value ?? '');

          onChangeRef.current({
            name: displayName,
            lat: location ? location.lat() : null,
            lng: location ? location.lng() : null,
            googlePlaceId: place.place_id,
          });
        });
      })
      .catch(() => {
        // Keep manual text input working if Maps JS is unavailable or blocked.
      });

    return () => {
      cancelled = true;
      listener?.remove();
    };
  }, []);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-sm font-light text-wayfare-textSecondary">{label}</label>
        {actionButton}
      </div>
      <input
        ref={inputRef}
        type="text"
        value={value.name}
        onChange={(e) =>
          onChange({
            name: e.target.value,
            lat: null,
            lng: null,
            googlePlaceId: undefined,
          })
        }
        placeholder={placeholder}
        className="min-h-touch w-full rounded-input border border-wayfare-border bg-wayfare-surface px-3.5 py-2 text-sm font-normal text-wayfare-text outline-none transition-colors focus:border-wayfare-greenAccent focus:ring-2 focus:ring-wayfare-mintLight"
      />
      {value.lat !== null && value.lng !== null && (
        <p className="text-[11px] font-light text-mode-trainText">
          Pinned: {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
          {value.googlePlaceId ? ` · Place ID: ${value.googlePlaceId.slice(0, 14)}…` : ''}
        </p>
      )}
    </div>
  );
}
