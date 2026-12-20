import type { Request, Response } from 'express';
import { getDatabaseStatus } from '../config/db.js';

/** Returns API liveness and current MongoDB and Redis connection states. */
export function getHealth(redisStatus: () => string = () => 'not_configured') {
  return (_req: Request, res: Response): void => {
    const mongodbStatus = getDatabaseStatus();
    res.status(200).json({
      status: 'ok',
      service: 'wayfare-server',
      api: 'ok',
      database: mongodbStatus,
      mongodb: mongodbStatus,
      redis: redisStatus(),
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  };
}
