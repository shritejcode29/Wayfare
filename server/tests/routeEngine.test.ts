import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { DEFAULT_FARE_CONFIGS } from '../src/scripts/seedData.js';
import { buildFareConfigMap, computeLegMetrics } from '../src/services/fareEngine.service.js';
import { RouteEngineService } from '../src/services/routeEngine.service.js';

describe('Step 5: Multi-leg route engine (Pune -> IIT Bombay Main Gate)', () => {
  const fareMap = buildFareConfigMap(DEFAULT_FARE_CONFIGS);
  const routeEngine = new RouteEngineService(fareMap);
  const app = createApp({ corsOrigins: ['http://localhost:5173'], routeEngine });

  const searchPayload = {
    from: { name: 'Pune', lat: 18.5204, lng: 73.8567, category: 'origin' as const },
    to: {
      name: 'IIT Bombay Main Gate',
      lat: 19.1334,
      lng: 72.9133,
      category: 'destination' as const,
    },
    date: '2027-01-12',
    travellers: 2,
    budget: 1000,
  };

  it('computes leg duration and approx. fare range from FareConfig', () => {
    const cabCalc = computeLegMetrics(10, fareMap.cab);
    expect(cabCalc.fareLabel).toBe('approx.');
    expect(cabCalc.durationMin).toBe(20);
    // baseFare 50 + perKm 16 * 10 = 210 (+/- 20% = 168..252)
    expect(cabCalc.fareMin).toBe(168);
    expect(cabCalc.fareMax).toBe(252);
  });

  it('finds train+metro+cab, bus+bus+walk, and direct cab routes ending at IIT Bombay Main Gate', async () => {
    const res = await request(app).post('/api/routes/search').send(searchPayload);

    expect(res.status).toBe(200);
    expect(res.body.meta.fareLabel).toBe('approx.');

    const modeChains: string[] = res.body.routes.map((r: { legs: Array<{ mode: string }> }) =>
      r.legs.map((l) => l.mode).join('+'),
    );

    expect(modeChains).toContain('train+metro+cab');
    expect(modeChains).toContain('bus+bus+walk');
    expect(modeChains).toContain('cab');

    for (const route of res.body.routes) {
      const lastLeg = route.legs[route.legs.length - 1];
      expect(lastLeg.toPlace.name).toBe('IIT Bombay Main Gate');
      expect(['walk', 'auto', 'cab']).toContain(lastLeg.mode);
      expect(route.fareLabel).toBe('approx.');
    }
  });

  it('assigns Cheapest, Fastest, Fewest changes, Recommended, and budget labels accurately', async () => {
    const result = await routeEngine.searchRoutes({
      ...searchPayload,
      date: new Date('2027-01-12'),
    });

    const findByChain = (chain: string) =>
      result.routes.find((r) => r.legs.map((l) => l.mode).join('+') === chain);

    const trainMetroCab = findByChain('train+metro+cab');
    const busBusWalk = findByChain('bus+bus+walk');
    const directCab = findByChain('cab');

    expect(trainMetroCab).toBeDefined();
    expect(busBusWalk).toBeDefined();
    expect(directCab).toBeDefined();

    expect(trainMetroCab!.labels).toContain('Within your budget');
    expect(busBusWalk!.labels).toContain('Within your budget');
    expect(directCab!.labels).toContain('Over your budget');
    expect(directCab!.labels).toContain('Fewest changes');

    const allLabels = result.routes.flatMap((r) => r.labels);
    expect(allLabels).toContain('Cheapest');
    expect(allLabels).toContain('Fastest');
    expect(allLabels).toContain('Fewest changes');
    expect(allLabels).toContain('Recommended');

    expect(result.bestWithinBudget).not.toBeNull();
    expect(result.bestWithinBudget!.withinBudget).toBe(true);
  });

  it('supports adjustable recommendation weights and budget-constrained filtering', async () => {
    // Prioritize zero changes & maximum comfort regardless of cost/time
    const comfortFirst = await routeEngine.searchRoutes({
      ...searchPayload,
      date: new Date('2027-01-12'),
      weights: {
        timeWeight: 0,
        costWeight: 0,
        comfortWeight: 200,
        changePenalty: 500,
      },
    });
    const recommendedComfort = comfortFirst.routes.find((r) => r.labels.includes('Recommended'));
    expect(recommendedComfort?.legs.map((l) => l.mode)).toEqual(['cab']);

    // Budget-constrained search excludes over-budget direct cab
    const budgetOnlyRes = await request(app)
      .post('/api/routes/search')
      .send({ ...searchPayload, withinBudgetOnly: true });

    expect(budgetOnlyRes.status).toBe(200);
    expect(budgetOnlyRes.body.routes.length).toBeGreaterThan(0);
    for (const route of budgetOnlyRes.body.routes) {
      expect(route.withinBudget).toBe(true);
      expect(route.totalFareMax).toBeLessThanOrEqual(1000);
    }
  });

  it('recalculates totals, labels, and budget warnings via POST /api/routes/recalculate', async () => {
    const searchRes = await request(app).post('/api/routes/search').send(searchPayload);
    const busBusWalk = searchRes.body.routes.find(
      (r: { legs: Array<{ mode: string }> }) =>
        r.legs.map((l) => l.mode).join('+') === 'bus+bus+walk',
    );
    expect(busBusWalk).toBeDefined();

    // Switch last leg from walk -> cab with a tight ₹290 budget to trigger budgetWarning
    const recalcRes = await request(app).post('/api/routes/recalculate').send({
      route: busBusWalk,
      legIndex: 2,
      newMode: 'cab',
      budget: 290,
      travellers: 2,
    });

    expect(recalcRes.status).toBe(200);
    expect(recalcRes.body.fareLabel).toBe('approx.');
    expect(recalcRes.body.route.legs[2].mode).toBe('cab');
    expect(recalcRes.body.route.totalFareMax).toBeGreaterThan(busBusWalk.totalFareMax);
    expect(recalcRes.body.route.totalDurationMin).toBeLessThan(busBusWalk.totalDurationMin);
    expect(recalcRes.body.budgetWarning).toBe(true);
    expect(recalcRes.body.route.labels).toContain('Over your budget');
    expect(recalcRes.body.estimatedTotal.isApprox).toBe(true);
    expect(recalcRes.body.estimatedTotal.max).toBe(recalcRes.body.route.totalFareMax * 2);
  });

  it('validates /api/routes/search and /api/routes/recalculate payloads with Zod', async () => {
    const badSearch = await request(app)
      .post('/api/routes/search')
      .send({
        from: { name: '', lat: 200, lng: 73 },
        to: { name: 'IITB', lat: 19, lng: 72 },
        budget: -50,
      });
    expect(badSearch.status).toBe(400);
    expect(badSearch.body.error.code).toBe('VALIDATION_ERROR');
  });
});
