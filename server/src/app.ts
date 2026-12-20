import crypto from 'node:crypto';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import mongoSanitize from 'express-mongo-sanitize';
import type { Store } from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import { AppError, errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import type {
  ApiRateLimitOptions,
  AiRateLimitOptions,
  AuthRateLimitOptions,
} from './middleware/rateLimit.middleware.js';
import { createApiRateLimiter } from './middleware/rateLimit.middleware.js';
import { createAiRouter } from './routes/ai.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createHealthRouter } from './routes/health.routes.js';
import { createGeocodeRouter } from './routes/geocode.routes.js';
import { createMapsRouter } from './routes/maps.routes.js';
import { createPlacesRouter } from './routes/places.routes.js';
import { createRoutesRouter } from './routes/routes.routes.js';
import { createSavedPlacesRouter } from './routes/savedPlaces.routes.js';
import { createTripsRouter } from './routes/trips.routes.js';
import type { AuthService } from './services/auth.service.js';
import type { AiService } from './services/ai.service.js';
import type { MapsService } from './services/maps.service.js';
import type { PlacesService } from './services/places.service.js';
import type { RouteEngineService } from './services/routeEngine.service.js';
import type { SavedPlacesService } from './services/savedPlaces.service.js';
import type { TripsService } from './services/trips.service.js';
import type { GeocodeService } from './services/geocode.service.js';
import { logger } from './utils/logger.js';

export interface AppOptions {
  corsOrigins: string[];
  apiRateLimit?: ApiRateLimitOptions;
  apiRateLimitStore?: Store;
  aiRateLimitStore?: Store;
  authRateLimitStore?: Store;
  aiService?: AiService;
  aiRateLimit?: AiRateLimitOptions;
  authService?: AuthService;
  mapsService?: MapsService;
  routeEngine?: RouteEngineService;
  placesService?: PlacesService;
  tripsService?: TripsService;
  savedPlacesService?: SavedPlacesService;
  geocodeService?: GeocodeService;
  isProduction?: boolean;
  authRateLimit?: AuthRateLimitOptions;
  redisStatus?: () => string;
}

/** Builds and configures the Express application without starting a listener. */
export function createApp({
  corsOrigins,
  apiRateLimit,
  apiRateLimitStore,
  aiRateLimitStore,
  authRateLimitStore,
  aiService,
  aiRateLimit,
  authService,
  mapsService,
  routeEngine,
  placesService,
  tripsService,
  savedPlacesService,
  geocodeService,
  isProduction = false,
  authRateLimit,
  redisStatus,
}: AppOptions): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', isProduction ? 1 : false);
  app.use(helmet());
  app.use((req, res, next) => {
    const requestId = crypto.randomUUID();
    res.locals.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
  });
  app.use(
    morgan(':method :status :response-time ms', {
      stream: {
        write(message) {
          logger.http(message.trim());
        },
      },
    }),
  );

  app.use(
    cors({
      // Complete preflights so rejected requests can receive a readable CORS error below.
      origin: true,
      credentials: true,
    }),
  );

  app.use((req, _res, next) => {
    const origin = req.get('Origin');
    if (origin && !corsOrigins.includes(origin)) {
      next(new AppError(`Origin ${origin} is not allowed by CORS`, 403, 'CORS_FORBIDDEN'));
      return;
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(mongoSanitize({ replaceWith: '_' }));
  app.use(cookieParser());

  app.use('/health', createHealthRouter(redisStatus));
  app.use('/api', createApiRateLimiter(apiRateLimit, apiRateLimitStore));

  if (geocodeService) {
    app.use('/api/geocode', createGeocodeRouter(geocodeService));
  }

  if (aiService) {
    app.use('/api/ai', createAiRouter(aiService, aiRateLimit, aiRateLimitStore));
  }

  if (authService) {
    app.use(
      '/api/auth',
      createAuthRouter({
        authService,
        isProduction,
        rateLimit: authRateLimit,
        rateLimitStore: authRateLimitStore,
      }),
    );
  }

  if (mapsService) {
    app.use('/api/maps', createMapsRouter(mapsService));
  }

  if (routeEngine) {
    app.use('/api/routes', createRoutesRouter(routeEngine));
  }

  if (placesService) {
    app.use('/api/places', createPlacesRouter(placesService));
  }

  if (authService && tripsService) {
    app.use('/api/trips', createTripsRouter(tripsService, authService));
  }

  if (authService && savedPlacesService) {
    app.use('/api/places', createSavedPlacesRouter(savedPlacesService, authService));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
