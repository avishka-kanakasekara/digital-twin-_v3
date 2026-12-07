/**
 * Core HTTP client for Digital Twin v3 backend.
 * Provides typed ApiError, abort-controller timeouts, and auth header injection.
 */

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
export const DEFAULT_TIMEOUT_MS = 15000;
export const AI_TIMEOUT_MS = 45000;
export const CAREER_AI_TIMEOUT_MS = 120000;

export class ApiError extends Error {
  readonly status: number;
  readonly detail: unknown;
  readonly endpoint: string;

  constructor(message: string, status: number, detail: unknown, endpoint: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.endpoint = endpoint;
  }
}

export async function fetchAPI<T>(
  endpoint: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, ...fetchOptions } = options;
  const url = `${API_BASE_URL}${endpoint}`;
  const token = localStorage.getItem('auth_token');
  const isFormData = fetchOptions.body instanceof FormData;

  const headers: HeadersInit = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...fetchOptions.headers,
  };

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { ...fetchOptions, headers, signal: controller.signal });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({ detail: `HTTP ${response.status}` }));
      const detail = errorBody?.detail;
      const message = Array.isArray(detail)
        ? detail.map((d: { msg?: string }) => d.msg || JSON.stringify(d)).join('; ')
        : typeof detail === 'string'
          ? detail
          : `HTTP ${response.status}`;
      throw new ApiError(message, response.status, detail, endpoint);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const text = await response.text();
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(
        'Request timed out. The server may still be processing — retry in a moment.',
        408,
        'timeout',
        endpoint
      );
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function buildQueryString(params?: Record<string, unknown>): string {
  if (!params) return '';
  const filtered = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== null && v !== ''
  );
  if (filtered.length === 0) return '';
  return '?' + new URLSearchParams(filtered.map(([k, v]) => [k, String(v)])).toString();
}

