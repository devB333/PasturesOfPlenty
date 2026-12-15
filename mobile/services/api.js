// The only module in the app that talks to the backend over HTTP.
// Screens and hooks call the functions exported here; they never call fetch.

import { API_BASE_URL } from '../utils/config';

const DEFAULT_TIMEOUT_MS = 8000;

/** Thrown for every failed request, whatever the cause. */
export class ApiError extends Error {
  /**
   * @param {string} message Human-readable explanation, safe to show the user.
   * @param {{ code?: string, status?: number | null, details?: unknown }} [info]
   *   code:   the backend's error code, or NETWORK_ERROR / TIMEOUT / INVALID_RESPONSE
   *   status: HTTP status, or null when no response was received
   */
  constructor(message, { code = 'UNKNOWN', status = null, details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/**
 * Sends a request to the backend and returns the `data` field of its
 * `{ success, data }` response envelope. Throws ApiError on any failure.
 *
 * @param {string} path Path beginning with a slash, e.g. '/api/health'.
 * @param {{ method?: string, body?: unknown, timeoutMs?: number }} [options]
 */
export async function apiRequest(path, { method = 'GET', body, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const hasBody = body !== undefined;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  let text;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
      body: hasBody ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    text = await response.text();
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new ApiError(`No response from ${API_BASE_URL} within ${timeoutMs / 1000} seconds.`, {
        code: 'TIMEOUT',
      });
    }
    throw new ApiError(`Could not reach the backend at ${API_BASE_URL}.`, { code: 'NETWORK_ERROR' });
  } finally {
    clearTimeout(timer);
  }

  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new ApiError(`The backend sent an unreadable response (HTTP ${response.status}).`, {
      code: 'INVALID_RESPONSE',
      status: response.status,
    });
  }

  if (!response.ok || payload?.success !== true) {
    throw new ApiError(payload?.error?.message ?? `Request failed (HTTP ${response.status}).`, {
      code: payload?.error?.code ?? 'UNKNOWN',
      status: response.status,
      details: payload?.error?.details,
    });
  }

  return payload.data;
}

/** GET /api/health - backend status and which data source it is using. */
export function getHealth() {
  return apiRequest('/api/health');
}
