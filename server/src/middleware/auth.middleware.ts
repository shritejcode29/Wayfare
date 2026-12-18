import type { NextFunction, Request, Response } from 'express';
import { AppError } from './errorHandler.js';
import type { AuthService } from '../services/auth.service.js';

export const ACCESS_COOKIE_NAME = 'wayfare_access_token';
export const REFRESH_COOKIE_NAME = 'wayfare_refresh_token';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function extractAccessToken(req: Request): string | undefined {
  const cookieToken = req.cookies?.[ACCESS_COOKIE_NAME] as string | undefined;
  if (cookieToken) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return undefined;
}

/** Express middleware that verifies the JWT access token and sets req.user. */
export function createRequireAuth(authService: AuthService) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const token = extractAccessToken(req);
    if (!token) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }

    try {
      const payload = authService.verifyAccessToken(token);
      req.user = {
        id: payload.sub,
        email: payload.email,
        name: payload.name,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}
