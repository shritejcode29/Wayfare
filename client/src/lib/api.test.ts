import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from './api.js';

describe('apiRequest', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('replaces browser network failures with a helpful server message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(apiRequest('/api/health')).rejects.toMatchObject({
      name: 'ApiError',
      message: 'Cannot reach the server. Is it running?',
      code: 'NETWORK_ERROR',
      status: 0,
    });
  });
});
