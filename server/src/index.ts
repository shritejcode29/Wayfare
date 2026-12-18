import 'dotenv/config';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { parseEnv } from './config/env.js';
import { AuthService } from './services/auth.service.js';
import { RedisCacheService } from './services/cache.service.js';
import { MapsService } from './services/maps.service.js';
import { PlacesService } from './services/places.service.js';
import { RouteEngineService } from './services/routeEngine.service.js';

async function bootstrap(): Promise<void> {
  const env = parseEnv(process.env);
  await connectDatabase(env.MONGODB_URI);

  const cacheService = new RedisCacheService(env.REDIS_URL);

  const authService = new AuthService({
    accessSecret: env.JWT_ACCESS_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    accessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
    refreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
  });

  const mapsService = new MapsService(env.GOOGLE_MAPS_API_KEY, cacheService);
  const routeEngine = new RouteEngineService();
  const placesService = new PlacesService(env.GOOGLE_MAPS_API_KEY, cacheService);

  const app = createApp({
    corsOrigins: env.CORS_ORIGIN,
    authService,
    mapsService,
    routeEngine,
    placesService,
    isProduction: env.NODE_ENV === 'production',
  });

  const server = app.listen(env.PORT, () => {
    console.log(`[server] Wayfare API running at http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[server] Received ${signal}, shutting down...`);
    server.close(async () => {
      await cacheService.disconnect();
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap();
