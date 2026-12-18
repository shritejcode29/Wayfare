import { FareConfigModel } from '../models/FareConfig.model.js';
import { DEFAULT_FARE_CONFIGS } from '../scripts/seedData.js';
import type { IFareConfig, TransportMode } from '../types/domain.js';

export type FareConfigMap = Record<TransportMode, IFareConfig>;

export interface FareCalculation {
  durationMin: number;
  fareMin: number;
  fareMax: number;
  comfortScore: number;
  fareLabel: 'approx.';
}

/** Builds a FareConfig lookup map from a list, falling back to DEFAULT_FARE_CONFIGS. */
export function buildFareConfigMap(configs: IFareConfig[] = DEFAULT_FARE_CONFIGS): FareConfigMap {
  const map = {} as FareConfigMap;
  for (const fallback of DEFAULT_FARE_CONFIGS) {
    map[fallback.mode] = { ...fallback };
  }
  for (const item of configs) {
    map[item.mode] = { ...item };
  }
  return map;
}

/** Loads active FareConfig entries from MongoDB when connected, or uses defaults. */
export async function loadActiveFareConfigs(): Promise<FareConfigMap> {
  try {
    const docs = await FareConfigModel.find({ isActive: true }).lean<IFareConfig[]>();
    if (docs.length > 0) {
      return buildFareConfigMap(docs);
    }
  } catch {
    // Fall back to default fare configs when DB is unavailable (e.g., offline/test runs).
  }
  return buildFareConfigMap(DEFAULT_FARE_CONFIGS);
}

/** Computes leg duration and approx. fare range from FareConfig (baseFare + perKmRate * distance). */
export function computeLegMetrics(distanceKm: number, config: IFareConfig): FareCalculation {
  const safeDistance = Math.max(0, distanceKm);
  const durationMin = Math.max(1, Math.round((safeDistance / config.speedKmh) * 60));
  const rawFare = config.baseFare + config.perKmRate * safeDistance;
  const variance = config.varianceFactor ?? 0.15;

  const fareMin = Math.max(0, Math.round(rawFare * (1 - variance)));
  const fareMax = Math.max(fareMin, Math.round(rawFare * (1 + variance)));

  return {
    durationMin,
    fareMin,
    fareMax,
    comfortScore: config.comfortScore,
    fareLabel: 'approx.',
  };
}
