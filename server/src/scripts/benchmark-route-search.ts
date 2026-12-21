import { DEFAULT_FARE_CONFIGS } from './seedData.js';
import { buildFareConfigMap } from '../services/fareEngine.service.js';
import { RouteEngineService } from '../services/routeEngine.service.js';

const engine = new RouteEngineService(buildFareConfigMap(DEFAULT_FARE_CONFIGS));
const input = {
  from: { name: 'Pune', lat: 18.5204, lng: 73.8567, category: 'origin' as const },
  to: {
    name: 'IIT Bombay Main Gate',
    lat: 19.1334,
    lng: 72.9133,
    category: 'destination' as const,
  },
  date: new Date('2027-01-12T00:00:00.000Z'),
  departureTime: '08:00',
  travellers: 2,
  budget: 1000,
  withinBudgetOnly: false,
};
const iterations = 200;
const warmupIterations = 20;

async function run(): Promise<void> {
  for (let index = 0; index < warmupIterations; index++) {
    await engine.searchRoutes(input);
  }

  const durations: number[] = [];
  for (let index = 0; index < iterations; index++) {
    const startedAt = performance.now();
    await engine.searchRoutes(input);
    durations.push(performance.now() - startedAt);
  }
  durations.sort((left, right) => left - right);

  const percentile = (value: number) =>
    Number(durations[Math.ceil(value * durations.length) - 1]?.toFixed(2) ?? 0);

  console.log(
    JSON.stringify(
      {
        benchmark: 'in-process deterministic route engine',
        iterations,
        warmupIterations,
        p50Ms: percentile(0.5),
        p95Ms: percentile(0.95),
      },
      null,
      2,
    ),
  );
}

void run();
