import { useCallback, useEffect, useMemo, useState } from 'react';
import ExploreAlongWayCard from '../components/ExploreAlongWayCard.tsx';
import RouteCard from '../components/RouteCard.tsx';
import RouteMapCard from '../components/RouteMapCard.tsx';
import SearchBar from '../components/SearchBar.tsx';
import TripPlannerPanel from '../components/TripPlannerPanel.tsx';
import { EXPLORE_ALONG_THE_WAY, INITIAL_SAMPLE_ROUTES } from '../data/sampleRoutes.ts';
import { apiRequest } from '../lib/api.ts';
import { encodePolyline } from '../lib/polyline.ts';
import type {
  AlongRoutePlacesResponse,
  ExplorePlace,
  RecalculateRouteResponse,
  RouteSearchResponse,
  ScoredRoute,
  TransportMode,
} from '../types/route.ts';
import type { TripSearchParams } from '../types/tripSearch.ts';

type FilterChip = 'Recommended' | 'Cheapest' | 'Fastest' | 'Fewest changes' | 'Within my budget';

const FILTER_CHIPS: readonly FilterChip[] = [
  'Recommended',
  'Cheapest',
  'Fastest',
  'Fewest changes',
  'Within my budget',
];

const INITIAL_SEARCH: TripSearchParams = {
  from: { name: 'Pune', lat: 18.5204, lng: 73.8567 },
  to: { name: 'IIT Bombay, Powai, Mumbai', lat: 19.1334, lng: 72.9133 },
  date: '2027-01-12',
  travellers: 2,
  budget: 1000,
};

function routeKey(route: ScoredRoute, index: number): string {
  return `${index}-${route.legs.map((l) => `${l.mode}:${l.fromPlace.name}-${l.toPlace.name}`).join('|')}`;
}

function buildRoutePolyline(route: ScoredRoute | null): string {
  if (!route || route.legs.length === 0) return '';
  const points = [
    { lat: route.legs[0].fromPlace.lat, lng: route.legs[0].fromPlace.lng },
    ...route.legs.map((leg) => ({ lat: leg.toPlace.lat, lng: leg.toPlace.lng })),
  ];
  return encodePolyline(points);
}

