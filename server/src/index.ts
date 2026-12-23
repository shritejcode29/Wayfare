import 'dotenv/config';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { parseEnv } from './config/env.js';
import { AnthropicAiService } from './services/ai.service.js';
import { AuthService } from './services/auth.service.js';
import { RedisCacheService } from './services/cache.service.js';
import { GeocodeService } from './services/geocode.service.js';
import { MapsService, OpenRouteServiceProvider } from './services/maps.service.js';
import { PlacesService } from './services/places.service.js';
import { RouteEngineService } from './services/routeEngine.service.js';
import { TimetableProvider } from './services/timetable.service.js';
import { OverpassTransitStopProvider } from './services/transitStops.service.js';
import { MongooseSavedPlacesService } from './services/savedPlaces.service.js';
import { MongooseTripsService } from './services/trips.service.js';
import { logger } from './utils/logger.js';

async function bootstrap(): Promise<void> {
  const env = parseEnv(process.env);
  const connected = await connectDatabase(env.MONGODB_URI);
  if (!connected) {
    throw new Error(
      'MongoDB is required but unavailable. Start it with `docker compose up -d mongodb` and verify MONGODB_URI in server/.env.',
    );
  }

  const cacheService = new RedisCacheService(env.REDIS_URL);
  const redisAvailable = await cacheService.connect();
  const apiRateLimitStore = redisAvailable
    ? cacheService.createRateLimitStore('wayfare:rate:api:')
    : undefined;
  const aiRateLimitStore = redisAvailable
    ? cacheService.createRateLimitStore('wayfare:rate:ai:')
    : undefined;
  const authRateLimitStore = redisAvailable
    ? cacheService.createRateLimitStore('wayfare:rate:auth:')
    : undefined;

  const authService = new AuthService({
    accessSecret: env.JWT_ACCESS_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    accessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
    refreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
  });

  const geocodeService = new GeocodeService(cacheService);
  const routingProvider = new OpenRouteServiceProvider(
    env.ORS_BASE_URL,
    env.ORS_API_KEY,
    cacheService,
  );
  const mapsService = new MapsService(routingProvider, cacheService);
  const transitStopProvider = new OverpassTransitStopProvider(env.OVERPASS_BASE_URL, cacheService);
  const timetableProvider = new TimetableProvider(
    undefined,
    cacheService,
    env.SHOW_UNVERIFIED_TIMETABLES,
  );
  const routeEngine = new RouteEngineService(
    undefined,
    routingProvider,
    transitStopProvider,
    timetableProvider,
  );
  const aiService = new AnthropicAiService(
    {
      apiKey: env.ANTHROPIC_API_KEY,
      model: env.ANTHROPIC_MODEL,
      timeoutMs: env.ANTHROPIC_TIMEOUT_MS,
      inputCostPerMillionUsd: env.ANTHROPIC_INPUT_COST_PER_MILLION_USD,
      outputCostPerMillionUsd: env.ANTHROPIC_OUTPUT_COST_PER_MILLION_USD,
    },
    routeEngine,
  );
  const placesService = new PlacesService(env.OVERPASS_BASE_URL, cacheService);
  const tripsService = new MongooseTripsService();
  const savedPlacesService = new MongooseSavedPlacesService();

  const app = createApp({
    corsOrigins: env.CORS_ORIGIN,
    redisStatus: () => cacheService.status,
    apiRateLimit: {
      windowMs: env.API_RATE_LIMIT_WINDOW_MS,
      max: env.API_RATE_LIMIT_MAX,
    },
    apiRateLimitStore,
    aiRateLimitStore,
    authRateLimitStore,
    aiService,
    aiRateLimit: {
      windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
      max: env.AI_RATE_LIMIT_MAX,
    },
    authService,
    mapsService,
    routeEngine,
    placesService,
    tripsService,
    savedPlacesService,
    geocodeService,
    isProduction: env.NODE_ENV === 'production',
    authRateLimit: {
      windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
      max: env.AUTH_RATE_LIMIT_MAX,
    },
  });

  const server = app.listen(env.PORT, () => {
    logger.info('Wayfare API listening', { port: env.PORT, environment: env.NODE_ENV });
  });

  const shutdown = async (signal: string) => {
    logger.info('Received shutdown signal', { signal });
    server.close(async () => {
      await cacheService.disconnect();
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap().catch((error: unknown) => {
  logger.error('Server failed to start', {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exitCode = 1;
});
