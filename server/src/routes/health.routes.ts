import { Router } from 'express';
import { getHealth } from '../controllers/health.controller.js';

export function createHealthRouter(redisStatus?: () => string) {
  const healthRouter = Router();
  healthRouter.get('/', getHealth(redisStatus));
  return healthRouter;
}
