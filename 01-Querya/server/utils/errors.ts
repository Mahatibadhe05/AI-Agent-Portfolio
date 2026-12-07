import type { NextFunction, Request, Response } from 'express';

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'CONFIG_ERROR'
  | 'RATE_LIMIT'
  | 'SERVICE_UNAVAILABLE'
  | 'UPSTREAM_AUTH_ERROR'
  | 'MODEL_UNAVAILABLE'
  | 'TIMEOUT_ERROR'
  | 'UPSTREAM_ERROR'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    statusCode: number,
    code: ErrorCode,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 400, 'VALIDATION_ERROR');
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super(message, 404, 'NOT_FOUND');
    this.name = 'NotFoundError';
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string) {
    super(message, 403, 'FORBIDDEN');
    this.name = 'ForbiddenError';
  }
}

export class UpstreamApiError extends AppError {
  public readonly retryable: boolean;

  constructor(
    message: string,
    statusCode: number,
    code: ErrorCode,
    retryable: boolean,
    retryAfterSeconds?: number
  ) {
    super(message, statusCode, code, retryAfterSeconds);
    this.name = 'UpstreamApiError';
    this.retryable = retryable;
  }
}

export function extractRetryAfterSeconds(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const anyErr = err as Record<string, unknown>;

  const headers =
    (anyErr.headers as Record<string, unknown> | undefined) ||
    ((anyErr.response as Record<string, unknown> | undefined)?.headers as
      | Record<string, unknown>
      | undefined);

  if (headers && typeof headers === 'object') {
    const raw =
      headers['retry-after'] ??
      headers['Retry-After'] ??
      (typeof (headers as { get?: (k: string) => string | null }).get === 'function'
        ? (headers as { get: (k: string) => string | null }).get('retry-after')
        : undefined);
    if (typeof raw === 'string' || typeof raw === 'number') {
      const secs = Number(raw);
      if (Number.isFinite(secs) && secs >= 0) return Math.ceil(secs);
      const parsedDate = Date.parse(String(raw));
      if (!Number.isNaN(parsedDate)) {
        const diffSec = Math.ceil((parsedDate - Date.now()) / 1000);
        if (diffSec > 0) return diffSec;
      }
    }
  }
  return undefined;
}

export function redactPotentialSecrets(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/AQ\.[0-9A-Za-z._-]{16,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[0-9A-Za-z._-]+/gi, 'Bearer [REDACTED_TOKEN]');
}

export function classifyGeminiError(err: unknown): UpstreamApiError {
  if (err instanceof UpstreamApiError) return err;

  const anyErr = (err && typeof err === 'object' ? err : {}) as Record<string, unknown>;
  const status =
    typeof anyErr.status === 'number'
      ? anyErr.status
      : typeof anyErr.statusCode === 'number'
        ? anyErr.statusCode
        : typeof (anyErr.error as Record<string, unknown> | undefined)?.code === 'number'
          ? ((anyErr.error as Record<string, unknown>).code as number)
          : undefined;

  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof anyErr.message === 'string'
        ? anyErr.message
        : 'Unknown Gemini API failure';
  const safeMessage = redactPotentialSecrets(rawMessage);
  const lower = safeMessage.toLowerCase();
  const retryAfter = extractRetryAfterSeconds(err);

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated')
  ) {
    return new UpstreamApiError(
      'Gemini API authentication failed. Verify the server-side GEMINI_API_KEY configuration.',
      502,
      'UPSTREAM_AUTH_ERROR',
      false
    );
  }

  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota') || lower.includes('rate limit')) {
    const isDailyOrHardExhausted =
      lower.includes('perday') ||
      lower.includes('per_day') ||
      lower.includes('daily') ||
      lower.includes('limit: 0') ||
      lower.includes('quota_limit_value: 0');
    return new UpstreamApiError(
      isDailyOrHardExhausted
        ? 'Gemini API daily or account quota is exhausted. Stopping without retries.'
        : 'Gemini API rate limit or quota exceeded. Please wait briefly and try again.',
      429,
      'RATE_LIMIT',
      !isDailyOrHardExhausted,
      retryAfter
    );
  }

  if (
    status === 503 ||
    status === 502 ||
    status === 500 ||
    lower.includes('unavailable') ||
    lower.includes('overloaded')
  ) {
    return new UpstreamApiError(
      'Gemini API service is temporarily unavailable. Please retry shortly.',
      503,
      'SERVICE_UNAVAILABLE',
      true,
      retryAfter
    );
  }

  if (
    status === 404 ||
    lower.includes('not found') ||
    lower.includes('is not supported for')
  ) {
    return new UpstreamApiError(
      `Configured Gemini model is unavailable or unsupported: ${safeMessage}`,
      502,
      'MODEL_UNAVAILABLE',
      false
    );
  }

  if (
    (err instanceof Error && err.name === 'AbortError') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('etimedout')
  ) {
    return new UpstreamApiError(
      'Gemini API request timed out. Please try again.',
      504,
      'TIMEOUT_ERROR',
      true
    );
  }

  return new UpstreamApiError(
    `Gemini API request failed: ${safeMessage}`,
    502,
    'UPSTREAM_ERROR',
    false
  );
}

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    if (err.retryAfterSeconds !== undefined) {
      res.setHeader('Retry-After', String(err.retryAfterSeconds));
    }
    res.status(err.statusCode).json({
      error: err.code,
      message: redactPotentialSecrets(err.message),
      retryAfterSeconds: err.retryAfterSeconds,
    });
    return;
  }

  const mulErr = err as { code?: string; message?: string };
  if (mulErr?.code === 'LIMIT_FILE_SIZE') {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Uploaded file exceeds the 25 MB size limit.',
    });
    return;
  }

  const msg =
    err instanceof Error ? redactPotentialSecrets(err.message) : 'Unexpected server error';
  console.error('[Querya Backend Error]', msg);
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: 'An unexpected internal server error occurred.',
  });
}