export default function HomePage() {
  const [searchParams, setSearchParams] = useState<TripSearchParams>(INITIAL_SEARCH);
  const [routes, setRoutes] = useState<ScoredRoute[]>(INITIAL_SAMPLE_ROUTES);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [activeFilter, setActiveFilter] = useState<FilterChip | null>(null);

  const [loadingSearch, setLoadingSearch] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [recalcState, setRecalcState] = useState<{
    routeIndex: number;
    legIndex: number;
  } | null>(null);
  const [recalcError, setRecalcError] = useState<string | null>(null);
  const [budgetWarningsByRoute, setBudgetWarningsByRoute] = useState<Record<number, boolean>>({});

  // Off by default: no extra /api/places/along-route calls until toggled ON
  const [showExplore, setShowExplore] = useState(false);
  const [explorePlaces, setExplorePlaces] = useState<ExplorePlace[]>([]);
  const [loadingExplore, setLoadingExplore] = useState(false);
  const [exploreError, setExploreError] = useState<string | null>(null);
  const [addedPlaces, setAddedPlaces] = useState<ExplorePlace[]>([]);

  const handleSearch = async (params: TripSearchParams) => {
    setSearchParams(params);
    setLoadingSearch(true);
    setSearchError(null);
    setRecalcError(null);
    setBudgetWarningsByRoute({});

    try {
      const response = await apiRequest<RouteSearchResponse>('/api/routes/search', {
        method: 'POST',
        body: JSON.stringify({
          from: {
            name: params.from.name,
            lat: params.from.lat ?? 18.5204,
            lng: params.from.lng ?? 73.8567,
            googlePlaceId: params.from.googlePlaceId,
            category: 'origin',
          },
          to: {
            name: params.to.name,
            lat: params.to.lat ?? 19.1334,
            lng: params.to.lng ?? 72.9133,
            googlePlaceId: params.to.googlePlaceId,
            category: 'destination',
          },
          date: params.date,
          travellers: params.travellers,
          budget: params.budget,
        }),
      });

      setRoutes(response.routes);
      setSelectedIndex(0);
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Unable to fetch routes from the server.',
      );
    } finally {
      setLoadingSearch(false);
    }
  };

  const handleSwitchLeg = async (routeIndex: number, legIndex: number, newMode: TransportMode) => {
    const targetRoute = routes[routeIndex];
    if (!targetRoute) return;

    setRecalcState({ routeIndex, legIndex });
    setRecalcError(null);

    try {
      const response = await apiRequest<RecalculateRouteResponse>('/api/routes/recalculate', {
        method: 'POST',
        body: JSON.stringify({
          route: targetRoute,
          legIndex,
          newMode,
          budget: searchParams.budget,
          travellers: searchParams.travellers,
        }),
      });

      setRoutes((prev) => prev.map((item, idx) => (idx === routeIndex ? response.route : item)));
      setBudgetWarningsByRoute((prev) => ({
        ...prev,
        [routeIndex]: response.budgetWarning,
      }));
    } catch (err) {
      setRecalcError(
        err instanceof Error ? err.message : 'Unable to recalculate leg mode right now.',
      );
    } finally {
      setRecalcState(null);
    }
  };

  const filteredEntries = useMemo(() => {
    const indexed = routes.map((route, originalIndex) => ({ route, originalIndex }));
    if (!activeFilter) return indexed;
    if (activeFilter === 'Within my budget') {
      return indexed.filter(({ route }) => route.withinBudget);
    }
    const matching = indexed.filter(({ route }) => route.labels.includes(activeFilter));
    return matching.length > 0 ? matching : indexed;
  }, [routes, activeFilter]);

  const selectedRoute = routes[selectedIndex] ?? filteredEntries[0]?.route ?? null;
  const selectedPolyline = useMemo(() => buildRoutePolyline(selectedRoute), [selectedRoute]);

  const fetchAlongRoutePlaces = useCallback(async (polyline: string) => {
    if (!polyline) return;
    setLoadingExplore(true);
    setExploreError(null);

    try {
      const params = new URLSearchParams({
        polyline,
        radiusMeters: '3500',
        limit: '8',
      });
      const data = await apiRequest<AlongRoutePlacesResponse>(
        `/api/places/along-route?${params.toString()}`,
      );
      setExplorePlaces(data.places);
    } catch (err) {
      setExplorePlaces([]);
      setExploreError(
        err instanceof Error ? err.message : 'Unable to load places along this route.',
      );
    } finally {
      setLoadingExplore(false);
    }
  }, []);

  useEffect(() => {
    if (!showExplore || !selectedPolyline) return;
    void fetchAlongRoutePlaces(selectedPolyline);
  }, [showExplore, selectedPolyline, fetchAlongRoutePlaces]);

  const handleToggleExploreShow = () => {
    setShowExplore((prev) => !prev);
  };

  const handleToggleExplorePlace = (place: ExplorePlace) => {
    setAddedPlaces((prev) =>
      prev.some((item) => item.id === place.id)
        ? prev.filter((item) => item.id !== place.id)
        : [...prev, place],
    );
  };

  const fromShort = searchParams.from.name.split(',')[0].trim() || searchParams.from.name;
  const toShort = searchParams.to.name.split(',')[0].trim() || searchParams.to.name;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <section className="space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full bg-wayfare-mintLight px-3.5 py-1.5 text-xs font-normal text-mode-trainText">
          <span>Multi-leg door-to-door trip planner</span>
        </div>

        <h1 className="max-w-3xl text-3xl font-bold leading-tight tracking-tight text-wayfare-text sm:text-5xl">
          Pin your exact destination. We chain every way to reach it.
        </h1>

        <p className="max-w-2xl text-base font-light leading-relaxed text-wayfare-textSecondary sm:text-lg">
          Multi-leg routes with train, metro, bus, cab and walking, including the last stretch to
          your exact spot.
        </p>
      </section>

      <SearchBar
        initialValues={INITIAL_SEARCH}
        loading={loadingSearch}
        onSearch={(params) => void handleSearch(params)}
      />

      <section
        aria-label="Route results and map"
        className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12"
      >
        <div className="space-y-5 lg:col-span-7">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold tracking-tight text-wayfare-text">
              {fromShort} to {toShort}: {filteredEntries.length} ways, step by step
            </h2>
            <p className="text-xs font-light text-wayfare-textSecondary">
              Prices are approximate (approx.) based on configurable fare formulas. Wayfare does not
              book tickets.
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter routes"
            className="flex flex-wrap items-center gap-2"
          >
            {FILTER_CHIPS.map((chip) => {
              const active = activeFilter === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveFilter((prev) => (prev === chip ? null : chip))}
                  className={`min-h-touch rounded-full px-4 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-wayfare-teal text-white'
                      : 'border border-wayfare-mintBorder bg-wayfare-surface text-wayfare-textSecondary hover:bg-wayfare-mintSoft hover:text-wayfare-text'
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>

          {searchError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-wayfare-amberBg bg-wayfare-amberBg/70 p-4 text-sm text-wayfare-amberText"
            >
              <span>Could not refresh routes ({searchError}).</span>
              <button
                type="button"
                onClick={() => void handleSearch(searchParams)}
                className="min-h-touch rounded-input bg-wayfare-amberText px-3.5 text-xs font-medium text-white"
              >
                Retry
              </button>
            </div>
          )}

          {recalcError && (
            <div
              role="alert"
              className="rounded-input border border-wayfare-amberBg bg-wayfare-amberBg/70 px-4 py-3 text-xs text-wayfare-amberText"
            >
              {recalcError}
            </div>
          )}

          {loadingSearch ? (
            <div className="space-y-4" aria-busy="true" aria-label="Loading routes">
              {[0, 1].map((skeleton) => (
                <div
                  key={skeleton}
                  className="h-56 animate-pulse rounded-card border border-wayfare-mintBorder bg-wayfare-surface p-6"
                />
              ))}
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="rounded-card border border-wayfare-mintBorder bg-wayfare-surface p-8 text-center">
              <p className="text-base font-semibold text-wayfare-text">
                No routes match your budget filter
              </p>
              <p className="mt-1 text-sm font-light text-wayfare-textSecondary">
                Try increasing your max budget per person or clear the active filter.
              </p>
              <button
                type="button"
                onClick={() => setActiveFilter(null)}
                className="mt-4 min-h-touch rounded-input bg-wayfare-teal px-4 text-sm font-medium text-white"
              >
                Show all routes
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {filteredEntries.map(({ route, originalIndex }) => (
                <RouteCard
                  key={routeKey(route, originalIndex)}
                  route={route}
                  isSelected={selectedIndex === originalIndex}
                  recalculatingLegIndex={
                    recalcState?.routeIndex === originalIndex ? recalcState.legIndex : null
                  }
                  budgetWarning={Boolean(budgetWarningsByRoute[originalIndex])}
                  onSelect={() => setSelectedIndex(originalIndex)}
                  onSwitchLeg={(legIdx, newMode) =>
                    void handleSwitchLeg(originalIndex, legIdx, newMode)
                  }
                />
              ))}
            </div>
          )}
        </div>

        <aside className="space-y-6 lg:col-span-5">
          <RouteMapCard
            route={selectedRoute}
            explorePlaces={explorePlaces}
            showExplore={showExplore}
          />

          <ExploreAlongWayCard
            places={explorePlaces}
            showExplore={showExplore}
            loading={loadingExplore}
            error={exploreError}
            addedPlaceIds={addedPlaces.map((p) => p.id)}
            onToggleShow={handleToggleExploreShow}
            onRetry={() => void fetchAlongRoutePlaces(selectedPolyline)}
            onUseSamples={() => {
              setExploreError(null);
              setExplorePlaces(EXPLORE_ALONG_THE_WAY);
            }}
            onToggleAddPlace={handleToggleExplorePlace}
          />
        </aside>
      </section>

      <TripPlannerPanel
        fromName={fromShort}
        toName={toShort}
        date={searchParams.date}
        travellers={searchParams.travellers}
        selectedRoute={selectedRoute}
        addedPlaces={addedPlaces}
        onRemovePlace={(id) => setAddedPlaces((prev) => prev.filter((p) => p.id !== id))}
      />
    </main>
  );
}
