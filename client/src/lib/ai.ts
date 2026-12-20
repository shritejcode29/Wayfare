import { API_BASE_URL, ApiError } from './api.ts';
import type { RouteSearchResponse } from '../types/route.ts';

export interface AiPlanFields {
  from: { name: string; lat: number; lng: number };
  to: { name: string; lat: number; lng: number };
  date: string;
  travellers: number;
  budget: number;
  motionSickness: boolean;
}

export type AiEvent =
  | { type: 'searchParams'; data: AiPlanFields }
  | { type: 'routes'; data: RouteSearchResponse }
  | { type: 'text'; data: { text: string } }
  | { type: 'error'; data: { message: string } }
  | { type: 'done'; data: Record<string, never> };

function parseEvent(block: string): AiEvent | null {
  let eventName = '';
  let data = '';
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) eventName = line.slice(6).trim();
    if (line.startsWith('data:')) data += line.slice(5).trim();
  }
  if (!eventName || !data) return null;
  const parsed: unknown = JSON.parse(data);
  return { type: eventName, data: parsed } as AiEvent;
}

export async function streamAiRequest(
  path: '/api/ai/plan' | '/api/ai/explain',
  body: unknown,
  onEvent: (event: AiEvent) => void,
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let payload: {
      error?: { code?: string; message?: string; details?: Array<{ message: string }> };
    } = {};
    try {
      payload = await response.json();
    } catch {
      payload = {};
    }
    throw new ApiError(
      payload.error?.details?.[0]?.message ??
        payload.error?.message ??
        `Request failed (${response.status})`,
      response.status,
      payload.error?.code,
    );
  }
  if (!response.body) throw new Error('AI stream is unavailable in this browser.');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done }).replace(/\r\n/g, '\n');
      let boundary = buffer.indexOf('\n\n');
      while (boundary >= 0) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const event = parseEvent(block);
        if (event) {
          if (event.type === 'error') throw new Error(event.data.message);
          onEvent(event);
        }
        boundary = buffer.indexOf('\n\n');
      }
      if (done) break;
    }
  } finally {
    reader.releaseLock();
  }
}
