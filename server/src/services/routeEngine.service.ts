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
import {
  computeLegMetrics,
  type FareConfigMap,
  loadActiveFareConfigs,
} from './fareEngine.service.js';
import {
  CORRIDOR_EDGES,
  estimateRoutedKm,
  haversineKm,
  HUB_NODES,
  LAST_MILE_MODES,
} from './hubGraph.service.js';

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
  };
}

export interface RecalculateRouteResponse {
  route: ScoredRoute;
  budgetWarning: boolean;
  fareLabel: 'approx.';
  estimatedTotal: IEstimatedTotal;
}

interface GraphEdge {
  fromId: string;
  toId: string;
  fromPlace: IPlace;
  toPlace: IPlace;
  mode: TransportMode;
  distanceKm: number;
  durationMin: number;
  fareMin: number;
  fareMax: number;
  comfortScore: number;
  switchableModes: TransportMode[];
}

const DEFAULT_WEIGHTS: RouteWeights = {
  timeWeight: 0.4,
  costWeight: 0.15,
  comfortWeight: 25,
  changePenalty: 20,
};

const ORIGIN_DIRECT_THRESHOLD_KM = 4;
const ORIGIN_HUB_RADIUS_KM = 25;
const DEST_HUB_RADIUS_KM = 12;
const MAX_WALK_KM = 4.5;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function buildSwitchableModes(
  mode: TransportMode,
  distanceKm: number,
  preferred?: TransportMode[],
): TransportMode[] {
  const candidates: TransportMode[] =
    preferred && preferred.length > 0
      ? [...preferred]
      : distanceKm <= MAX_WALK_KM
        ? ['walk', 'auto', 'cab', 'bus']
        : distanceKm <= 25
          ? ['metro', 'bus', 'auto', 'cab']
          : ['train', 'bus', 'cab', 'self-drive'];

  return Array.from(new Set(candidates.filter((m) => m !== mode)));
}

function makeEdge(
  fromId: string,
  toId: string,
  fromPlace: IPlace,
  toPlace: IPlace,
  mode: TransportMode,
  distanceKm: number,
  fareMap: FareConfigMap,
  preferredSwitchable?: TransportMode[],
): GraphEdge {
  const config = fareMap[mode];
  const metrics = computeLegMetrics(distanceKm, config);

  return {
    fromId,
    toId,
    fromPlace,
    toPlace,
    mode,
    distanceKm: round1(distanceKm),
    durationMin: metrics.durationMin,
    fareMin: metrics.fareMin,
    fareMax: metrics.fareMax,
    comfortScore: metrics.comfortScore,
    switchableModes: buildSwitchableModes(mode, distanceKm, preferredSwitchable),
  };
}

