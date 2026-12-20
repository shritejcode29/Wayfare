import { divIcon, type LatLngTuple, type Marker as LeafletMarker } from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMapEvents } from 'react-leaflet';
import { reverseGeocode } from '../lib/geocode.ts';
import type { PickedPlace } from '../types/tripSearch.ts';

interface MapPinPickerProps {
  label: string;
  value: PickedPlace;
  onPick: (place: PickedPlace) => void;
  onClose: () => void;
}

interface MapEventsProps {
  onMapClick: (position: LatLngTuple) => void;
}

const MAHARASHTRA_CENTER: LatLngTuple = [19.7515, 75.7139];
const pinIcon = divIcon({
  className: 'wayfare-map-pin',
  html: '<span aria-hidden="true"></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

function MapEvents({ onMapClick }: MapEventsProps) {
  useMapEvents({
    click(event) {
      onMapClick([event.latlng.lat, event.latlng.lng]);
    },
  });
  return null;
}

export default function MapPinPicker({ label, value, onPick, onClose }: MapPinPickerProps) {
  const [pin, setPin] = useState<LatLngTuple | null>(() =>
    value.lat !== null && value.lng !== null ? [value.lat, value.lng] : null,
  );
  const [lookupStatus, setLookupStatus] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const requestId = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);
  const markerRef = useRef<LeafletMarker | null>(null);

  useEffect(() => {
    setPin(value.lat !== null && value.lng !== null ? [value.lat, value.lng] : null);
    setLookupStatus('');
    setLookupError(null);
  }, [value.lat, value.lng]);

  useEffect(
    () => () => {
      activeRequest.current?.abort();
    },
    [],
  );

  const lookupPin = (position: LatLngTuple) => {
    setPin(position);
    setLookupError(null);
    setLookupStatus('Looking up this place…');
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    const currentRequestId = ++requestId.current;

    void reverseGeocode(position[0], position[1], controller.signal)
      .then((place) => {
        if (requestId.current !== currentRequestId) return;
        const selected: PickedPlace = {
          name: place.name,
          address: place.address,
          lat: position[0],
          lng: position[1],
        };
        setLookupStatus(`${place.name}${place.address ? ` · ${place.address}` : ''}`);
        onPick(selected);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || requestId.current !== currentRequestId) return;
        setLookupStatus('');
        setLookupError(
          error instanceof Error
            ? error.message
            : 'Could not identify this place. Try another pin.',
        );
      });
  };

  const center: LatLngTuple =
    value.lat !== null && value.lng !== null ? [value.lat, value.lng] : MAHARASHTRA_CENTER;

  return (
    <section
      aria-label={`${label} map picker`}
      className="mt-4 rounded-card border border-wayfare-mintBorder bg-wayfare-mintSoft/70 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-medium text-wayfare-text">Choose {label} on the map</h3>
          <p className="text-xs font-light text-wayfare-textSecondary">
            Click the map or drag the pin. We’ll look up its place name and address.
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

      <MapContainer
        center={center}
        zoom={value.lat !== null && value.lng !== null ? 14 : 6}
        scrollWheelZoom={false}
        className="mt-3 h-72 w-full overflow-hidden rounded-input border border-wayfare-mintBorder"
      >
        <TileLayer
          attribution="© OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapEvents onMapClick={lookupPin} />
        {pin && (
          <Marker
            ref={markerRef}
            position={pin}
            icon={pinIcon}
            draggable
            eventHandlers={{
              dragend() {
                const position = markerRef.current?.getLatLng();
                if (position) lookupPin([position.lat, position.lng]);
              },
            }}
          >
            {value.name && value.lat === pin[0] && value.lng === pin[1] && (
              <Popup>
                <strong>{value.name}</strong>
                {value.address && <div>{value.address}</div>}
              </Popup>
            )}
          </Marker>
        )}
      </MapContainer>

      {lookupStatus && (
        <p role="status" className="mt-2 text-xs text-mode-trainText">
          {lookupStatus}
        </p>
      )}
      {lookupError && (
        <p role="alert" className="mt-2 text-xs text-wayfare-amberText">
          {lookupError}
        </p>
      )}
    </section>
  );
}
