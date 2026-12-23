import { AppError } from '../middleware/errorHandler.js';
import type {
  RecalculateRouteInput,
  RouteSearchInput,
  RouteWeights,
} from '../schemas/routeSearch.schema.js';
import type {
  IEstimatedTotal,
  ILeg,
  IPlace,
  IRoute,
  RouteLabel,
  TransportMode,
} from '../types/domain.js';
import { encodePolyline } from '../utils/polyline.js';
import {
  computeLegMetrics,
  type FareConfigMap,
  loadActiveFareConfigs,
} from './fareEngine.service.js';
import { estimateRoutedKm } from './hubGraph.service.js';
import type { RoutingProvider } from './maps.service.js';
import type { TransitStop, TransitStopProvider } from './transitStops.service.js';
import type { ScheduledDeparture, TimetableSearchProvider } from './timetable.service.js';
import { logger } from '../utils/logger.js';

export interface ScoredRoute extends IRoute {
  comfortScoreAvg: number;
  fareLabel: 'approx.';
  withinBudget: boolean;
  recommendationScore: number;
}

export interface RouteSearchResponse {
  routes: ScoredRoute[];
  bestWithinBudget: ScoredRoute | null;
  meta: {
    fareLabel: 'approx.';
    travellers: number;
    budget: number;
    currency: string;
    coverageNotice?: string;
  };
}

export interface RecalculateRouteResponse {
  route: ScoredRoute;
  budgetWarning: boolean;
  fareLabel: 'approx.';
  estimatedTotal: IEstimatedTotal;
}

