import type { LatLngTuple } from 'leaflet';
import { useEffect, useMemo } from 'react';
import { CircleMarker, MapContainer, Popup, Polyline, TileLayer, useMap } from 'react-leaflet';
import type { ExplorePlace, ScoredRoute } from '../types/route.ts';
import { decodePolyline } from '../lib/polyline.ts';

interface RouteMapCardProps {
  route: ScoredRoute | null;
  explorePlaces: ExplorePlace[];
  showExplore: boolean;
}

interface FitRouteProps {
  positions: LatLngTuple[];
}

function FitRoute({ positions }: FitRouteProps) {
  const map = useMap();

  useEffect(() => {
    if (positions.length === 1) map.setView(positions[0], 13);
    else if (positions.length > 1) map.fitBounds(positions, { padding: [24, 24] });
  }, [map, positions]);

  return null;
}

export default function RouteMapCard({ route, explorePlaces, showExplore }: RouteMapCardProps) {
  const stops = useMemo(() => {
    if (!route || route.legs.length === 0) return [];
    return [route.legs[0].fromPlace, ...route.legs.map((leg) => leg.toPlace)];
  }, [route]);
  const positions = useMemo(
    () => stops.map((stop) => [stop.lat, stop.lng] as LatLngTuple),
    [stops],
  );
  const explorePositions = useMemo(
    () => (showExplore ? explorePlaces : []).map((place) => [place.lat, place.lng] as LatLngTuple),
    [explorePlaces, showExplore],
  );
  const fitPositions = useMemo(
    () => [...positions, ...explorePositions],
    [positions, explorePositions],
  );
  const firstPosition = positions[0];
  const modeColors: Record<string, string> = {
    train: '#0B544F',
    metro: '#2B3A8C',
    bus: '#8A1F4A',
    cab: '#D97706',
    auto: '#CA8A04',
    walk: '#333333',
    flight: '#2563EB',
    'self-drive': '#475569',
  };

  return (
    <section
      aria-label="Route map"
      className="rounded-card border border-wayfare-mintBorder/80 bg-wayfare-surface p-5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-wayfare-text">Route map</h2>
        <span className="rounded-full bg-wayfare-mintSoft px-2.5 py-0.5 text-xs font-light text-mode-trainText">
          {stops.length} stop(s)
        </span>
      </div>

      {firstPosition ? (
        <MapContainer
          center={firstPosition}
          zoom={8}
          scrollWheelZoom={false}
          className="mt-3 h-64 w-full overflow-hidden rounded-input border border-wayfare-mintBorder"
        >
          <TileLayer
            attribution="© OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitRoute positions={fitPositions} />
          {route?.legs.map((leg, index) => {
            const decoded = leg.polyline ? decodePolyline(leg.polyline) : [];
            const legPositions =
              decoded.length > 0
                ? decoded.map((point) => [point.lat, point.lng] as LatLngTuple)
                : ([
                    [leg.fromPlace.lat, leg.fromPlace.lng],
                    [leg.toPlace.lat, leg.toPlace.lng],
                  ] as LatLngTuple[]);
            return (
              <Polyline
                key={`${leg.mode}-${index}`}
                positions={legPositions}
                pathOptions={{
                  color: modeColors[leg.mode] ?? '#4D7C0F',
                  weight: 5,
                  opacity: 0.9,
                }}
              />
            );
          })}
          {stops.map((stop, index) => (
            <CircleMarker
              key={`${stop.name}-${index}`}
              center={[stop.lat, stop.lng]}
              radius={8}
              pathOptions={{ color: '#FFFFFF', fillColor: '#4D7C0F', fillOpacity: 1, weight: 2 }}
            >
              <Popup>{stop.name}</Popup>
            </CircleMarker>
          ))}
          {showExplore &&
            explorePlaces.map((place) => (
              <CircleMarker
                key={place.id}
                center={[place.lat, place.lng]}
                radius={6}
                pathOptions={{ color: '#FFFFFF', fillColor: '#D97706', fillOpacity: 1, weight: 2 }}
              >
                <Popup>
                  {place.name} ({place.category})
                </Popup>
              </CircleMarker>
            ))}
        </MapContainer>
      ) : (
        <p className="mt-3 rounded-input border border-wayfare-mintBorder bg-wayfare-mintSoft/70 p-4 text-xs font-light text-wayfare-textSecondary">
          Search for a route to see it on the map.
        </p>
      )}
    </section>
  );
}
