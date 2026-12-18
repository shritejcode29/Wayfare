import { Redis } from 'ioredis';

export interface CacheService {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  disconnect(): Promise<void>;
}

/** Simple in-memory cache implementation for tests or local fallback. */
export class InMemoryCacheService implements CacheService {
  private readonly store = new Map<string, { value: string; expiresAt: number }>();

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return JSON.parse(entry.value) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    this.store.set(key, {
      value: JSON.stringify(value),
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async disconnect(): Promise<void> {
    this.store.clear();
  }
}

/** Redis-backed CacheService that degrades gracefully when Redis is unavailable. */
export class RedisCacheService implements CacheService {
  private readonly client: Redis;
  private loggedWarning = false;

  constructor(redisUrl: string) {
    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });

    this.client.on('error', (err) => {
      if (!this.loggedWarning) {
        this.loggedWarning = true;
        console.warn(`[redis] Cache unavailable (${err.message}); continuing without cache.`);
      }
    });
  }

  private async ensureConnected(): Promise<boolean> {
    if (this.client.status === 'ready') return true;
    if (this.client.status === 'connecting' || this.client.status === 'connect') return false;
    try {
      await this.client.connect();
      return (this.client.status as string) === 'ready';
    } catch {
      return false;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const ready = await this.ensureConnected();
      if (!ready) return null;
      const raw = await this.client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    try {
      const ready = await this.ensureConnected();
      if (!ready) return;
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      // Cache writes are best-effort so Redis outages do not break routing.
    }
  }

  async disconnect(): Promise<void> {
    if (this.client.status === 'ready' || this.client.status === 'connecting') {
      await this.client.quit();
    }
  }
}