function buildAdjacencyGraph(
  origin: IPlace,
  destination: IPlace,
  fareMap: FareConfigMap,
): Map<string, GraphEdge[]> {
  const adj = new Map<string, GraphEdge[]>();
  const addEdge = (edge: GraphEdge) => {
    const list = adj.get(edge.fromId) ?? [];
    list.push(edge);
    adj.set(edge.fromId, list);
  };

  const hubMap = new Map(HUB_NODES.map((h) => [h.id, h]));

  // Connect origin to nearby entry hubs (skip micro access leg when hub is right in the city)
  const originHubIds = new Set<string>();
  for (const hub of HUB_NODES) {
    const straightKm = haversineKm(origin, hub);
    if (straightKm > ORIGIN_HUB_RADIUS_KM) continue;
    originHubIds.add(hub.id);

    if (straightKm > ORIGIN_DIRECT_THRESHOLD_KM) {
      const routedKm = estimateRoutedKm(origin, hub);
      const accessModes: TransportMode[] =
        routedKm <= MAX_WALK_KM ? ['walk', 'auto', 'cab'] : ['auto', 'cab', 'bus'];
      for (const mode of accessModes) {
        addEdge(makeEdge('origin', hub.id, origin, hub.place, mode, routedKm, fareMap));
      }
    }
  }

  // Connect corridor edges between hubs (and directly from origin for nearby entry hubs)
  for (const corridor of CORRIDOR_EDGES) {
    const fromHub = hubMap.get(corridor.fromId);
    const toHub = hubMap.get(corridor.toId);
    if (!fromHub || !toHub) continue;

    addEdge(
      makeEdge(
        corridor.fromId,
        corridor.toId,
        fromHub.place,
        toHub.place,
        corridor.mode,
        corridor.distanceKm,
        fareMap,
        corridor.switchableModes,
      ),
    );

    if (
      originHubIds.has(corridor.fromId) &&
      haversineKm(origin, fromHub) <= ORIGIN_DIRECT_THRESHOLD_KM
    ) {
      addEdge(
        makeEdge(
          'origin',
          corridor.toId,
          origin,
          toHub.place,
          corridor.mode,
          corridor.distanceKm,
          fareMap,
          corridor.switchableModes,
        ),
      );
    }
  }

  // Connect nearby destination hubs to pinned destination via last-mile modes (walk, auto, cab)
  let hasLastMileHub = false;
  for (const hub of HUB_NODES) {
    const straightKm = haversineKm(hub, destination);
    if (straightKm > DEST_HUB_RADIUS_KM) continue;
    hasLastMileHub = true;

    const routedKm = estimateRoutedKm(hub, destination);
    for (const mode of LAST_MILE_MODES) {
      if (mode === 'walk' && routedKm > MAX_WALK_KM) continue;
      addEdge(
        makeEdge(hub.id, 'destination', hub.place, destination, mode, routedKm, fareMap, [
          'walk',
          'auto',
          'cab',
          'bus',
        ]),
      );
    }
  }

  // Direct door-to-door cab / self-drive edge from origin to pinned destination
  const directKm = estimateRoutedKm(origin, destination);
  addEdge(
    makeEdge('origin', 'destination', origin, destination, 'cab', directKm, fareMap, [
      'self-drive',
      'bus',
    ]),
  );

  // Generic multi-leg fallback for coordinates outside the seeded Pune-Mumbai corridor
  const hasCorridorPath = hasLastMileHub && originHubIds.size > 0;
  if (!hasCorridorPath && directKm > 10) {
    const midPlace: IPlace = {
      name: `${destination.name} Transit Hub`,
      lat: destination.lat + (origin.lat - destination.lat) * 0.08,
      lng: destination.lng + (origin.lng - destination.lng) * 0.08,
      category: 'transit',
    };
    const trunkKm = Math.max(1, directKm - 2.5);
    const lastMileKm = Math.min(2.5, directKm);

    for (const trunkMode of ['train', 'bus'] as const) {
      addEdge(makeEdge('origin', 'synthetic-hub', origin, midPlace, trunkMode, trunkKm, fareMap));
    }
    for (const lastMode of LAST_MILE_MODES) {
      if (lastMode === 'walk' && lastMileKm > MAX_WALK_KM) continue;
      addEdge(
        makeEdge(
          'synthetic-hub',
          'destination',
          midPlace,
          destination,
          lastMode,
          lastMileKm,
          fareMap,
        ),
      );
    }
  }

  return adj;
}

function computeEdgeCost(
  edge: GraphEdge,
  prevMode: TransportMode | null,
  weights: RouteWeights,
): number {
  const midFare = (edge.fareMin + edge.fareMax) / 2;
  const transferPenalty = prevMode !== null && prevMode !== edge.mode ? weights.changePenalty : 0;
  const comfortPenalty = (5 - edge.comfortScore) * weights.comfortWeight;

  return (
    edge.durationMin * weights.timeWeight +
    midFare * weights.costWeight +
    comfortPenalty +
    transferPenalty
  );
}

interface DijkstraState {
  nodeId: string;
  lastMode: TransportMode | null;
  cost: number;
  fareMaxAcc: number;
  edges: GraphEdge[];
}

/** Runs Dijkstra on the hub graph with optional budget constraint and change penalties. */
function runDijkstra(
  adj: Map<string, GraphEdge[]>,
  weights: RouteWeights,
  maxBudget?: number,
): GraphEdge[] | null {
  const queue: DijkstraState[] = [
    { nodeId: 'origin', lastMode: null, cost: 0, fareMaxAcc: 0, edges: [] },
  ];
  const bestCostByState = new Map<string, number>();

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift()!;

    if (current.nodeId === 'destination' && current.edges.length > 0) {
      return current.edges;
    }

    const stateKey =
      maxBudget !== undefined
        ? `${current.nodeId}:${current.lastMode ?? 'none'}:${Math.round(current.fareMaxAcc / 50)}`
        : `${current.nodeId}:${current.lastMode ?? 'none'}`;

    const seenCost = bestCostByState.get(stateKey);
    if (seenCost !== undefined && seenCost <= current.cost) {
      continue;
    }
    bestCostByState.set(stateKey, current.cost);

    const neighbors = adj.get(current.nodeId) ?? [];
    for (const edge of neighbors) {
      if (current.edges.some((visited) => visited.fromId === edge.toId)) {
        continue;
      }

      const nextFareMax = current.fareMaxAcc + edge.fareMax;
      if (maxBudget !== undefined && nextFareMax > maxBudget) {
        continue;
      }

      const nextCost = current.cost + computeEdgeCost(edge, current.lastMode, weights);
      queue.push({
        nodeId: edge.toId,
        lastMode: edge.mode,
        cost: nextCost,
        fareMaxAcc: nextFareMax,
        edges: [...current.edges, edge],
      });
    }
  }

  return null;
}

