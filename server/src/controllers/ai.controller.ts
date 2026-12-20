import type { Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler.js';
import type { ExplainRouteRequest, AiPlanRequest } from '../schemas/ai.schema.js';
import type { AiService } from '../services/ai.service.js';
import { logger } from '../utils/logger.js';

function beginEventStream(res: Response): void {
  res.status(200).set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
}

function writeEvent(res: Response, event: string, data: unknown): void {
  if (!res.destroyed && !res.writableEnded) {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }
}

function errorMessage(error: unknown): string {
  return error instanceof AppError ? error.message : 'AI request failed. Please try again.';
}

export function createAiController(aiService: AiService) {
  return {
    plan: async (req: Request, res: Response): Promise<void> => {
      const { prompt } = req.body as AiPlanRequest;
      const abortController = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) abortController.abort();
      });

      beginEventStream(res);
      try {
        await aiService.plan(prompt, {
          signal: abortController.signal,
          onSearchParams: (input) => writeEvent(res, 'searchParams', input),
          onRoutes: (routes) => writeEvent(res, 'routes', routes),
          onText: (text) => writeEvent(res, 'text', { text }),
        });
        writeEvent(res, 'done', {});
        res.end();
      } catch (error) {
        if (abortController.signal.aborted) {
          res.end();
          return;
        }
        writeEvent(res, 'error', { message: errorMessage(error) });
        res.end();
        if (!(error instanceof AppError)) {
          logger.error('AI planning request failed', {
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    },

    explain: async (req: Request, res: Response): Promise<void> => {
      const input = req.body as ExplainRouteRequest;
      const abortController = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) abortController.abort();
      });

      beginEventStream(res);
      try {
        await aiService.explain(input, abortController.signal, (text) =>
          writeEvent(res, 'text', { text }),
        );
        writeEvent(res, 'done', {});
        res.end();
      } catch (error) {
        if (abortController.signal.aborted) {
          res.end();
          return;
        }
        writeEvent(res, 'error', { message: errorMessage(error) });
        res.end();
        if (!(error instanceof AppError)) {
          logger.error('AI explanation request failed', {
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    },
  };
}
