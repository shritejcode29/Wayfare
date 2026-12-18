import { Types } from 'mongoose';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { AuthService, type StoredUser, type UserStore } from '../src/services/auth.service.js';

class InMemoryUserStore implements UserStore {
  private users = new Map<string, StoredUser>();

  async findByEmail(email: string): Promise<StoredUser | null> {
    const normalized = email.toLowerCase();
    for (const user of this.users.values()) {
      if (user.email === normalized) {
        return { ...user };
      }
    }
    return null;
  }

  async findById(id: string): Promise<StoredUser | null> {
    const user = this.users.get(id);
    return user ? { ...user } : null;
  }

  async create(input: { name: string; email: string; passwordHash: string }): Promise<StoredUser> {
    const id = new Types.ObjectId().toString();
    const user: StoredUser = {
      id,
      name: input.name,
      email: input.email.toLowerCase(),
      passwordHash: input.passwordHash,
      savedPlaces: [],
    };
    this.users.set(id, user);
    return { ...user };
  }

  async setRefreshTokenHash(userId: string, refreshTokenHash: string | null): Promise<void> {
    const existing = this.users.get(userId);
    if (!existing) return;
    if (refreshTokenHash === null) {
      delete existing.refreshTokenHash;
    } else {
      existing.refreshTokenHash = refreshTokenHash;
    }
  }
}

function buildTestApp(maxRequests = 100) {
  const userStore = new InMemoryUserStore();
  const authService = new AuthService(
    {
      accessSecret: 'test-access-secret-value-at-least-32-chars',
      refreshSecret: 'test-refresh-secret-value-at-least-32-chars',
      accessExpiresIn: '15m',
      refreshExpiresIn: '7d',
    },
    userStore,
  );
  const app = createApp({
    corsOrigins: ['http://localhost:5173'],
    authService,
    authRateLimit: { windowMs: 60_000, max: maxRequests },
  });
  return { app, userStore };
}

describe('Step 3: Auth endpoints', () => {
  it('registers a user with bcrypt password hash, httpOnly cookies, and rejects duplicate email', async () => {
    const { app, userStore } = buildTestApp();

    const res = await request(app).post('/api/auth/register').send({
      name: 'Aarav',
      email: 'Aarav@Wayfare.app',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      name: 'Aarav',
      email: 'aarav@wayfare.app',
      savedPlaces: [],
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');

    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(
      cookies.some((c) => c.startsWith('wayfare_access_token=') && c.includes('HttpOnly')),
    ).toBe(true);
    expect(
      cookies.some((c) => c.startsWith('wayfare_refresh_token=') && c.includes('HttpOnly')),
    ).toBe(true);

    const stored = await userStore.findByEmail('aarav@wayfare.app');
    expect(stored).not.toBeNull();
    expect(stored!.passwordHash).not.toBe('Password123!');
    expect(stored!.passwordHash.startsWith('$2')).toBe(true);

    const duplicate = await request(app).post('/api/auth/register').send({
      name: 'Aarav Duplicate',
      email: 'aarav@wayfare.app',
      password: 'Password123!',
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('validates register and login bodies with Zod', async () => {
    const { app } = buildTestApp();

    const badRegister = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: 'short',
    });
    expect(badRegister.status).toBe(400);
    expect(badRegister.body.error.code).toBe('VALIDATION_ERROR');

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'not-an-email',
      password: '',
    });
    expect(badLogin.status).toBe(400);
    expect(badLogin.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs in, accesses /me, refreshes cookies, and revokes session on logout', async () => {
    const { app } = buildTestApp();
    const agent = request.agent(app);

    await agent.post('/api/auth/register').send({
      name: 'Meera',
      email: 'meera@wayfare.app',
      password: 'StrongPassword123',
    });

    const unauthMe = await request(app).get('/api/auth/me');
    expect(unauthMe.status).toBe(401);

    const wrongLogin = await request(app).post('/api/auth/login').send({
      email: 'meera@wayfare.app',
      password: 'WrongPassword',
    });
    expect(wrongLogin.status).toBe(401);
    expect(wrongLogin.body.error.code).toBe('INVALID_CREDENTIALS');

    const loginRes = await agent.post('/api/auth/login').send({
      email: 'meera@wayfare.app',
      password: 'StrongPassword123',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe('meera@wayfare.app');

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user).toMatchObject({
      name: 'Meera',
      email: 'meera@wayfare.app',
    });

    const refreshRes = await agent.post('/api/auth/refresh');
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.user.email).toBe('meera@wayfare.app');

    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogoutMe = await agent.get('/api/auth/me');
    expect(afterLogoutMe.status).toBe(401);

    const afterLogoutRefresh = await agent.post('/api/auth/refresh');
    expect(afterLogoutRefresh.status).toBe(401);
  });

  it('enforces rate limiting on /api/auth routes', async () => {
    const { app } = buildTestApp(2);

    const r1 = await request(app).get('/api/auth/me');
    const r2 = await request(app).get('/api/auth/me');
    const r3 = await request(app).get('/api/auth/me');

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('RATE_LIMITED');
  });
});
