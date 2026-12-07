/**
 * Central API configuration & HTTP client for Querya.
 * Configure VITE_API_BASE_URL in .env to connect a live RAG backend.
 */

export const API_CONFIG = {
  baseUrl: (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '',
  timeoutMs: 15000,
};

export function isBackendConfigured(): boolean {
  return API_CONFIG.baseUrl.length > 0;
}

export class BackendNotConfiguredError extends Error {
  public readonly endpoint: string;
  public readonly code = 'BACKEND_NOT_CONNECTED' as const;

  constructor(endpoint: string, message?: string) {
    super(
      message ??
        `Backend API endpoint ${endpoint} is not connected in this frontend build. Configure VITE_API_BASE_URL to enable live responses.`
    );
    this.name = 'BackendNotConfiguredError';
    this.endpoint = endpoint;
  }
}

export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly endpoint: string;

  constructor(endpoint: string, status: number, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.endpoint = endpoint;
  }
}

export interface ApiRequestOptions extends RequestInit {
  timeoutMs?: number;
}

export async function apiRequest<T>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  if (!isBackendConfigured()) {
    await new Promise((resolve) => setTimeout(resolve, 420));
    throw new BackendNotConfiguredError(endpoint);
  }

  const { timeoutMs = API_CONFIG.timeoutMs, ...fetchOptions } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `${API_CONFIG.baseUrl.replace(/\/+$/, '')}${endpoint}`;
    const isFormData = fetchOptions.body instanceof FormData;
    const response = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
      headers: isFormData
        ? fetchOptions.headers
        : {
            'Content-Type': 'application/json',
            ...(fetchOptions.headers || {}),
          },
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => response.statusText);
      let friendlyMessage = errorText || `Request failed with status ${response.status}`;
      try {
        const parsed = JSON.parse(errorText) as { message?: string };
        if (parsed && typeof parsed.message === 'string' && parsed.message.trim()) {
          friendlyMessage = parsed.message;
        }
      } catch {
        // Keep raw error text
      }
      throw new ApiRequestError(
        endpoint,
        response.status,
        friendlyMessage
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}
