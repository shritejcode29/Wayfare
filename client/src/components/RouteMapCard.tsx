import { useEffect, useMemo, useRef, useState } from 'react';
import { GOOGLE_MAPS_API_KEY, loadGoogleMaps } from '../lib/googleMaps.ts';
import type { ExplorePlace, ScoredRoute } from '../types/route.ts';

interface RouteMapCardProps {
  route: ScoredRoute | null;
  explorePlaces: ExplorePlace[];
  showExplore: boolean;
}

export default function RouteMapCard({ route, explorePlaces, showExplore }: RouteMapCardProps) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const [mapLoadError, setMapLoadError] = useState<string | null>(null);

  const stops = useMemo(() => {
    if (!route || route.legs.length === 0) return [];
    const list = [route.legs[0].fromPlace];
    for (const leg of route.legs) {
      list.push(leg.toPlace);
    }
    return list;
  }, [route]);

  useEffect(() => {
    if (!GOOGLE_MAPS_API_KEY || !mapRef.current || stops.length === 0) return;

    let cancelled = false;

    void loadGoogleMaps(GOOGLE_MAPS_API_KEY)
      .then((g) => {
        if (cancelled || !mapRef.current) return;

        const map = new g.maps.Map(mapRef.current, {
          center: { lat: stops[0].lat, lng: stops[0].lng },
          zoom: 9,
          mapTypeControl: false,
          streetViewControl: false,
        });

        const bounds = new g.maps.LatLngBounds();
        const path: google.maps.LatLngLiteral[] = [];

        stops.forEach((stop, index) => {
          const position = { lat: stop.lat, lng: stop.lng };
          bounds.extend(position);
          path.push(position);

          new g.maps.Marker({
            position,
            map,
            label: String(index + 1),
            title: stop.name,
          });
        });

        new g.maps.Polyline({
          path,
          geodesic: true,
          strokeColor: '#0F766E',
          strokeOpacity: 0.9,
          strokeWeight: 4,
          map,
        });

        if (showExplore) {
          explorePlaces.forEach((place) => {
            const pos = { lat: place.lat, lng: place.lng };
            bounds.extend(pos);
            new g.maps.Marker({
              position: pos,
              map,
              title: `${place.name} (${place.category})`,
            });
          });
        }

        map.fitBounds(bounds, 40);
      })
      .catch((err) => {
        if (!cancelled) {
          setMapLoadError(err instanceof Error ? err.message : 'Unable to load map');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [stops, explorePlaces, showExplore]);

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

      {GOOGLE_MAPS_API_KEY && !mapLoadError ? (
        <div
          ref={mapRef}
          className="mt-3 h-64 w-full overflow-hidden rounded-input border border-wayfare-mintBorder bg-wayfare-bg"
        />
      ) : (
        <div className="mt-3 rounded-input border border-wayfare-mintBorder bg-wayfare-mintSoft/70 p-4">
          <p className="text-xs font-light text-wayfare-textSecondary">
            {mapLoadError ??
              'Interactive Google Map renders automatically when VITE_GOOGLE_MAPS_API_KEY is set in client/.env.'}
          </p>
          {route && (
            <ol className="mt-3 space-y-2 border-l-2 border-wayfare-teal pl-3">
              {stops.map((stop, idx) => (
                <li key={`${stop.name}-${idx}`} className="text-xs text-wayfare-text">
                  <span className="font-semibold text-wayfare-teal">{idx + 1}.</span> {stop.name}{' '}
                  <span className="font-light text-wayfare-textSecondary">
                    ({stop.lat.toFixed(3)}, {stop.lng.toFixed(3)})
                  </span>
                </li>
              ))}
            </ol>
          )}
          {showExplore && explorePlaces.length > 0 && (
            <div className="mt-3 border-t border-wayfare-mintBorder pt-2.5">
              <p className="text-[11px] font-medium text-mode-trainText">
                Explore markers on map ({explorePlaces.length}):
              </p>
              <ul className="mt-1 space-y-1">
                {explorePlaces.map((place) => (
                  <li key={place.id} className="text-xs font-light text-wayfare-textSecondary">
                    • {place.name} ({place.category})
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
