import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { AppError, errorHandler } from '../src/middleware/errorHandler.js';
import express from 'express';

describe('Server foundation', () => {
  const app = createApp({ corsOrigins: ['http://localhost:5173'] });

  it('GET /health returns 200 with service and database status', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('wayfare-server');
    expect(typeof res.body.database).toBe('string');
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('returns 404 JSON via the global error handler for unknown routes', async () => {
    const res = await request(app).get('/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found: GET /does-not-exist',
      },
    });
  });

  it('allows configured CORS origin and blocks disallowed origins', async () => {
    const allowed = await request(app).get('/health').set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    const blocked = await request(app).get('/health').set('Origin', 'https://evil.example.com');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('CORS_FORBIDDEN');
  });

  it('formats ZodError and AppError consistently in errorHandler', async () => {
    const testApp = express();
    testApp.get('/zod', (_req, _res, next) => {
      const schema = z.object({ travellers: z.number().min(1) });
      const parsed = schema.safeParse({ travellers: 0 });
      if (!parsed.success) next(parsed.error);
    });
    testApp.get('/app-error', () => {
      throw new AppError('Budget too low', 422, 'INVALID_BUDGET');
    });
    testApp.use(errorHandler);

    const zodRes = await request(testApp).get('/zod');
    expect(zodRes.status).toBe(400);
    expect(zodRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(zodRes.body.error.details[0].path).toBe('travellers');

    const appRes = await request(testApp).get('/app-error');
    expect(appRes.status).toBe(422);
    expect(appRes.body).toEqual({
      error: {
        code: 'INVALID_BUDGET',
        message: 'Budget too low',
      },
    });
  });

  it('parseEnv parses defaults and comma-separated CORS origins', () => {
    const parsed = parseEnv({
      PORT: '5050',
      CORS_ORIGIN: 'http://localhost:5173, https://wayfare.example.com ',
      JWT_ACCESS_SECRET: 'test-access-secret-123456',
      JWT_REFRESH_SECRET: 'test-refresh-secret-123456',
    });

    expect(parsed.PORT).toBe(5050);
    expect(parsed.NODE_ENV).toBe('development');
    expect(parsed.CORS_ORIGIN).toEqual(['http://localhost:5173', 'https://wayfare.example.com']);
  });
});
