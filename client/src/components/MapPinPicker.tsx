import { useEffect, useRef, useState } from 'react';
import { GOOGLE_MAPS_API_KEY, loadGoogleMaps } from '../lib/googleMaps.ts';
import type { PickedPlace } from '../types/tripSearch.ts';

interface MapPinPickerProps {
  value: PickedPlace;
  onPick: (place: PickedPlace) => void;
  onClose: () => void;
}

const DEFAULT_CENTER = { lat: 19.1334, lng: 72.9133 }; // IIT Bombay, Powai

export default function MapPinPicker({ value, onPick, onClose }: MapPinPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  const [mapError, setMapError] = useState<string | null>(null);
  const [manualLat, setManualLat] = useState(
    value.lat !== null ? String(value.lat) : String(DEFAULT_CENTER.lat),
  );
  const [manualLng, setManualLng] = useState(
    value.lng !== null ? String(value.lng) : String(DEFAULT_CENTER.lng),
  );

  const initialLat = value.lat ?? DEFAULT_CENTER.lat;
  const initialLng = value.lng ?? DEFAULT_CENTER.lng;

  useEffect(() => {
    if (!GOOGLE_MAPS_API_KEY || !mapContainerRef.current) return;

    let cancelled = false;
    let mapClickListener: google.maps.MapsEventListener | undefined;
    let markerDragListener: google.maps.MapsEventListener | undefined;

    void loadGoogleMaps(GOOGLE_MAPS_API_KEY)
      .then((g) => {
        if (cancelled || !mapContainerRef.current) return;

        const center = { lat: initialLat, lng: initialLng };
        const map = new g.maps.Map(mapContainerRef.current, {
          center,
          zoom: 14,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });

        const marker = new g.maps.Marker({
          position: center,
          map,
          draggable: true,
          title: 'Drag to pin exact destination',
        });

        const geocoder = new g.maps.Geocoder();

        const updateFromCoords = async (lat: number, lng: number) => {
          setManualLat(lat.toFixed(6));
          setManualLng(lng.toFixed(6));

          try {
            const response = await geocoder.geocode({ location: { lat, lng } });
            const topResult = response.results?.[0];
            onPickRef.current({
              name: topResult?.formatted_address ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
              lat,
              lng,
              googlePlaceId: topResult?.place_id,
            });
          } catch {
            onPickRef.current({
              name: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
              lat,
              lng,
            });
          }
        };

        markerDragListener = marker.addListener('dragend', () => {
          const pos = marker.getPosition();
          if (pos) {
            void updateFromCoords(pos.lat(), pos.lng());
          }
        });

        mapClickListener = map.addListener('click', (event: google.maps.MapMouseEvent) => {
          if (!event.latLng) return;
          marker.setPosition(event.latLng);
          void updateFromCoords(event.latLng.lat(), event.latLng.lng());
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setMapError(err instanceof Error ? err.message : 'Unable to load Google Maps');
        }
      });

    return () => {
      cancelled = true;
      mapClickListener?.remove();
      markerDragListener?.remove();
    };
  }, [initialLat, initialLng]);

  const applyManualPin = () => {
    const parsedLat = Number.parseFloat(manualLat);
    const parsedLng = Number.parseFloat(manualLng);
    if (
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setMapError('Enter valid coordinates (lat -90..90, lng -180..180).');
      return;
    }

    setMapError(null);
    onPick({
      name: value.name.trim() || `${parsedLat.toFixed(5)}, ${parsedLng.toFixed(5)}`,
      lat: parsedLat,
      lng: parsedLng,
      googlePlaceId: value.googlePlaceId,
    });
  };

  return (
    <div className="mt-4 rounded-card border border-wayfare-mintBorder bg-wayfare-mintSoft/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-medium text-wayfare-text">Pin exact destination on map</h3>
          <p className="text-xs font-light text-wayfare-textSecondary">
            Drag the marker or click anywhere on the map to capture exact coordinates.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-touch rounded-input border border-wayfare-border bg-wayfare-surface px-3 text-xs font-light text-wayfare-textSecondary hover:bg-wayfare-bg"
        >
          Done pinning
        </button>
      </div>

      {GOOGLE_MAPS_API_KEY && !mapError ? (
        <div
          ref={mapContainerRef}
          className="mt-3 h-64 w-full overflow-hidden rounded-input border border-wayfare-mintBorder bg-wayfare-surface"
        />
      ) : (
        <div className="mt-3 rounded-input border border-wayfare-mintBorder bg-wayfare-surface p-4 text-xs font-light text-wayfare-textSecondary">
          <p className="font-normal text-mode-trainText">
            {mapError ??
              'Add VITE_GOOGLE_MAPS_API_KEY in client/.env (domain-restricted) to enable the interactive map & draggable marker.'}
          </p>
          <p className="mt-1">
            You can still enter or adjust coordinates directly below to test pinning:
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              aria-label="Latitude"
              value={manualLat}
              onChange={(e) => setManualLat(e.target.value)}
              placeholder="Latitude"
              className="min-h-touch rounded-input border border-wayfare-border px-3 text-xs text-wayfare-text"
            />
            <input
              type="text"
              aria-label="Longitude"
              value={manualLng}
              onChange={(e) => setManualLng(e.target.value)}
              placeholder="Longitude"
              className="min-h-touch rounded-input border border-wayfare-border px-3 text-xs text-wayfare-text"
            />
            <button
              type="button"
              onClick={applyManualPin}
              className="min-h-touch rounded-input bg-wayfare-greenAccent px-3 text-xs font-light text-white hover:opacity-95"
            >
              Pin coordinates
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