/** Enumerates bounded simple paths so diverse candidate chains are also surfaced alongside Dijkstra winners. */
function enumerateCandidatePaths(
  adj: Map<string, GraphEdge[]>,
  maxHops = 4,
  limit = 60,
): GraphEdge[][] {
  const results: GraphEdge[][] = [];

  const dfs = (nodeId: string, visited: Set<string>, path: GraphEdge[]) => {
    if (results.length >= limit) return;
    if (nodeId === 'destination' && path.length > 0) {
      results.push([...path]);
      return;
    }
    if (path.length >= maxHops) return;

    const neighbors = adj.get(nodeId) ?? [];
    for (const edge of neighbors) {
      if (visited.has(edge.toId)) continue;
      visited.add(edge.toId);
      path.push(edge);
      dfs(edge.toId, visited, path);
      path.pop();
      visited.delete(edge.toId);
    }
  };

  dfs('origin', new Set(['origin']), []);
  return results;
}

function toLeg(edge: GraphEdge): ILeg {
  return {
    mode: edge.mode,
    fromPlace: edge.fromPlace,
    toPlace: edge.toPlace,
    distanceKm: edge.distanceKm,
    durationMin: edge.durationMin,
    fareMin: edge.fareMin,
    fareMax: edge.fareMax,
    comfortScore: edge.comfortScore,
    switchableModes: edge.switchableModes,
  };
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
  let prevMode: TransportMode | null = null;
  for (const leg of legs) {
    const midFare = (leg.fareMin + leg.fareMax) / 2;
    const transferPenalty = prevMode !== null && prevMode !== leg.mode ? weights.changePenalty : 0;
    const comfortPenalty = (5 - leg.comfortScore) * weights.comfortWeight;
    penaltySum +=
      leg.durationMin * weights.timeWeight +
      midFare * weights.costWeight +
      comfortPenalty +
      transferPenalty;
    prevMode = leg.mode;
  }

  // Higher recommendationScore is better (invert penalty with positive baseline)
  const recommendationScore = Math.round((10000 - penaltySum) * 100) / 100;
  const withinBudget = budget === undefined ? true : totalFareMax <= budget;

  const labels: RouteLabel[] = [];
  if (budget !== undefined) {
    if (withinBudget) {
      labels.push('Within your budget', 'Within my budget');
    } else {
      labels.push('Over your budget');
    }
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
    recommendationScore,
  };
}

function routeSignature(legs: ILeg[]): string {
  return legs.map((l) => `${l.mode}:${l.fromPlace.name}->${l.toPlace.name}`).join('|');
}

function assignComparisonLabels(routes: ScoredRoute[]): void {
  if (routes.length === 0) return;

  const pickBest = (comparator: (a: ScoredRoute, b: ScoredRoute) => number): ScoredRoute =>
    [...routes].sort(comparator)[0];

  const cheapest = pickBest(
    (a, b) => a.totalFareMin - b.totalFareMin || a.totalDurationMin - b.totalDurationMin,
  );
  const fastest = pickBest(
    (a, b) => a.totalDurationMin - b.totalDurationMin || a.totalFareMin - b.totalFareMin,
  );
  const fewestChanges = pickBest(
    (a, b) => a.changes - b.changes || a.totalDurationMin - b.totalDurationMin,
  );
  const recommended = pickBest((a, b) => b.recommendationScore - a.recommendationScore);

  const addLabel = (route: ScoredRoute, label: RouteLabel) => {
    if (!route.labels.includes(label)) {
      route.labels.unshift(label);
    }
  };

  addLabel(fewestChanges, 'Fewest changes');
  addLabel(fastest, 'Fastest');
  addLabel(cheapest, 'Cheapest');
  addLabel(recommended, 'Recommended');
}

/** Multi-leg route planning and per-leg mode recalculation service. */
export class RouteEngineService {
  constructor(private readonly fareConfigOverride?: FareConfigMap) {}

