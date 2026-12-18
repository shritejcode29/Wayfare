import type { CookieOptions, NextFunction, Request, Response } from 'express';
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME } from '../middleware/auth.middleware.js';
import type { LoginInput, RegisterInput } from '../schemas/auth.schema.js';
import type { AuthResult, AuthService } from '../services/auth.service.js';

const ACCESS_MAX_AGE_MS = 15 * 60 * 1000;
const REFRESH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function baseCookieOptions(isProduction: boolean): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    path: '/',
  };
}

function setAuthCookies(res: Response, result: AuthResult, isProduction: boolean): void {
  const base = baseCookieOptions(isProduction);
  res.cookie(ACCESS_COOKIE_NAME, result.accessToken, {
    ...base,
    maxAge: ACCESS_MAX_AGE_MS,
  });
  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
    ...base,
    maxAge: REFRESH_MAX_AGE_MS,
  });
}

function clearAuthCookies(res: Response, isProduction: boolean): void {
  const base = baseCookieOptions(isProduction);
  res.clearCookie(ACCESS_COOKIE_NAME, base);
  res.clearCookie(REFRESH_COOKIE_NAME, base);
}

/** Builds Express controllers for auth routes. */
export function createAuthController(authService: AuthService, isProduction: boolean) {
  return {
    register: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await authService.register(req.body as RegisterInput);
        setAuthCookies(res, result, isProduction);
        res.status(201).json({ user: result.user });
      } catch (error) {
        next(error);
      }
    },

    login: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await authService.login(req.body as LoginInput);
        setAuthCookies(res, result, isProduction);
        res.status(200).json({ user: result.user });
      } catch (error) {
        next(error);
      }
    },

    refresh: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const refreshToken = (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ?? '';
        const result = await authService.refresh(refreshToken);
        setAuthCookies(res, result, isProduction);
        res.status(200).json({ user: result.user });
      } catch (error) {
        next(error);
      }
    },

    logout: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const accessToken = req.cookies?.[ACCESS_COOKIE_NAME] as string | undefined;
        let userId: string | undefined;
        if (accessToken) {
          try {
            userId = authService.verifyAccessToken(accessToken).sub;
          } catch {
            userId = undefined;
          }
        }
        await authService.logout(userId);
        clearAuthCookies(res, isProduction);
        res.status(200).json({ message: 'Logged out successfully' });
      } catch (error) {
        next(error);
      }
    },

    me: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const user = await authService.getCurrentUser(req.user!.id);
        res.status(200).json({ user });
      } catch (error) {
        next(error);
      }
    },
  };
}
