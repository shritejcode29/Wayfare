import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import ExploreAlongWayCard from '../components/ExploreAlongWayCard.tsx';
import RouteCard from '../components/RouteCard.tsx';
import RouteMapCard from '../components/RouteMapCard.tsx';
import SearchBar from '../components/SearchBar.tsx';
import TripPlannerPanel from '../components/TripPlannerPanel.tsx';
import { EXPLORE_ALONG_THE_WAY } from '../data/sampleRoutes.ts';
import { apiRequest } from '../lib/api.ts';
import { streamAiRequest, type AiPlanFields } from '../lib/ai.ts';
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
  from: { name: '', lat: null, lng: null },
  to: { name: '', lat: null, lng: null },
  date: '2027-01-12',
  departureTime: '08:00',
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
  const [routes, setRoutes] = useState<ScoredRoute[]>([]);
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
  const [searchFormKey, setSearchFormKey] = useState(0);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiPlanText, setAiPlanText] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);
  const [loadingAiPlan, setLoadingAiPlan] = useState(false);
  const [routeExplanation, setRouteExplanation] = useState('');
  const [explanationError, setExplanationError] = useState<string | null>(null);
  const [loadingExplanation, setLoadingExplanation] = useState(false);

  // Off by default: no extra /api/places/along-route calls until toggled ON
  const [showExplore, setShowExplore] = useState(false);
  const [explorePlaces, setExplorePlaces] = useState<ExplorePlace[]>([]);
  const [loadingExplore, setLoadingExplore] = useState(false);
  const [exploreError, setExploreError] = useState<string | null>(null);
  const [addedPlaces, setAddedPlaces] = useState<ExplorePlace[]>([]);

  const handleSearch = async (params: TripSearchParams) => {
    if (
      params.from.lat === null ||
      params.from.lng === null ||
      params.to.lat === null ||
      params.to.lng === null
    ) {
      setSearchError('Choose both a From and To place using search results or map pins.');
      return;
    }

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
            lat: params.from.lat,
            lng: params.from.lng,
            category: 'origin',
          },
          to: {
            name: params.to.name,
            lat: params.to.lat,
            lng: params.to.lng,
            category: 'destination',
          },
          date: params.date,
          departureTime: params.departureTime,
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

  const handleAiPlan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoadingAiPlan(true);
    setAiError(null);
    setAiPlanText('');
    setSearchError(null);
    try {
      await streamAiRequest('/api/ai/plan', { prompt: aiPrompt }, (item) => {
        if (item.type === 'searchParams') {
          const fields: AiPlanFields = item.data;
          setSearchParams({
            from: { ...fields.from },
            to: { ...fields.to },
            date: fields.date,
            departureTime: searchParams.departureTime,
            travellers: fields.travellers,
            budget: fields.budget,
          });
          setSearchFormKey((key) => key + 1);
        } else if (item.type === 'routes') {
          setRoutes(item.data.routes);
          setSelectedIndex(0);
          setActiveFilter(null);
          setBudgetWarningsByRoute({});
        } else if (item.type === 'text') {
          setAiPlanText((text) => text + item.data.text);
        }
      });
    } catch (error) {
      setAiError(error instanceof Error ? error.message : 'Unable to plan this trip.');
    } finally {
      setLoadingAiPlan(false);
    }
  };

  const handleExplainRoute = async () => {
    if (!selectedRoute || !selectedRoute.labels.includes('Recommended')) return;
    setLoadingExplanation(true);
    setExplanationError(null);
    setRouteExplanation('');
    try {
      await streamAiRequest('/api/ai/explain', { route: selectedRoute }, (item) => {
        if (item.type === 'text') {
          setRouteExplanation((text) => text + item.data.text);
        }
      });
    } catch (error) {
      setExplanationError(error instanceof Error ? error.message : 'Unable to explain this route.');
    } finally {
      setLoadingExplanation(false);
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

  useEffect(() => {
    setRouteExplanation('');
    setExplanationError(null);
  }, [selectedRoute]);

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

  const fromShort = searchParams.from.name.split(',')[0].trim() || 'Start';
  const toShort = searchParams.to.name.split(',')[0].trim() || 'Destination';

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
        key={searchFormKey}
        initialValues={searchParams}
        loading={loadingSearch}
        onSearch={(params) => void handleSearch(params)}
      />

      <section
        aria-label="AI trip planning"
        className="mt-4 rounded-card border border-wayfare-mintBorder bg-wayfare-surface p-5 shadow-sm sm:p-6"
      >
        <h2 className="text-lg font-semibold text-wayfare-text">Plan with AI</h2>
        <p className="mt-1 text-sm text-wayfare-textSecondary">
          Describe your trip and preferences. Check the suggested map pins before using the plan.
        </p>
        <form
          onSubmit={(event) => void handleAiPlan(event)}
          className="mt-3 flex flex-col gap-3 sm:flex-row"
        >
          <textarea
            required
            minLength={3}
            maxLength={2000}
            value={aiPrompt}
            onChange={(event) => setAiPrompt(event.target.value)}
            placeholder="Pune to IIT Bombay under 1000 rupees, I get motion sickness"
            aria-label="Describe your trip"
            className="min-h-20 flex-1 rounded-input border border-wayfare-border bg-wayfare-surface px-3.5 py-3 text-sm text-wayfare-text outline-none focus:border-wayfare-teal"
          />
          <button
            type="submit"
            disabled={loadingAiPlan}
            className="min-h-touch rounded-input bg-wayfare-teal px-5 text-sm font-medium text-white disabled:opacity-60"
          >
            {loadingAiPlan ? 'Planning…' : 'Find routes'}
          </button>
        </form>
        {aiError && (
          <p role="alert" className="mt-3 text-sm text-wayfare-amberText">
            {aiError}
          </p>
        )}
        {aiPlanText && (
          <p
            aria-live="polite"
            className="mt-3 whitespace-pre-wrap text-sm text-wayfare-textSecondary"
          >
            {aiPlanText}
          </p>
        )}
      </section>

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
          {selectedRoute?.labels.includes('Recommended') && (
            <section className="rounded-input border border-wayfare-mintBorder bg-wayfare-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-wayfare-text">Why this route?</h3>
                <button
                  type="button"
                  disabled={loadingExplanation}
                  onClick={() => void handleExplainRoute()}
                  className="min-h-touch rounded-input border border-wayfare-teal px-3 text-xs font-medium text-wayfare-teal disabled:opacity-60"
                >
                  {loadingExplanation ? 'Explaining…' : 'Explain recommendation'}
                </button>
              </div>
              {routeExplanation && (
                <p aria-live="polite" className="mt-2 text-sm text-wayfare-textSecondary">
                  {routeExplanation}
                </p>
              )}
              {explanationError && (
                <p role="alert" className="mt-2 text-sm text-wayfare-amberText">
                  {explanationError}
                </p>
              )}
            </section>
          )}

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
                {searchParams.from.lat === null || searchParams.to.lat === null
                  ? 'Choose both places to start your route search'
                  : 'No routes match your budget filter'}
              </p>
              <p className="mt-1 text-sm font-light text-wayfare-textSecondary">
                {searchParams.from.lat === null || searchParams.to.lat === null
                  ? 'Search for a place or pin it on the map, then compare routes.'
                  : 'Try increasing your max budget per person or clear the active filter.'}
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
        budget={searchParams.budget}
        selectedRoute={selectedRoute}
        addedPlaces={addedPlaces}
        onRemovePlace={(id) => setAddedPlaces((prev) => prev.filter((p) => p.id !== id))}
      />
    </main>
  );
}
