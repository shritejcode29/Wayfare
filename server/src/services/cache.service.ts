import { Redis } from 'ioredis';
import { RedisStore, type RedisReply } from 'rate-limit-redis';
import { logger } from '../utils/logger.js';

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
  private readonly fallbackCache = new InMemoryCacheService();
  private loggedWarning = false;

  constructor(redisUrl: string) {
    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });

    this.client.on('error', (err) => {
      this.logUnavailable(err.message);
    });
  }

  private logUnavailable(reason: string): void {
    if (this.loggedWarning) return;
    this.loggedWarning = true;
    logger.warn(
      'Redis is unavailable; using in-memory cache. Start Redis with `docker compose up -d redis` or check REDIS_URL.',
      { reason },
    );
  }

  get status(): string {
    return this.client.status === 'ready' ? 'connected' : 'unavailable';
  }

  /** Checks Redis once during startup without making it a required dependency. */
  async connect(): Promise<boolean> {
    return this.ensureConnected();
  }

  createRateLimitStore(prefix: string): RedisStore {
    return new RedisStore({
      prefix,
      sendCommand: (...args) => this.executeRateLimitCommand(...args),
    });
  }

  private async executeRateLimitCommand(...args: string[]): Promise<RedisReply> {
    if (!(await this.ensureConnected())) {
      throw new Error('Redis is unavailable for rate limiting');
    }
    const [command, ...parameters] = args;
    if (!command) throw new Error('Redis command cannot be empty');
    const result: unknown = await this.client.call(command, ...parameters);
    if (
      typeof result === 'string' ||
      typeof result === 'number' ||
      typeof result === 'boolean' ||
      Array.isArray(result)
    ) {
      return result as RedisReply;
    }
    throw new Error('Redis returned an unsupported rate limit response');
  }

  private async ensureConnected(): Promise<boolean> {
    if (this.client.status === 'ready') return true;
    if (this.client.status === 'connecting' || this.client.status === 'connect') return false;
    try {
      await this.client.connect();
      return (this.client.status as string) === 'ready';
    } catch (error) {
      this.logUnavailable(error instanceof Error ? error.message : String(error));
      return false;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const ready = await this.ensureConnected();
      if (!ready) return this.fallbackCache.get<T>(key);
      const raw = await this.client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch (error) {
      this.logUnavailable(error instanceof Error ? error.message : String(error));
      return this.fallbackCache.get<T>(key);
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    await this.fallbackCache.set(key, value, ttlSeconds);
    try {
      const ready = await this.ensureConnected();
      if (!ready) return;
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch (error) {
      this.logUnavailable(error instanceof Error ? error.message : String(error));
    }
  }

  async disconnect(): Promise<void> {
    if (this.client.status === 'ready' || this.client.status === 'connecting') {
      await this.client.quit();
    }
    await this.fallbackCache.disconnect();
  }
}
