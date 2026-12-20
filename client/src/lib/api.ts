export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: Array<{ path: string; message: string }>;
  };
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function fetchWithNetworkError(input: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ApiError('Cannot reach the server. Is it running?', 0, 'NETWORK_ERROR');
    }
    throw error;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipRefresh?: boolean } = {},
): Promise<T> {
  const { skipRefresh = false, headers, ...rest } = options;

  const response = await fetchWithNetworkError(`${API_BASE_URL}${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  });

  if (response.status === 401 && !skipRefresh && path !== '/api/auth/refresh') {
    const refreshResponse = await fetchWithNetworkError(`${API_BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });

    if (refreshResponse.ok) {
      return apiRequest<T>(path, { ...options, skipRefresh: true });
    }
  }

  if (!response.ok) {
    let payload: ApiErrorPayload | null = null;
    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      payload = null;
    }
    const firstDetail = payload?.error?.details?.[0]?.message;
    const message = firstDetail ?? payload?.error?.message ?? `Request failed (${response.status})`;
    throw new ApiError(message, response.status, payload?.error?.code ?? 'API_ERROR');
  }

  return (await response.json()) as T;
}
