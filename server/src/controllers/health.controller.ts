import type { Request, Response } from 'express';
import { getDatabaseStatus } from '../config/db.js';

/** Returns server liveness and current MongoDB connection state. */
export function getHealth(_req: Request, res: Response): void {
  res.status(200).json({
    status: 'ok',
    service: 'wayfare-server',
    database: getDatabaseStatus(),
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}
