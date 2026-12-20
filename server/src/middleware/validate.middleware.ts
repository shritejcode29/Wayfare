import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';

/** Validates req.body against a Zod schema and assigns the parsed output back to req.body. */
export function validateBody(schema: ZodTypeAny) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      req.body = await schema.parseAsync(req.body);
      next();
    } catch (error) {
      next(error);
    }
  };
}

/** Validates req.query against a Zod schema and stores the parsed object on res.locals.validatedQuery. */
export function validateQuery(schema: ZodTypeAny) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.locals.validatedQuery = await schema.parseAsync(req.query);
      next();
    } catch (error) {
      next(error);
    }
  };
}

/** Validates req.params against a Zod schema and stores the parsed object on res.locals. */
export function validateParams(schema: ZodTypeAny) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.locals.validatedParams = await schema.parseAsync(req.params);
      next();
    } catch (error) {
      next(error);
    }
  };
}