const DEFAULT_WEIGHTS: RouteWeights = {
  timeWeight: 0.4,
  costWeight: 0.15,
  comfortWeight: 25,
  changePenalty: 20,
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

const MAHARASHTRA_BOUNDARY: Array<[number, number]> = [
  [15.6, 73.5],
  [16, 73],
  [17, 72.6],
  [18.5, 72.6],
  [20.3, 72.6],
  [21, 72.8],
  [22.1, 73.8],
  [21.8, 75.1],
  [21.9, 76.8],
  [21.6, 78.4],
  [21.2, 80.1],
  [20.3, 80.9],
  [19.1, 80.7],
  [18, 80.3],
  [17, 79.9],
  [16, 79.2],
  [15.6, 77.5],
];

function isInMaharashtra(place: IPlace): boolean {
  const { lat, lng } = place;
  let inside = false;
  for (
    let current = 0, previous = MAHARASHTRA_BOUNDARY.length - 1;
    current < MAHARASHTRA_BOUNDARY.length;
    previous = current++
  ) {
    const [currentLat, currentLng] = MAHARASHTRA_BOUNDARY[current];
    const [previousLat, previousLng] = MAHARASHTRA_BOUNDARY[previous];
    const crosses =
      currentLat > lat !== previousLat > lat &&
      lng <
        ((previousLng - currentLng) * (lat - currentLat)) / (previousLat - currentLat) + currentLng;
    if (crosses) inside = !inside;
  }
  return inside;
}

function estimatedPolyline(from: IPlace, to: IPlace): string {
  return encodePolyline([
    { lat: from.lat, lng: from.lng },
    { lat: to.lat, lng: to.lng },
  ]);
}

function buildSwitchableModes(mode: TransportMode, distanceKm: number): TransportMode[] {
  const candidates: TransportMode[] =
    distanceKm <= 8
      ? ['walk', 'auto', 'cab', 'bus']
      : distanceKm <= 40
        ? ['bus', 'metro', 'auto', 'cab', 'train']
        : ['train', 'bus', 'cab', 'self-drive'];
  return Array.from(new Set(candidates.filter((candidate) => candidate !== mode)));
}

function makeEstimatedLeg(
  mode: TransportMode,
  from: IPlace,
  to: IPlace,
  distanceKm: number,
  fareMap: FareConfigMap,
): ILeg {
  const metrics = computeLegMetrics(distanceKm, fareMap[mode]);
  return {
    mode,
    fromPlace: from,
    toPlace: to,
    distanceKm: round1(distanceKm),
    durationMin: metrics.durationMin,
    fareMin: metrics.fareMin,
    fareMax: metrics.fareMax,
    comfortScore: metrics.comfortScore,
    switchableModes: buildSwitchableModes(mode, distanceKm),
    polyline: estimatedPolyline(from, to),
    dataConfidence: 'estimated',
  };
}

function makeScheduledLeg(
  departure: ScheduledDeparture,
  fareMap: FareConfigMap,
  nextDepartures: ScheduledDeparture[],
): ILeg {
  const metrics = computeLegMetrics(departure.distanceKm, fareMap[departure.mode]);
  const durationMin =
    departure.departureAt && departure.arrivalAt
      ? Math.max(
          1,
          Math.round((Date.parse(departure.arrivalAt) - Date.parse(departure.departureAt)) / 60000),
        )
      : (departure.durationMin ?? metrics.durationMin);
  return {
    mode: departure.mode,
    fromPlace: {
      name: departure.fromStation.name,
      lat: departure.fromStation.lat,
      lng: departure.fromStation.lng,
      category: 'transit',
    },
    toPlace: {
      name: departure.toStation.name,
      lat: departure.toStation.lat,
      lng: departure.toStation.lng,
      category: 'transit',
    },
    distanceKm: round1(departure.distanceKm),
    durationMin,
    fareMin: metrics.fareMin,
    fareMax: metrics.fareMax,
    comfortScore: metrics.comfortScore,
    switchableModes: buildSwitchableModes(departure.mode, departure.distanceKm),
    polyline: estimatedPolyline(
      {
        name: departure.fromStation.name,
        lat: departure.fromStation.lat,
        lng: departure.fromStation.lng,
        category: 'transit',
      },
      {
        name: departure.toStation.name,
        lat: departure.toStation.lat,
        lng: departure.toStation.lng,
        category: 'transit',
      },
    ),
    dataConfidence: departure.verified ? 'scheduled' : 'unverified',
    ...(departure.departureAt ? { scheduledDepartureAt: departure.departureAt } : {}),
    ...(departure.arrivalAt ? { scheduledArrivalAt: departure.arrivalAt } : {}),
    ...(departure.frequency ? { scheduledFrequency: departure.frequency } : {}),
    nextDepartures: nextDepartures
      .filter((next): next is ScheduledDeparture & { departureAt: string; arrivalAt: string } =>
        Boolean(next.departureAt && next.arrivalAt && next.verified === departure.verified),
      )
      .slice(0, 3)
      .map((next) => ({
        departureAt: next.departureAt,
        arrivalAt: next.arrivalAt,
        serviceName: next.serviceName,
      })),
    bookingUrl: departure.bookingUrl,
  };
}

async function tryProviderLeg(
  provider: RoutingProvider | undefined,
  mode: 'cab' | 'walk',
  from: IPlace,
  to: IPlace,
  fareMap: FareConfigMap,
): Promise<ILeg> {
  if (!provider) {
    throw new AppError(
      'ORS_BASE_URL and ORS_API_KEY must be configured for walking and driving routes.',
      503,
      'ROUTING_NOT_CONFIGURED',
    );
  }

  const result =
    mode === 'cab'
      ? await provider.getDrivingLeg({ origin: from, destination: to })
      : await provider.getWalkingLeg({ origin: from, destination: to });
  const metrics = computeLegMetrics(result.distanceKm, fareMap[mode]);
  return {
    mode,
    fromPlace: from,
    toPlace: to,
    distanceKm: round1(result.distanceKm),
    durationMin: result.durationMin > 0 ? round1(result.durationMin) : metrics.durationMin,
    fareMin: metrics.fareMin,
    fareMax: metrics.fareMax,
    comfortScore: metrics.comfortScore,
    switchableModes: buildSwitchableModes(mode, result.distanceKm),
    polyline: result.polyline || estimatedPolyline(from, to),
    dataConfidence: 'provider',
  };
}

function chooseTransitPair(
  origins: TransitStop[],
  destinations: TransitStop[],
): { origin: TransitStop; destination: TransitStop; modes: TransportMode[] } | null {
  const pairs = origins.flatMap((origin) =>
    destinations.map((destination) => ({
      origin,
      destination,
      modes: origin.modes.filter((mode) => destination.modes.includes(mode)),
      accessDistance: origin.distanceKm + destination.distanceKm,
    })),
  );
  const compatible = pairs
    .filter((pair) => pair.modes.length > 0)
    .sort((a, b) => a.accessDistance - b.accessDistance);
  const pair = compatible[0];
  return pair ? { origin: pair.origin, destination: pair.destination, modes: pair.modes } : null;
}

function stopAccessMode(stop: TransitStop): 'cab' | 'walk' {
  return stop.distanceKm <= 3.5 ? 'walk' : 'cab';
}

function scoreAndAggregateRoute(
  legs: ILeg[],
  budget: number | undefined,
  weights: RouteWeights,
): ScoredRoute {
  const totalDurationMin = legs.reduce((sum, leg) => sum + leg.durationMin, 0);
  const totalFareMin = legs.reduce((sum, leg) => sum + leg.fareMin, 0);
  const totalFareMax = legs.reduce((sum, leg) => sum + leg.fareMax, 0);
  const changes = Math.max(0, legs.length - 1);
  const comfortScoreAvg =
    Math.round((legs.reduce((sum, leg) => sum + leg.comfortScore, 0) / legs.length) * 100) / 100;

  let penaltySum = 0;
  let previousMode: TransportMode | null = null;
  for (const leg of legs) {
    const midFare = (leg.fareMin + leg.fareMax) / 2;
    const transferPenalty =
      previousMode !== null && previousMode !== leg.mode ? weights.changePenalty : 0;
    const comfortPenalty = (5 - leg.comfortScore) * weights.comfortWeight;
    penaltySum +=
      leg.durationMin * weights.timeWeight +
      midFare * weights.costWeight +
      comfortPenalty +
      transferPenalty;
    previousMode = leg.mode;
  }

  const withinBudget = budget === undefined ? true : totalFareMax <= budget;
  const labels: RouteLabel[] = [];
  if (budget !== undefined) {
    labels.push(withinBudget ? 'Within your budget' : 'Over your budget');
  }

  return {
    legs,
    totalDurationMin,
    totalFareMin,
    totalFareMax,
    changes,
    labels,
    comfortScoreAvg,
    fareLabel: 'approx.',
    withinBudget,
    recommendationScore: Math.round((10000 - penaltySum) * 100) / 100,
  };
}

function routeSignature(legs: ILeg[]): string {
  return legs
    .map(
      (leg) =>
        `${leg.mode}:${leg.fromPlace.lat.toFixed(4)},${leg.fromPlace.lng.toFixed(4)}>${leg.toPlace.lat.toFixed(4)},${leg.toPlace.lng.toFixed(4)}`,
    )
    .join('|');
}

function assignComparisonLabels(routes: ScoredRoute[]): void {
  if (routes.length === 0) return;
  const cheapest = [...routes].sort(
    (a, b) => a.totalFareMin - b.totalFareMin || a.totalDurationMin - b.totalDurationMin,
  )[0];
  const fastest = [...routes].sort(
    (a, b) => a.totalDurationMin - b.totalDurationMin || a.totalFareMin - b.totalFareMin,
  )[0];
  const fewest = [...routes].sort(
    (a, b) => a.changes - b.changes || a.totalDurationMin - b.totalDurationMin,
  )[0];
  const recommended = [...routes].sort((a, b) => b.recommendationScore - a.recommendationScore)[0];

  for (const [route, label] of [
    [fewest, 'Fewest changes'],
    [fastest, 'Fastest'],
    [cheapest, 'Cheapest'],
    [recommended, 'Recommended'],
  ] as Array<[ScoredRoute, RouteLabel]>) {
    if (!route.labels.includes(label)) route.labels.unshift(label);
  }
}

export class RouteEngineService {
  constructor(
    private readonly fareConfigOverrideOrProvider?: FareConfigMap | RoutingProvider,
    private readonly routingProviderOverride?: RoutingProvider,
    private readonly transitStopProvider?: TransitStopProvider,
    private readonly timetableProvider?: TimetableSearchProvider,
  ) {}

  private async getFareMap(): Promise<FareConfigMap> {
    if (this.fareConfigOverrideOrProvider && 'train' in this.fareConfigOverrideOrProvider) {
      return this.fareConfigOverrideOrProvider as FareConfigMap;
    }
    return loadActiveFareConfigs();
  }

  private getRoutingProvider(): RoutingProvider | undefined {
    if (this.routingProviderOverride) return this.routingProviderOverride;
    if (this.fareConfigOverrideOrProvider && 'getDrivingLeg' in this.fareConfigOverrideOrProvider) {
      return this.fareConfigOverrideOrProvider;
    }
    return undefined;
  }

  async searchRoutes(input: RouteSearchInput): Promise<RouteSearchResponse> {
    if (!isInMaharashtra(input.from) || !isInMaharashtra(input.to)) {
      throw new AppError(
        'Limited data for this area. Wayfare currently supports pinned locations in Maharashtra.',
        422,
        'LIMITED_AREA_COVERAGE',
      );
    }

    const fareMap = await this.getFareMap();
    const provider = this.getRoutingProvider();
    const weights: RouteWeights = { ...DEFAULT_WEIGHTS, ...input.weights };
    const directDistance = estimateRoutedKm(input.from, input.to);
    const candidateMap = new Map<string, ScoredRoute>();
    let coverageNotice: string | undefined;

    const addCandidate = (legs: ILeg[]) => {
      if (legs.length === 0) return;
      if (
        legs[legs.length - 1].toPlace.lat !== input.to.lat ||
        legs[legs.length - 1].toPlace.lng !== input.to.lng
      )
        return;
      const route = scoreAndAggregateRoute(legs, input.budget, weights);
      const signature = routeSignature(legs);
      if (!candidateMap.has(signature)) candidateMap.set(signature, route);
    };

    const cabLeg = await tryProviderLeg(provider, 'cab', input.from, input.to, fareMap);
    addCandidate([cabLeg]);

    if (directDistance <= 40) {
      const walkLeg = await tryProviderLeg(provider, 'walk', input.from, input.to, fareMap);
      addCandidate([walkLeg]);
      addCandidate([makeEstimatedLeg('bus', input.from, input.to, directDistance, fareMap)]);
    }

    if (this.timetableProvider) {
      try {
        const departures = await this.timetableProvider.findNextDepartures({
          origin: input.from,
          destination: input.to,
          date: input.date,
          time: input.departureTime,
        });
        for (const departure of departures) {
          const stationOrigin: IPlace = {
            name: departure.fromStation.name,
            lat: departure.fromStation.lat,
            lng: departure.fromStation.lng,
            category: 'transit',
          };
          const stationDestination: IPlace = {
            name: departure.toStation.name,
            lat: departure.toStation.lat,
            lng: departure.toStation.lng,
            category: 'transit',
          };
          const legs: ILeg[] = [];
          const accessDistance = estimateRoutedKm(input.from, stationOrigin);
          if (accessDistance > 0.15) {
            legs.push(
              await tryProviderLeg(
                provider,
                accessDistance <= 3.5 ? 'walk' : 'cab',
                input.from,
                stationOrigin,
                fareMap,
              ),
            );
          }
          legs.push(makeScheduledLeg(departure, fareMap, departures));

          const lastMileDistance = estimateRoutedKm(stationDestination, input.to);
          if (lastMileDistance > 0.15) {
            legs.push(
              await tryProviderLeg(
                provider,
                lastMileDistance <= 3.5 ? 'walk' : 'cab',
                stationDestination,
                input.to,
                fareMap,
              ),
            );
          } else {
            legs.push(
              makeEstimatedLeg('walk', stationDestination, input.to, lastMileDistance, fareMap),
            );
          }
          addCandidate(legs);
        }
      } catch (error) {
        logger.warn('Timetable lookup failed; continuing with estimated route options', {
          reason: error instanceof Error ? error.message : String(error),
        });
        coverageNotice =
          'Limited data for this area: timetable data is temporarily unavailable. Any displayed transit times are estimates.';
      }
    }

    if (directDistance >= 20 && this.transitStopProvider) {
      try {
        const [originStops, destinationStops] = await Promise.all([
          this.transitStopProvider.findNearbyStops(input.from),
          this.transitStopProvider.findNearbyStops(input.to),
        ]);
        const pair = chooseTransitPair(originStops, destinationStops);
        if (pair) {
          const trunkDistance = estimateRoutedKm(pair.origin.place, pair.destination.place);
          for (const mode of pair.modes) {
            const legs: ILeg[] = [];
            if (pair.origin.distanceKm > 0.15) {
              legs.push(
                await tryProviderLeg(
                  provider,
                  stopAccessMode(pair.origin),
                  input.from,
                  pair.origin.place,
                  fareMap,
                ),
              );
            }
            legs.push(
              makeEstimatedLeg(
                mode,
                pair.origin.place,
                pair.destination.place,
                trunkDistance,
                fareMap,
              ),
            );
            if (pair.destination.distanceKm > 0.15) {
              legs.push(
                await tryProviderLeg(
                  provider,
                  stopAccessMode(pair.destination),
                  pair.destination.place,
                  input.to,
                  fareMap,
                ),
              );
            } else if (legs[legs.length - 1]?.toPlace !== input.to) {
              legs.push(
                await tryProviderLeg(provider, 'walk', pair.destination.place, input.to, fareMap),
              );
            }
            addCandidate(legs);
          }
        } else {
          coverageNotice =
            'Limited data for this area: no nearby OSM transit stops form a compatible corridor. Showing available road routes only.';
        }
      } catch (error) {
        logger.warn('Transit stop lookup failed; using road-only route options', {
          reason: error instanceof Error ? error.message : String(error),
        });
        coverageNotice =
          'Limited data for this area: transit stop data is temporarily unavailable. Showing available road routes only.';
      }
    } else if (directDistance >= 20) {
      coverageNotice =
        'Limited data for this area: transit corridor data is unavailable. Showing available road routes only.';
    }

    if (directDistance >= 20 && !candidateMap.size) {
      throw new AppError(
        'Limited data for this area. No usable route could be calculated.',
        422,
        'LIMITED_AREA_COVERAGE',
      );
    }

    const allRoutes = Array.from(candidateMap.values());
    assignComparisonLabels(allRoutes);
    allRoutes.sort((a, b) => {
      const aRecommended = a.labels.includes('Recommended') ? 1 : 0;
      const bRecommended = b.labels.includes('Recommended') ? 1 : 0;
      return bRecommended - aRecommended || b.recommendationScore - a.recommendationScore;
    });

    if (allRoutes.length === 0) {
      throw new AppError(
        'Limited data for this area. No usable route could be calculated.',
        422,
        'LIMITED_AREA_COVERAGE',
      );
    }

    const routes = input.withinBudgetOnly
      ? allRoutes.filter((route) => route.withinBudget)
      : allRoutes;
    const bestWithinBudget = allRoutes.find((route) => route.withinBudget) ?? null;

    return {
      routes,
      bestWithinBudget,
      meta: {
        fareLabel: 'approx.',
        travellers: input.travellers,
        budget: input.budget,
        currency: 'INR',
        ...(coverageNotice ? { coverageNotice } : {}),
      },
    };
  }

  async recalculateRoute(input: RecalculateRouteInput): Promise<RecalculateRouteResponse> {
    const { route, legIndex, newMode, budget, travellers } = input;
    if (legIndex < 0 || legIndex >= route.legs.length) {
      throw new AppError(`Invalid legIndex ${legIndex}`, 400, 'INVALID_LEG_INDEX');
    }

    const targetLeg = route.legs[legIndex];
    if (
      targetLeg.mode !== newMode &&
      targetLeg.switchableModes.length > 0 &&
      !targetLeg.switchableModes.includes(newMode)
    ) {
      throw new AppError(
        `Cannot switch leg ${legIndex} from ${targetLeg.mode} to ${newMode}`,
        400,
        'INVALID_MODE_SWITCH',
      );
    }

    const fareMap = await this.getFareMap();
    let recalculatedLeg: ILeg;
    if (newMode === 'cab' || newMode === 'walk') {
      recalculatedLeg = await tryProviderLeg(
        this.getRoutingProvider(),
        newMode,
        targetLeg.fromPlace,
        targetLeg.toPlace,
        fareMap,
      );
    } else {
      recalculatedLeg = makeEstimatedLeg(
        newMode,
        targetLeg.fromPlace,
        targetLeg.toPlace,
        targetLeg.distanceKm,
        fareMap,
      );
    }

    const updatedLegs = route.legs.map((leg, index) =>
      index === legIndex
        ? {
            ...recalculatedLeg,
            switchableModes: Array.from(
              new Set([leg.mode, ...leg.switchableModes].filter((mode) => mode !== newMode)),
            ),
          }
        : leg,
    );
    const scored = scoreAndAggregateRoute(updatedLegs, budget, DEFAULT_WEIGHTS);
    const preservedLabels = route.labels.filter((label) =>
      ['Recommended', 'Cheapest', 'Fastest', 'Fewest changes'].includes(label),
    );
    for (const label of preservedLabels) {
      if (!scored.labels.includes(label)) scored.labels.unshift(label);
    }

    return {
      route: scored,
      budgetWarning: budget !== undefined ? !scored.withinBudget : false,
      fareLabel: 'approx.',
      estimatedTotal: {
        perPersonMin: scored.totalFareMin,
        perPersonMax: scored.totalFareMax,
        min: scored.totalFareMin * travellers,
        max: scored.totalFareMax * travellers,
        currency: fareMap[newMode].currency,
        isApprox: true,
      },
    };
  }
}
