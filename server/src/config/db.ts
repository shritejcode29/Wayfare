import mongoose from 'mongoose';

const READY_STATE_LABELS: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/** Returns a human-readable Mongoose connection state. */
export function getDatabaseStatus(): string {
  return READY_STATE_LABELS[mongoose.connection.readyState] ?? 'unknown';
}

/** Connects to MongoDB via Mongoose. Returns true when connected, false on failure. */
export async function connectDatabase(mongoUri: string): Promise<boolean> {
  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[db] Connected to MongoDB (${getDatabaseStatus()})`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown MongoDB error';
    console.warn(`[db] MongoDB connection failed: ${message}`);
    return false;
  }
}

/** Gracefully closes the Mongoose connection. */
export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
