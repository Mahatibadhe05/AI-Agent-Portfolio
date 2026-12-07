import { classifyGeminiError } from './errors';

export interface RetryOptions {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs?: number;
  sleepFn?: (ms: number) => Promise<void>;
  randomFn?: () => number;
  onRetry?: (attempt: number, waitMs: number, reason: string) => void;
}

export function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withTimeout<T>(
  promiseFactory: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      const err = new Error(`Request timed out after ${timeoutMs}ms`);
      err.name = 'AbortError';
      reject(err);
    }, timeoutMs);
  });

  try {
    return await Promise.race([promiseFactory(controller.signal), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: RetryOptions
): Promise<T> {
  const sleep = options.sleepFn ?? defaultSleep;
  const rand = options.randomFn ?? Math.random;
  const maxDelayMs = options.maxDelayMs ?? 15000;

  let lastError: unknown;

  for (let attempt = 0; attempt <= options.maxRetries; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      const classified = classifyGeminiError(err);
      lastError = classified;

      if (!classified.retryable || attempt >= options.maxRetries) {
        throw classified;
      }

      const retryAfterMs =
        classified.retryAfterSeconds !== undefined
          ? classified.retryAfterSeconds * 1000
          : 0;
      const expDelay = Math.min(maxDelayMs, options.baseDelayMs * Math.pow(2, attempt));
      const jitter = Math.floor(rand() * Math.min(500, options.baseDelayMs * 0.5));
      const waitMs = Math.max(retryAfterMs, expDelay + jitter);
      options.onRetry?.(attempt + 1, waitMs, classified.message);

      await sleep(waitMs);
    }
  }

  throw classifyGeminiError(lastError);
}
