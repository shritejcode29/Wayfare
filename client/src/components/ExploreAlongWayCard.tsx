import type { ExplorePlace } from '../types/route.ts';

interface ExploreAlongWayCardProps {
  places: ExplorePlace[];
  showExplore: boolean;
  loading?: boolean;
  error?: string | null;
  addedPlaceIds: string[];
  onToggleShow: () => void;
  onRetry?: () => void;
  onUseSamples?: () => void;
  onToggleAddPlace: (place: ExplorePlace) => void;
}

export default function ExploreAlongWayCard({
  places,
  showExplore,
  loading = false,
  error = null,
  addedPlaceIds,
  onToggleShow,
  onRetry,
  onUseSamples,
  onToggleAddPlace,
}: ExploreAlongWayCardProps) {
  return (
    <section
      aria-label="Explore along the way"
      className="rounded-card border border-wayfare-mintBorder/80 bg-wayfare-surface p-5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold text-wayfare-text">Explore along the way</h2>
        <button
          type="button"
          role="switch"
          aria-checked={showExplore}
          onClick={onToggleShow}
          className={`inline-flex min-h-touch items-center gap-2 rounded-full border px-3.5 text-xs font-medium transition-colors ${
            showExplore
              ? 'border-wayfare-teal bg-wayfare-teal text-white'
              : 'border-wayfare-border bg-wayfare-surface text-wayfare-textSecondary'
          }`}
        >
          <span>Show</span>
          <span>{showExplore ? 'ON' : 'OFF'}</span>
        </button>
      </div>

      <p className="mt-1.5 text-xs font-light text-wayfare-textSecondary">
        Optional. Turn it off for a direct trip.
      </p>

      {showExplore && (
        <div className="mt-4 space-y-3">
          {loading && (
            <div className="space-y-2.5" aria-busy="true">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="h-20 animate-pulse rounded-input border border-wayfare-borderSubtle bg-wayfare-bg"
                />
              ))}
            </div>
          )}

          {error && !loading && (
            <div
              role="alert"
              className="space-y-2 rounded-input border border-wayfare-amberBg bg-wayfare-amberBg/70 p-3 text-xs text-wayfare-amberText"
            >
              <p>{error}</p>
              <div className="flex flex-wrap gap-2">
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="min-h-touch rounded-input bg-wayfare-amberText px-3 text-xs font-medium text-white"
                  >
                    Retry
                  </button>
                )}
                {onUseSamples && (
                  <button
                    type="button"
                    onClick={onUseSamples}
                    className="min-h-touch rounded-input border border-wayfare-amberText bg-wayfare-surface px-3 text-xs font-medium text-wayfare-amberText"
                  >
                    Preview sample stops
                  </button>
                )}
              </div>
            </div>
          )}

          {!loading && !error && places.length === 0 && (
            <p className="rounded-input border border-wayfare-borderSubtle bg-wayfare-bg p-3 text-xs font-light text-wayfare-textSecondary">
              No places found near this route corridor.
            </p>
          )}

          {!loading && places.length > 0 && (
            <ul className="space-y-3">
              {places.map((place) => {
                const isAdded = addedPlaceIds.includes(place.id);
                return (
                  <li
                    key={place.id}
                    className="rounded-input border border-wayfare-borderSubtle bg-wayfare-bg/60 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-wayfare-text">
                            {place.name}
                          </span>
                          <span className="rounded-full bg-wayfare-mintLight px-2 py-0.5 text-[11px] font-medium capitalize text-mode-trainText">
                            {place.category}
                          </span>
                        </div>
                        {(place.note ?? place.address) && (
                          <p className="text-xs font-light text-wayfare-textSecondary">
                            {place.note ?? place.address}
                          </p>
                        )}
                        <p className="text-[11px] font-light text-wayfare-textSecondary">
                          {place.rating !== null && place.rating !== undefined
                            ? `★ ${place.rating.toFixed(1)}`
                            : 'OpenStreetMap data'}
                          {place.distanceFromRouteKm !== undefined
                            ? ` · ${place.distanceFromRouteKm} km from route`
                            : place.detourMin !== undefined
                              ? ` · +${place.detourMin} min stop`
                              : ''}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleAddPlace(place)}
                        className={`min-h-touch shrink-0 rounded-input px-3 text-xs font-medium transition-colors ${
                          isAdded
                            ? 'bg-mode-trainBg text-mode-trainText'
                            : 'border border-wayfare-teal bg-wayfare-surface text-wayfare-teal hover:bg-wayfare-mintSoft'
                        }`}
                      >
                        {isAdded ? 'Added' : 'Add to trip'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