  private async getFareMap(): Promise<FareConfigMap> {
    return this.fareConfigOverride ?? (await loadActiveFareConfigs());
  }

  async searchRoutes(input: RouteSearchInput): Promise<RouteSearchResponse> {
    const fareMap = await this.getFareMap();
    const weights: RouteWeights = { ...DEFAULT_WEIGHTS, ...input.weights };
    const adj = buildAdjacencyGraph(input.from, input.to, fareMap);

    const dijkstraProfiles: Array<{ weights: RouteWeights; maxBudget?: number }> = [
      { weights },
      { weights: { timeWeight: 0.05, costWeight: 1.0, comfortWeight: 0, changePenalty: 5 } },
      { weights: { timeWeight: 1.0, costWeight: 0.01, comfortWeight: 0, changePenalty: 5 } },
      { weights: { timeWeight: 0.1, costWeight: 0.05, comfortWeight: 0, changePenalty: 500 } },
      { weights, maxBudget: input.budget },
    ];

    const candidateMap = new Map<string, ScoredRoute>();

    const registerEdges = (edges: GraphEdge[] | null) => {
      if (!edges || edges.length === 0) return;
      const legs = edges.map(toLeg);
      const sig = routeSignature(legs);
      if (!candidateMap.has(sig)) {
        candidateMap.set(sig, scoreAndAggregateRoute(legs, input.budget, weights));
      }
    };

    for (const profile of dijkstraProfiles) {
      registerEdges(runDijkstra(adj, profile.weights, profile.maxBudget));
    }

    for (const pathEdges of enumerateCandidatePaths(adj)) {
      registerEdges(pathEdges);
    }

    const allRoutes = Array.from(candidateMap.values());
    assignComparisonLabels(allRoutes);

    allRoutes.sort((a, b) => {
      const aRec = a.labels.includes('Recommended') ? 1 : 0;
      const bRec = b.labels.includes('Recommended') ? 1 : 0;
      if (aRec !== bRec) return bRec - aRec;
      return b.recommendationScore - a.recommendationScore;
    });

    const budgetConstrainedEdges = runDijkstra(adj, weights, input.budget);
    let bestWithinBudget: ScoredRoute | null = null;
    if (budgetConstrainedEdges) {
      const sig = routeSignature(budgetConstrainedEdges.map(toLeg));
      bestWithinBudget =
        allRoutes.find((r) => routeSignature(r.legs) === sig) ??
        scoreAndAggregateRoute(budgetConstrainedEdges.map(toLeg), input.budget, weights);
    } else {
      bestWithinBudget = allRoutes.find((r) => r.withinBudget) ?? null;
    }

    const routes = input.withinBudgetOnly
      ? allRoutes.filter((route) => route.withinBudget)
      : allRoutes;

    return {
      routes,
      bestWithinBudget,
      meta: {
        fareLabel: 'approx.',
        travellers: input.travellers,
        budget: input.budget,
        currency: 'INR',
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
    const config = fareMap[newMode];
    const recalculated = computeLegMetrics(targetLeg.distanceKm, config);

    const updatedLegs: ILeg[] = route.legs.map((leg, idx) => {
      if (idx !== legIndex) return leg;
      const availablePool = Array.from(new Set([leg.mode, ...leg.switchableModes]));
      return {
        ...leg,
        mode: newMode,
        durationMin: recalculated.durationMin,
        fareMin: recalculated.fareMin,
        fareMax: recalculated.fareMax,
        comfortScore: recalculated.comfortScore,
        switchableModes: availablePool.filter((m) => m !== newMode),
      };
    });

    const scored = scoreAndAggregateRoute(updatedLegs, budget, DEFAULT_WEIGHTS);
    const preservedMetaLabels = route.labels.filter(
      (label) =>
        label === 'Recommended' ||
        label === 'Cheapest' ||
        label === 'Fastest' ||
        label === 'Fewest changes',
    );
    for (const label of preservedMetaLabels) {
      if (!scored.labels.includes(label)) {
        scored.labels.unshift(label);
      }
    }

    const budgetWarning = budget !== undefined ? !scored.withinBudget : false;

    return {
      route: scored,
      budgetWarning,
      fareLabel: 'approx.',
      estimatedTotal: {
        perPersonMin: scored.totalFareMin,
        perPersonMax: scored.totalFareMax,
        min: scored.totalFareMin * travellers,
        max: scored.totalFareMax * travellers,
        currency: config.currency,
        isApprox: true,
      },
    };
  }
}
