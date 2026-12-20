import request from 'supertest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import {
  aiPlanRequestSchema,
  explainRouteRequestSchema,
  planToolInputSchema,
} from '../src/schemas/ai.schema.js';
import { AnthropicAiService, type AiService } from '../src/services/ai.service.js';
import { RouteEngineService } from '../src/services/routeEngine.service.js';
import type { RouteSearchResponse } from '../src/services/routeEngine.service.js';

const routeResults: RouteSearchResponse = {
  routes: [],
  bestWithinBudget: null,
  meta: { fareLabel: 'approx.', travellers: 2, budget: 1000, currency: 'INR' },
};

function createMockAiService(): AiService {
  return {
    plan: jest.fn(async (_prompt, callbacks) => {
      callbacks.onSearchParams({
        from: { name: 'Pune', lat: 18.52, lng: 73.85 },
        to: { name: 'IIT Bombay', lat: 19.13, lng: 72.91 },
        date: '2026-12-20',
        travellers: 2,
        budget: 1000,
        motionSickness: true,
      });
      callbacks.onRoutes(routeResults);
      callbacks.onText('Prioritizing comfort.');
    }),
    explain: jest.fn(async (_input, _signal, onText) => {
      onText('The engine selected this route as Recommended.');
    }),
  };
}

describe('Step 9: AI request validation and streaming endpoints', () => {
  it('validates natural-language requests and the tool-generated search fields', () => {
    expect(aiPlanRequestSchema.safeParse({ prompt: 'Pune to Mumbai' }).success).toBe(true);
    expect(aiPlanRequestSchema.safeParse({ prompt: 'x' }).success).toBe(false);

    expect(
      planToolInputSchema.safeParse({
        from: { name: 'Pune', lat: 18.52, lng: 73.85 },
        to: { name: 'IIT Bombay', lat: 19.13, lng: 72.91 },
        date: '2026-12-20',
        travellers: 2,
        budget: 1000,
        motionSickness: true,
      }).success,
    ).toBe(true);
    expect(
      planToolInputSchema.safeParse({
        from: { name: 'Pune', lat: 180, lng: 73 },
        to: { name: 'Mumbai', lat: 19, lng: 72 },
        date: 'not-a-date',
        travellers: 0,
        budget: -10,
        motionSickness: 'yes',
      }).success,
    ).toBe(false);
  });

  it('streams parsed search params, route engine results and generated text; validates explanations', async () => {
    const aiService = createMockAiService();
    const app = createApp({ corsOrigins: [], aiService });

    const plan = await request(app).post('/api/ai/plan').send({ prompt: 'Pune to IIT Bombay' });
    expect(plan.status).toBe(200);
    expect(plan.headers['content-type']).toContain('text/event-stream');
    expect(plan.text).toContain('event: searchParams');
    expect(plan.text).toContain('event: routes');
    expect(plan.text).toContain('event: text');
    expect(plan.text).toContain('event: done');
    expect(aiService.plan).toHaveBeenCalledTimes(1);

    const invalidExplanation = await request(app).post('/api/ai/explain').send({ route: {} });
    expect(invalidExplanation.status).toBe(400);
    expect(invalidExplanation.body.error.code).toBe('VALIDATION_ERROR');
    expect(aiService.explain).not.toHaveBeenCalled();

    const validRoute = {
      legs: [
        {
          mode: 'train',
          fromPlace: { name: 'Pune', lat: 18.52, lng: 73.85, category: 'origin' },
          toPlace: { name: 'Mumbai', lat: 19.13, lng: 72.91, category: 'destination' },
          distanceKm: 150,
          durationMin: 180,
          fareMin: 200,
          fareMax: 400,
          comfortScore: 4,
          switchableModes: ['bus'],
        },
      ],
      totalDurationMin: 180,
      totalFareMin: 200,
      totalFareMax: 400,
      changes: 0,
      labels: ['Recommended'],
      comfortScoreAvg: 4,
      fareLabel: 'approx.',
      withinBudget: true,
      recommendationScore: 9000,
    };
    expect(explainRouteRequestSchema.safeParse({ route: validRoute }).success).toBe(true);
    expect(
      explainRouteRequestSchema.safeParse({
        route: { ...validRoute, labels: ['Cheapest'] },
      }).success,
    ).toBe(false);
    const explanation = await request(app).post('/api/ai/explain').send({ route: validRoute });
    expect(explanation.status).toBe(200);
    expect(explanation.text).toContain('event: text');
    expect(aiService.explain).toHaveBeenCalledTimes(1);
  });

  it('rate limits both AI endpoints and reports provider configuration through SSE', async () => {
    const app = createApp({
      corsOrigins: [],
      aiService: createMockAiService(),
      aiRateLimit: { windowMs: 60_000, max: 1 },
    });
    const first = await request(app).post('/api/ai/plan').send({ prompt: 'Pune to Mumbai' });
    expect(first.status).toBe(200);
    const limited = await request(app).post('/api/ai/explain').send({ route: {} });
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('AI_RATE_LIMITED');
  });

  it('parses AI configuration and keeps the key optional for local development', () => {
    const env = parseEnv({
      JWT_ACCESS_SECRET: 'test-access-secret-123456',
      JWT_REFRESH_SECRET: 'test-refresh-secret-123456',
      ANTHROPIC_API_KEY: 'server-only-key',
      AI_RATE_LIMIT_MAX: '4',
    });
    expect(env.ANTHROPIC_API_KEY).toBe('server-only-key');
    expect(env.AI_RATE_LIMIT_MAX).toBe(4);
    expect(env.ANTHROPIC_TIMEOUT_MS).toBe(30000);

    const withoutKey = parseEnv({
      JWT_ACCESS_SECRET: 'test-access-secret-123456',
      JWT_REFRESH_SECRET: 'test-refresh-secret-123456',
      ANTHROPIC_API_KEY: '',
    });
    expect(withoutKey.ANTHROPIC_API_KEY).toBeUndefined();
  });

  it('returns an explicit streamed configuration error when the server key is missing', async () => {
    const app = createApp({
      corsOrigins: [],
      aiService: new AnthropicAiService(
        {
          model: 'claude-sonnet-4-5',
          timeoutMs: 1000,
          inputCostPerMillionUsd: 3,
          outputCostPerMillionUsd: 15,
        },
        new RouteEngineService(),
      ),
    });

    const response = await request(app)
      .post('/api/ai/plan')
      .send({ prompt: 'Pune to IIT Bombay under 1000 rupees' });
    expect(response.status).toBe(200);
    expect(response.text).toContain('event: error');
    expect(response.text).toContain('Anthropic API key is not configured');
  });
});
