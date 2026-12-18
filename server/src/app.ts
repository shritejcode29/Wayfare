import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { AppError, errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import type { AuthRateLimitOptions } from './middleware/rateLimit.middleware.js';
import { createAuthRouter } from './routes/auth.routes.js';
import healthRouter from './routes/health.routes.js';
import { createMapsRouter } from './routes/maps.routes.js';
import { createPlacesRouter } from './routes/places.routes.js';
import { createRoutesRouter } from './routes/routes.routes.js';
import type { AuthService } from './services/auth.service.js';
import type { MapsService } from './services/maps.service.js';
import type { PlacesService } from './services/places.service.js';
import type { RouteEngineService } from './services/routeEngine.service.js';

export interface AppOptions {
  corsOrigins: string[];
  authService?: AuthService;
  mapsService?: MapsService;
  routeEngine?: RouteEngineService;
  placesService?: PlacesService;
  isProduction?: boolean;
  authRateLimit?: AuthRateLimitOptions;
}

/** Builds and configures the Express application without starting a listener. */
export function createApp({
  corsOrigins,
  authService,
  mapsService,
  routeEngine,
  placesService,
  isProduction = false,
  authRateLimit,
}: AppOptions): Express {
  const app = express();

  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(`Origin ${origin} is not allowed by CORS`, 403, 'CORS_FORBIDDEN'));
      },
      credentials: true,
    }),
  );

  app.use(express.json());
  app.use(cookieParser());

  app.use('/health', healthRouter);

  if (authService) {
    app.use(
      '/api/auth',
      createAuthRouter({
        authService,
        isProduction,
        rateLimit: authRateLimit,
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

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
