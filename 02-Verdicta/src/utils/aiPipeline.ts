import {
  AIAnalysisSummary,
  BatchCompletionSummary,
  BatchSummaryRecord,
  DatasetNumericalStats,
  HospitalityTheme,
  ResponseTone,
  ReviewItem,
  Sentiment,
} from '../types/review';
import {
  ALL_THEMES,
  buildDeterministicAnalysis,
  classifySentiment,
  classifyThemes,
  computeAnalysisCoverage,
  computeKpis,
  computeThemeBreakdowns,
  deriveVenuesFromReviews,
  sanitizeSentiment,
  sanitizeThemes,
} from './analytics';
import { checkResponseGuardrails } from './evaluation';
import { redactPii } from './piiRedactor';
import { generateGroundedResponse } from './responseGenerator';

export const BATCH_SIZE = 10;
export const DEFAULT_BATCH_TIMEOUT_MS = 90_000;
export const DEFAULT_MAX_RETRIES = 2;
export const DEFAULT_BASE_RETRY_DELAY_MS = 15_000;
export const DEFAULT_MIN_REQUEST_INTERVAL_MS = 12_500; // <= 5 RPM pacing
export const DEFAULT_MAX_REQUESTS_PER_RUN = 18; // Conservative guard under 20 RPD

export type FetchLike = (
  input: string,
  init?: RequestInit
) => Promise<{
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  text?(): Promise<string>;
}>;

export type SleepLike = (ms: number, signal?: AbortSignal) => Promise<void>;
export type NowLike = () => number;

export interface BatchProgressUpdate {
  processedReviews: number;
  totalTargetReviews: number;
  succeededReviews: number;
  failedReviews: number;
  completedBatches: number;
  failedBatches: number;
  totalBatches: number;
  currentBatchNumber: number;
  requestsUsed: number;
  statusText: string;
}

export interface RunBatchAnalysisOptions {
  venueName?: string;
  timeoutMs?: number;
  maxRetries?: number;
  baseRetryDelayMs?: number;
  minRequestIntervalMs?: number;
  maxRequestsPerRun?: number;
  forceReanalyze?: boolean;
  includeDemoReviews?: boolean;
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
  sleepImpl?: SleepLike;
  nowImpl?: NowLike;
  onBatchComplete?: (
    updatedReviews: ReviewItem[],
    batchRecord: BatchSummaryRecord,
    progress: BatchProgressUpdate
  ) => void;
  onProgress?: (progress: BatchProgressUpdate) => void;
}

export interface BatchAnalysisRunResult {
  reviews: ReviewItem[];
  batchRecords: BatchSummaryRecord[];
  cancelled: boolean;
  requestsUsed: number;
  quotaBudgetReached?: boolean;
  permanentError?: string;
  permanentErrorCode?: string;
}

interface ParsedApiError {
  message: string;
  code: string;
  status: number;
  retryable: boolean;
  retryAfterMs: number | null;
}

interface ValidatedBatchItem {
  id: string;
  sentiment: Sentiment;
  themes: HospitalityTheme[];
  suggestedResponse: string;
}

const PERMANENT_ERROR_CODES = new Set([
  'AI_NOT_CONFIGURED',
  'AI_AUTH_ERROR',
  'AI_INVALID_MODEL',
  'BATCH_TOO_LARGE',
  'INVALID_REQUEST',
]);

/**
 * Default cancellable sleep used for RPM pacing, exponential backoff, and Retry-After delays.
 */
export function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Parses an HTTP Retry-After header (seconds or HTTP-date) into milliseconds.
 */
export function parseRetryAfterMs(
  headerValue: string | null | undefined,
  nowMs = Date.now()
): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;

  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds * 1000) : null;
  }

  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    return Math.max(0, parsedDate - nowMs);
  }

  return null;
}

/**
 * Determines whether an API error should be retried or halted immediately.
 */
export function isRetryableFailure(status: number, code?: string): boolean {
  if (code && PERMANENT_ERROR_CODES.has(code)) {
    return false;
  }
  if (status === 400 || status === 401 || status === 403 || status === 404) {
    return false;
  }
  return (
    status === 408 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    status === 0
  );
}

/**
 * Splits items into sequential chunks of at most `size` elements without truncation.
 */
export function chunkArray<T>(items: T[], size = BATCH_SIZE): T[][] {
  if (size <= 0) return [items];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Resolves a human-accurate dataset scope label without misattributing
 * a multi-restaurant dataset to the first restaurant.
 */
export function resolveDatasetScope(
  reviews: ReviewItem[],
  explicitLabel?: string
): { scopeLabel: string; venueCount: number } {
  const venues = deriveVenuesFromReviews(reviews);
  const venueCount = venues.length;
  if (explicitLabel && venueCount <= 1) {
    return { scopeLabel: explicitLabel, venueCount };
  }
  if (venueCount > 1) {
    return {
      scopeLabel: `All Properties (Multi-Restaurant Hospitality Dataset across ${venueCount} restaurants)`,
      venueCount,
    };
  }
  if (venueCount === 1) {
    return { scopeLabel: venues[0].name, venueCount: 1 };
  }
  return { scopeLabel: explicitLabel || 'Hospitality Dataset', venueCount: 0 };
}

function toDatasetNumericalStats(reviews: ReviewItem[]): DatasetNumericalStats {
  const k = computeKpis(reviews);
  return {
    totalReviews: k.total,
    avgRating: k.avgRating,
    positiveCount: k.positiveCount,
    negativeCount: k.negativeCount,
    neutralCount: k.neutralCount,
    positivePct: k.positivePct,
    negativePct: k.negativePct,
    neutralPct: k.neutralPct,
  };
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

interface RequestPacerState {
  lastRequestStartMs: number | null;
  requestsUsed: number;
}

async function fetchJsonWithTimeoutAndRetries<T>(
  url: string,
  body: unknown,
  options: {
    timeoutMs: number;
    maxRetries: number;
    baseRetryDelayMs: number;
    minRequestIntervalMs: number;
    maxRequestsPerRun: number;
    pacer: RequestPacerState;
    signal?: AbortSignal;
    fetchImpl: FetchLike;
    sleepImpl: SleepLike;
    nowImpl: NowLike;
    validatePayload?: (data: unknown) => T;
  }
): Promise<
  | { ok: true; data: T; attempts: number }
  | { ok: false; error: ParsedApiError; cancelled: boolean; quotaStop?: boolean; attempts: number }
> {
  const {
    timeoutMs,
    maxRetries,
    baseRetryDelayMs,
    minRequestIntervalMs,
    maxRequestsPerRun,
    pacer,
    signal,
    fetchImpl,
    sleepImpl,
    nowImpl,
    validatePayload,
  } = options;

  let lastError: ParsedApiError = {
    message: 'Unknown AI request error',
    code: 'AI_REQUEST_FAILED',
    status: 0,
    retryable: true,
    retryAfterMs: null,
  };

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (signal?.aborted) {
      return {
        ok: false,
        cancelled: true,
        attempts: attempt,
        error: {
          message: 'Analysis cancelled by user.',
          code: 'CANCELLED',
          status: 0,
          retryable: false,
          retryAfterMs: null,
        },
      };
    }

    if (pacer.requestsUsed >= maxRequestsPerRun) {
      return {
        ok: false,
        cancelled: false,
        quotaStop: true,
        attempts: attempt,
        error: {
          message: `Reached conservative per-run request limit (${maxRequestsPerRun} requests) to protect daily API quota. Retry remaining items later.`,
          code: 'QUOTA_PACING_LIMIT',
          status: 429,
          retryable: false,
          retryAfterMs: null,
        },
      };
    }

    // Enforce conservative RPM pacing between requests
    if (pacer.lastRequestStartMs !== null && minRequestIntervalMs > 0) {
      const elapsed = Math.max(0, nowImpl() - pacer.lastRequestStartMs);
      const waitMs = minRequestIntervalMs - elapsed;
      if (waitMs > 0) {
        try {
          await sleepImpl(waitMs, signal);
        } catch (sleepErr) {
          if (isAbortError(sleepErr) || signal?.aborted) {
            return {
              ok: false,
              cancelled: true,
              attempts: attempt,
              error: {
                message: 'Analysis cancelled by user.',
                code: 'CANCELLED',
                status: 0,
                retryable: false,
                retryAfterMs: null,
              },
            };
          }
        }
      }
    }

    pacer.lastRequestStartMs = nowImpl();
    pacer.requestsUsed += 1;

    const attemptController = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      attemptController.abort();
    }, timeoutMs);

    const onExternalAbort = () => attemptController.abort();
    signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: attemptController.signal,
        body: JSON.stringify(body),
      });

      clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onExternalAbort);

      let parsedBody: Record<string, unknown> = {};
      try {
        parsedBody = ((await response.json()) ?? {}) as Record<string, unknown>;
      } catch {
        if (response.ok) {
          throw new Error('Server returned malformed JSON payload.');
        }
      }

      if (!response.ok) {
        const code =
          typeof parsedBody.code === 'string'
            ? parsedBody.code
            : response.status === 429
            ? 'AI_RATE_LIMITED'
            : 'AI_REQUEST_FAILED';
        const message =
          typeof parsedBody.error === 'string'
            ? parsedBody.error
            : `AI request failed with HTTP ${response.status}.`;
        const retryAfterMs = parseRetryAfterMs(response.headers?.get('Retry-After'), nowImpl());
        const retryable =
          typeof parsedBody.retryable === 'boolean'
            ? parsedBody.retryable
            : isRetryableFailure(response.status, code);

        lastError = {
          message,
          code,
          status: response.status,
          retryable,
          retryAfterMs,
        };

        if (!retryable || attempt >= maxRetries) {
          return {
            ok: false,
            cancelled: false,
            attempts: attempt + 1,
            error: lastError,
          };
        }
      } else {
        const validated = validatePayload
          ? validatePayload(parsedBody)
          : (parsedBody as T);
        return {
          ok: true,
          data: validated,
          attempts: attempt + 1,
        };
      }
    } catch (err) {
      clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onExternalAbort);

      if (signal?.aborted) {
        return {
          ok: false,
          cancelled: true,
          attempts: attempt + 1,
          error: {
            message: 'Analysis cancelled by user.',
            code: 'CANCELLED',
            status: 0,
            retryable: false,
            retryAfterMs: null,
          },
        };
      }

      const message = timedOut
        ? `Batch request timed out after ${Math.round(timeoutMs / 1000)}s.`
        : err instanceof Error
        ? err.message
        : 'Network or response validation error.';

      lastError = {
        message,
        code: timedOut ? 'AI_TIMEOUT' : 'AI_TRANSIENT_ERROR',
        status: timedOut ? 504 : 0,
        retryable: true,
        retryAfterMs: null,
      };

      if (attempt >= maxRetries) {
        return {
          ok: false,
          cancelled: false,
          attempts: attempt + 1,
          error: lastError,
        };
      }
    }

    // Bounded exponential backoff (respecting Retry-After and 5 RPM minimum interval)
    const exponentialMs = baseRetryDelayMs * Math.pow(2, attempt);
    const delayMs = Math.max(
      exponentialMs,
      lastError.retryAfterMs ?? 0,
      minRequestIntervalMs
    );

    try {
      await sleepImpl(delayMs, signal);
    } catch (sleepErr) {
      if (isAbortError(sleepErr) || signal?.aborted) {
        return {
          ok: false,
          cancelled: true,
          attempts: attempt + 1,
          error: {
            message: 'Analysis cancelled by user.',
            code: 'CANCELLED',
            status: 0,
            retryable: false,
            retryAfterMs: null,
          },
        };
      }
    }
  }

  return {
    ok: false,
    cancelled: false,
    attempts: maxRetries + 1,
    error: lastError,
  };
}

interface BatchEndpointResult {
  executiveSummary: string;
  positiveHighlights: string[];
  negativeHighlights: string[];
  recommendations: string[];
  itemsById: Map<string, ValidatedBatchItem>;
  rejectedReasonsById: Map<string, string>;
}

/**
 * Validates batch results per review so valid individual reviews are preserved
 * even when another review in the same batch fails guardrails or is omitted.
 */
export function validateAnalyzeBatchPayload(
  batchReviews: Array<{ id: string; text: string }>,
  payload: unknown
): BatchEndpointResult {
  const obj = payload as {
    mode?: string;
    result?: {
      executiveSummary?: unknown;
      positiveHighlights?: unknown;
      negativeHighlights?: unknown;
      recommendations?: unknown;
      items?: unknown;
      rejectedItems?: unknown;
    };
  };

  if (!obj || obj.mode !== 'live' || !obj.result || !Array.isArray(obj.result.items)) {
    throw new Error('AI response missing structured live analysis payload.');
  }

  const sourceById = new Map(batchReviews.map((r) => [r.id, r]));
  const itemsById = new Map<string, ValidatedBatchItem>();
  const rejectedReasonsById = new Map<string, string>();

  if (Array.isArray(obj.result.rejectedItems)) {
    for (const rej of obj.result.rejectedItems) {
      if (rej && typeof rej === 'object') {
        const rec = rej as Record<string, unknown>;
        if (typeof rec.id === 'string' && typeof rec.reason === 'string') {
          rejectedReasonsById.set(rec.id, rec.reason);
        }
      }
    }
  }

  for (const rawItem of obj.result.items) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const rec = rawItem as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id : '';
    const sourceRow = sourceById.get(id);
    if (!id || !sourceRow) continue;

    const sentiment = sanitizeSentiment(rec.sentiment);
    const themes = sanitizeThemes(rec.themes);
    const suggestedResponse =
      typeof rec.suggestedResponse === 'string' ? rec.suggestedResponse.trim() : '';

    if (!sentiment || themes.length === 0 || !suggestedResponse) {
      rejectedReasonsById.set(id, 'AI response returned incomplete fields for this review.');
      continue;
    }

    const guardrail = checkResponseGuardrails(suggestedResponse, sourceRow.text);
    if (!guardrail.passed) {
      rejectedReasonsById.set(
        id,
        `Response guardrail blocked draft: ${guardrail.note}`
      );
      continue;
    }

    itemsById.set(id, {
      id,
      sentiment,
      themes,
      suggestedResponse,
    });
  }

  for (const r of batchReviews) {
    if (!itemsById.has(r.id) && !rejectedReasonsById.has(r.id)) {
      rejectedReasonsById.set(r.id, 'Review omitted from AI batch response.');
    }
  }

  if (itemsById.size === 0) {
    const firstReason = Array.from(rejectedReasonsById.values())[0];
    throw new Error(
      firstReason || 'AI response contained zero valid review items in batch.'
    );
  }

  const toStringArray = (val: unknown): string[] =>
    Array.isArray(val)
      ? val.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];

  return {
    executiveSummary:
      typeof obj.result.executiveSummary === 'string'
        ? obj.result.executiveSummary.trim()
        : '',
    positiveHighlights: toStringArray(obj.result.positiveHighlights),
    negativeHighlights: toStringArray(obj.result.negativeHighlights),
    recommendations: toStringArray(obj.result.recommendations),
    itemsById,
    rejectedReasonsById,
  };
}

/**
 * Processes non-live reviews in sequential batches of 10 via /api/ai/analyze-reviews.
 * Preserves valid individual results even on partial batch failures, respects 5 RPM
 * pacing and bounded retries under 20 RPD, and supports cancellation.
 */
export async function runBatchReviewAnalysis(
  allReviews: ReviewItem[],
  options: RunBatchAnalysisOptions = {}
): Promise<BatchAnalysisRunResult> {
  const {
    venueName,
    timeoutMs = DEFAULT_BATCH_TIMEOUT_MS,
    maxRetries = DEFAULT_MAX_RETRIES,
    baseRetryDelayMs = DEFAULT_BASE_RETRY_DELAY_MS,
    minRequestIntervalMs = DEFAULT_MIN_REQUEST_INTERVAL_MS,
    maxRequestsPerRun = DEFAULT_MAX_REQUESTS_PER_RUN,
    forceReanalyze = false,
    includeDemoReviews = false,
    signal,
    fetchImpl = fetch as unknown as FetchLike,
    sleepImpl = defaultSleep,
    nowImpl = () => Date.now(),
    onBatchComplete,
    onProgress,
  } = options;

  const targetIndices: number[] = [];
  allReviews.forEach((r, idx) => {
    if (!includeDemoReviews && r.isDemoData) return;
    const alreadyLive = r.aiStatus === 'live_ai';
    if (forceReanalyze || !alreadyLive) {
      targetIndices.push(idx);
    }
  });

  if (targetIndices.length === 0) {
    return {
      reviews: allReviews,
      batchRecords: [],
      cancelled: false,
      requestsUsed: 0,
    };
  }

  const indexBatches = chunkArray(targetIndices, BATCH_SIZE);
  const workingReviews = [...allReviews];
  const { scopeLabel, venueCount } = resolveDatasetScope(
    targetIndices.map((i) => workingReviews[i]),
    venueName
  );
  const pacer: RequestPacerState = { lastRequestStartMs: null, requestsUsed: 0 };

  const batchRecords: BatchSummaryRecord[] = indexBatches.map((indices, idx) => ({
    batchIndex: idx,
    batchNumber: idx + 1,
    reviewIds: indices.map((i) => workingReviews[i].id),
    status: 'pending',
    attempts: 0,
  }));

  let processedReviews = 0;
  let succeededReviews = 0;
  let failedReviews = 0;
  let completedBatches = 0;
  let failedBatches = 0;
  let cancelled = false;
  let quotaBudgetReached = false;
  let permanentError: string | undefined;
  let permanentErrorCode: string | undefined;

  for (let bIdx = 0; bIdx < indexBatches.length; bIdx++) {
    if (signal?.aborted) {
      cancelled = true;
      for (let rem = bIdx; rem < batchRecords.length; rem++) {
        batchRecords[rem] = { ...batchRecords[rem], status: 'cancelled' };
      }
      break;
    }

    const indices = indexBatches[bIdx];
    const batchReviews = indices.map((i) => workingReviews[i]);
    const batchNumber = bIdx + 1;

    batchRecords[bIdx] = { ...batchRecords[bIdx], status: 'running' };
    onProgress?.({
      processedReviews,
      totalTargetReviews: targetIndices.length,
      succeededReviews,
      failedReviews,
      completedBatches,
      failedBatches,
      totalBatches: indexBatches.length,
      currentBatchNumber: batchNumber,
      requestsUsed: pacer.requestsUsed,
      statusText: `Analysing batch ${batchNumber} of ${indexBatches.length} (${processedReviews} of ${targetIndices.length} reviews processed)...`,
    });

    const sanitizedPayload = batchReviews.map((r) => ({
      id: r.id,
      text: redactPii(r.text, {
        preserveTerms: r.venueName ? [r.venueName] : [],
      }).sanitizedText,
      rating: r.rating,
      venueType: r.venueType,
      venueName: r.venueName || undefined,
    }));

    const result = await fetchJsonWithTimeoutAndRetries<BatchEndpointResult>(
      '/api/ai/analyze-reviews',
      {
        venueName: scopeLabel,
        venueCount,
        reviews: sanitizedPayload,
      },
      {
        timeoutMs,
        maxRetries,
        baseRetryDelayMs,
        minRequestIntervalMs,
        maxRequestsPerRun,
        pacer,
        signal,
        fetchImpl,
        sleepImpl,
        nowImpl,
        validatePayload: (payload) =>
          validateAnalyzeBatchPayload(
            sanitizedPayload.map((r) => ({ id: r.id, text: r.text })),
            payload
          ),
      }
    );

    if (result.ok) {
      const nowIso = new Date().toISOString();
      const batchFailedIds: string[] = [];
      let batchSucceededCount = 0;

      for (const idx of indices) {
        const existing = workingReviews[idx];
        const aiItem = result.data.itemsById.get(existing.id);
        if (aiItem) {
          const tone: ResponseTone =
            existing.rating <= 2
              ? 'Empathetic'
              : existing.rating >= 4
              ? 'Friendly'
              : 'Professional';

          workingReviews[idx] = {
            ...existing,
            sentiment: aiItem.sentiment,
            themes: aiItem.themes,
            aiResponse: aiItem.suggestedResponse,
            tone: existing.wasEditedBeforeApproval ? existing.tone : tone,
            approvalStatus:
              existing.approvalStatus === 'approved' && existing.wasEditedBeforeApproval
                ? existing.approvalStatus
                : 'pending',
            aiStatus: 'live_ai',
            aiError: undefined,
            aiModel: 'gemini-4-hydrogen',
            aiProcessedAt: nowIso,
          };
          batchSucceededCount++;
          succeededReviews++;
        } else {
          const itemReason =
            result.data.rejectedReasonsById.get(existing.id) ??
            'Review failed validation in batch.';
          workingReviews[idx] = {
            ...existing,
            aiStatus: 'failed_ai',
            aiError: itemReason,
          };
          batchFailedIds.push(existing.id);
          failedReviews++;
        }
      }

      processedReviews += indices.length;
      if (batchFailedIds.length > 0) {
        completedBatches++;
        batchRecords[bIdx] = {
          ...batchRecords[bIdx],
          status: 'partial',
          succeededCount: batchSucceededCount,
          failedReviewIds: batchFailedIds,
          executiveSummary: result.data.executiveSummary,
          positiveHighlights: result.data.positiveHighlights,
          negativeHighlights: result.data.negativeHighlights,
          recommendations: result.data.recommendations,
          error: `${batchFailedIds.length} review(s) failed validation: ${batchFailedIds
            .slice(0, 3)
            .map((id) => `${id} (${result.data.rejectedReasonsById.get(id) ?? 'failed'})`)
            .join('; ')}`,
          errorCode: 'PARTIAL_BATCH_VALIDATION',
          retryable: true,
          attempts: result.attempts,
        };
      } else {
        completedBatches++;
        batchRecords[bIdx] = {
          ...batchRecords[bIdx],
          status: 'completed',
          succeededCount: batchSucceededCount,
          executiveSummary: result.data.executiveSummary,
          positiveHighlights: result.data.positiveHighlights,
          negativeHighlights: result.data.negativeHighlights,
          recommendations: result.data.recommendations,
          attempts: result.attempts,
        };
      }
    } else if (result.cancelled) {
      cancelled = true;
      for (let rem = bIdx; rem < batchRecords.length; rem++) {
        batchRecords[rem] = {
          ...batchRecords[rem],
          status: 'cancelled',
          attempts: rem === bIdx ? result.attempts : 0,
        };
      }
      break;
    } else if (result.quotaStop) {
      quotaBudgetReached = true;
      for (let rem = bIdx; rem < batchRecords.length; rem++) {
        const remIndices = indexBatches[rem];
        for (const idx of remIndices) {
          workingReviews[idx] = {
            ...workingReviews[idx],
            aiStatus: 'pending_ai',
            aiError: result.error.message,
          };
        }
        batchRecords[rem] = {
          ...batchRecords[rem],
          status: 'pending',
          error: result.error.message,
          errorCode: result.error.code,
          retryable: true,
          attempts: 0,
        };
      }
      onBatchComplete?.([...workingReviews], batchRecords[bIdx], {
        processedReviews,
        totalTargetReviews: targetIndices.length,
        succeededReviews,
        failedReviews,
        completedBatches,
        failedBatches,
        totalBatches: indexBatches.length,
        currentBatchNumber: batchNumber,
        requestsUsed: pacer.requestsUsed,
        statusText: result.error.message,
      });
      break;
    } else {
      failedBatches++;
      processedReviews += indices.length;
      failedReviews += indices.length;
      for (const idx of indices) {
        workingReviews[idx] = {
          ...workingReviews[idx],
          aiStatus: 'failed_ai',
          aiError: result.error.message,
        };
      }
      batchRecords[bIdx] = {
        ...batchRecords[bIdx],
        status: 'failed',
        succeededCount: 0,
        failedReviewIds: indices.map((i) => workingReviews[i].id),
        error: result.error.message,
        errorCode: result.error.code,
        retryable: result.error.retryable,
        attempts: result.attempts,
      };

      const shouldHaltRun =
        !result.error.retryable && PERMANENT_ERROR_CODES.has(result.error.code);

      if (shouldHaltRun) {
        permanentError = result.error.message;
        permanentErrorCode = result.error.code;

        for (let rem = bIdx + 1; rem < batchRecords.length; rem++) {
          const remIndices = indexBatches[rem];
          for (const idx of remIndices) {
            workingReviews[idx] = {
              ...workingReviews[idx],
              aiStatus: 'failed_ai',
              aiError: result.error.message,
            };
          }
          failedBatches++;
          failedReviews += remIndices.length;
          batchRecords[rem] = {
            ...batchRecords[rem],
            status: 'failed',
            error: result.error.message,
            errorCode: result.error.code,
            retryable: false,
            attempts: 0,
          };
        }

        onBatchComplete?.([...workingReviews], batchRecords[bIdx], {
          processedReviews: targetIndices.length,
          totalTargetReviews: targetIndices.length,
          succeededReviews,
          failedReviews,
          completedBatches,
          failedBatches,
          totalBatches: indexBatches.length,
          currentBatchNumber: batchNumber,
          requestsUsed: pacer.requestsUsed,
          statusText: result.error.message,
        });
        break;
      }
    }

    onBatchComplete?.([...workingReviews], batchRecords[bIdx], {
      processedReviews,
      totalTargetReviews: targetIndices.length,
      succeededReviews,
      failedReviews,
      completedBatches,
      failedBatches,
      totalBatches: indexBatches.length,
      currentBatchNumber: batchNumber,
      requestsUsed: pacer.requestsUsed,
      statusText: `Processed ${processedReviews} of ${targetIndices.length} reviews (${succeededReviews} live AI, ${failedReviews} failed)...`,
    });
  }

  return {
    reviews: workingReviews,
    batchRecords,
    cancelled,
    requestsUsed: pacer.requestsUsed,
    quotaBudgetReached,
    permanentError,
    permanentErrorCode,
  };
}

/**
 * Combines all completed/partial batch summaries and exact dataset statistics via Gemini.
 * Separates Live Gemini AI metrics from full-dataset metrics and ensures multi-restaurant
 * datasets are never attributed to a single restaurant.
 */
export async function synthesizeDatasetSummary(
  reviews: ReviewItem[],
  batchRecords: BatchSummaryRecord[],
  options: {
    venueName?: string;
    timeoutMs?: number;
    maxRetries?: number;
    baseRetryDelayMs?: number;
    minRequestIntervalMs?: number;
    maxRequestsPerRun?: number;
    signal?: AbortSignal;
    fetchImpl?: FetchLike;
    sleepImpl?: SleepLike;
    nowImpl?: NowLike;
  } = {}
): Promise<AIAnalysisSummary> {
  const {
    venueName,
    timeoutMs = DEFAULT_BATCH_TIMEOUT_MS,
    maxRetries = DEFAULT_MAX_RETRIES,
    baseRetryDelayMs = DEFAULT_BASE_RETRY_DELAY_MS,
    minRequestIntervalMs = DEFAULT_MIN_REQUEST_INTERVAL_MS,
    maxRequestsPerRun = DEFAULT_MAX_REQUESTS_PER_RUN,
    signal,
    fetchImpl = fetch as unknown as FetchLike,
    sleepImpl = defaultSleep,
    nowImpl = () => Date.now(),
  } = options;

  const { scopeLabel, venueCount } = resolveDatasetScope(reviews, venueName);
  const coverage = computeAnalysisCoverage(reviews, batchRecords);
  const completedBatches = batchRecords.filter(
    (b) => b.status === 'completed' || b.status === 'partial'
  );

  const liveReviews = reviews.filter((r) => r.aiStatus === 'live_ai');
  const statsReviews = liveReviews.length > 0 ? liveReviews : reviews;
  const liveAiStats = toDatasetNumericalStats(liveReviews);
  const fullDatasetStats = toDatasetNumericalStats(reviews);
  const themeBreakdowns = computeThemeBreakdowns(statsReviews).filter((t) => t.count > 0);
  const baseStatsSummary = buildDeterministicAnalysis(statsReviews);

  if (completedBatches.length === 0) {
    return {
      ...baseStatsSummary,
      sourceMode: reviews.some((r) => !r.isDemoData) ? 'local_fallback' : 'demo',
      synthesisStatus: 'failed',
      scopeLabel,
      liveAiStats,
      fullDatasetStats,
      coverage,
      batchSummaries: batchRecords,
      lastError:
        batchRecords.find((b) => b.status === 'failed')?.error ??
        'No live AI batches have completed yet.',
      updatedAt: new Date().toISOString(),
    };
  }

  const pacer: RequestPacerState = { lastRequestStartMs: null, requestsUsed: 0 };

  const synthResult = await fetchJsonWithTimeoutAndRetries<{
    mode: 'live';
    result: {
      executiveSummary: string;
      positiveHighlights: string[];
      negativeHighlights: string[];
      recommendations: Array<{
        title: string;
        detail: string;
        priority: 'High' | 'Medium';
        theme: HospitalityTheme;
      }>;
    };
  }>(
    '/api/ai/synthesize-summary',
    {
      venueName: scopeLabel,
      venueCount,
      scopeLabel,
      coverage,
      datasetStats: {
        scope: 'Live Gemini Analysed Reviews',
        totalReviews: liveAiStats.totalReviews,
        avgRating: liveAiStats.avgRating,
        positiveCount: liveAiStats.positiveCount,
        negativeCount: liveAiStats.negativeCount,
        neutralCount: liveAiStats.neutralCount,
        positivePct: liveAiStats.positivePct,
        negativePct: liveAiStats.negativePct,
        neutralPct: liveAiStats.neutralPct,
        themeBreakdown: themeBreakdowns.map((t) => ({
          theme: t.theme,
          count: t.count,
          positive: t.positive,
          neutral: t.neutral,
          negative: t.negative,
          avgRating: t.avgRating,
        })),
      },
      fullDatasetStats: {
        scope: 'Full Active Dataset (including unanalysed/failed rows)',
        ...fullDatasetStats,
      },
      batchSummaries: completedBatches.map((b) => ({
        batchNumber: b.batchNumber,
        reviewCount: b.succeededCount ?? b.reviewIds.length,
        executiveSummary: b.executiveSummary ?? '',
        positiveHighlights: b.positiveHighlights ?? [],
        negativeHighlights: b.negativeHighlights ?? [],
        recommendations: b.recommendations ?? [],
      })),
    },
    {
      timeoutMs,
      maxRetries,
      baseRetryDelayMs,
      minRequestIntervalMs,
      maxRequestsPerRun,
      pacer,
      signal,
      fetchImpl,
      sleepImpl,
      nowImpl,
      validatePayload: (payload) => {
        const obj = payload as {
          mode?: string;
          result?: {
            executiveSummary?: unknown;
            positiveHighlights?: unknown;
            negativeHighlights?: unknown;
            recommendations?: unknown;
          };
        };
        if (
          !obj ||
          obj.mode !== 'live' ||
          !obj.result ||
          typeof obj.result.executiveSummary !== 'string' ||
          !obj.result.executiveSummary.trim()
        ) {
          throw new Error('Synthesis endpoint returned invalid summary payload.');
        }

        const toStrList = (v: unknown) =>
          Array.isArray(v)
            ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            : [];

        const rawRecs = Array.isArray(obj.result.recommendations)
          ? obj.result.recommendations
          : [];
        const recommendations = rawRecs
          .map((rec) => {
            if (!rec || typeof rec !== 'object') return null;
            const r = rec as Record<string, unknown>;
            const title = typeof r.title === 'string' ? r.title.trim() : '';
            const detail = typeof r.detail === 'string' ? r.detail.trim() : '';
            const priority: 'High' | 'Medium' = r.priority === 'High' ? 'High' : 'Medium';
            const theme: HospitalityTheme = ALL_THEMES.includes(r.theme as HospitalityTheme)
              ? (r.theme as HospitalityTheme)
              : themeBreakdowns[0]?.theme ?? 'Staff & Service';
            if (!title || !detail) return null;
            return { title, detail, priority, theme };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);

        return {
          mode: 'live' as const,
          result: {
            executiveSummary: obj.result.executiveSummary.trim(),
            positiveHighlights: toStrList(obj.result.positiveHighlights),
            negativeHighlights: toStrList(obj.result.negativeHighlights),
            recommendations,
          },
        };
      },
    }
  );

  if (!synthResult.ok) {
    const mergedPos = Array.from(
      new Set(completedBatches.flatMap((b) => b.positiveHighlights ?? []))
    ).slice(0, 6);
    const mergedNeg = Array.from(
      new Set(completedBatches.flatMap((b) => b.negativeHighlights ?? []))
    ).slice(0, 6);

    return {
      ...baseStatsSummary,
      executiveSummary: `${
        coverage.isComplete
          ? `Processed ${coverage.liveProcessedCount} of ${coverage.totalReviews} reviews across ${scopeLabel} via Live Gemini AI.`
          : `Partial AI analysis across ${scopeLabel}: ${coverage.liveProcessedCount} of ${coverage.totalReviews} reviews analysed by Live Gemini AI (${coverage.failedCount} failed, ${coverage.pendingCount} pending).`
      } Final synthesis failed (${synthResult.error.message}); displaying aggregated batch highlights and computed review metrics.`,
      positiveHighlights:
        mergedPos.length > 0 ? mergedPos : baseStatsSummary.positiveHighlights,
      negativeHighlights:
        mergedNeg.length > 0 ? mergedNeg : baseStatsSummary.negativeHighlights,
      sourceMode: 'partial_live',
      synthesisStatus: 'failed',
      scopeLabel,
      liveAiStats,
      fullDatasetStats,
      coverage,
      batchSummaries: batchRecords,
      lastError: synthResult.error.message,
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    executiveSummary: synthResult.data.result.executiveSummary,
    positiveHighlights:
      synthResult.data.result.positiveHighlights.length > 0
        ? synthResult.data.result.positiveHighlights
        : baseStatsSummary.positiveHighlights,
    negativeHighlights:
      synthResult.data.result.negativeHighlights.length > 0
        ? synthResult.data.result.negativeHighlights
        : baseStatsSummary.negativeHighlights,
    complaints: baseStatsSummary.complaints,
    strengths: baseStatsSummary.strengths,
    recommendations:
      synthResult.data.result.recommendations.length > 0
        ? synthResult.data.result.recommendations
        : baseStatsSummary.recommendations,
    sourceMode: coverage.isComplete ? 'live' : 'partial_live',
    synthesisStatus: 'live',
    scopeLabel,
    liveAiStats,
    fullDatasetStats,
    coverage,
    batchSummaries: batchRecords,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Requests a single personalised draft reply from Gemini with retries and guardrail validation.
 * Never silently substitutes a local template on failure.
 */
export async function generateSingleReviewResponse(
  review: ReviewItem,
  tone: ResponseTone,
  options: {
    timeoutMs?: number;
    maxRetries?: number;
    baseRetryDelayMs?: number;
    minRequestIntervalMs?: number;
    signal?: AbortSignal;
    fetchImpl?: FetchLike;
    sleepImpl?: SleepLike;
    nowImpl?: NowLike;
  } = {}
): Promise<
  | { ok: true; response: string }
  | { ok: false; error: string; code: string; retryable: boolean }
> {
  const sanitizedText = redactPii(review.text, {
    preserveTerms: review.venueName ? [review.venueName] : [],
  }).sanitizedText;

  const pacer: RequestPacerState = { lastRequestStartMs: null, requestsUsed: 0 };

  const result = await fetchJsonWithTimeoutAndRetries<{ mode: string; response: string }>(
    '/api/ai/generate-response',
    {
      reviewText: sanitizedText,
      rating: review.rating,
      sentiment: review.sentiment,
      themes: review.themes,
      tone,
      venueName: review.venueName || 'our restaurant',
    },
    {
      timeoutMs: options.timeoutMs ?? DEFAULT_BATCH_TIMEOUT_MS,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      baseRetryDelayMs: options.baseRetryDelayMs ?? DEFAULT_BASE_RETRY_DELAY_MS,
      minRequestIntervalMs: options.minRequestIntervalMs ?? 0,
      maxRequestsPerRun: DEFAULT_MAX_REQUESTS_PER_RUN,
      pacer,
      signal: options.signal,
      fetchImpl: options.fetchImpl ?? (fetch as unknown as FetchLike),
      sleepImpl: options.sleepImpl ?? defaultSleep,
      nowImpl: options.nowImpl ?? (() => Date.now()),
      validatePayload: (payload) => {
        const obj = payload as { mode?: string; response?: unknown };
        if (
          !obj ||
          obj.mode !== 'live' ||
          typeof obj.response !== 'string' ||
          !obj.response.trim()
        ) {
          throw new Error('AI response generator returned empty or non-live reply.');
        }
        const trimmed = obj.response.trim();
        const guardrail = checkResponseGuardrails(trimmed, sanitizedText);
        if (!guardrail.passed) {
          throw new Error(`AI reply failed safety guardrail: ${guardrail.note}`);
        }
        return { mode: obj.mode, response: trimmed };
      },
    }
  );

  if (!result.ok) {
    return {
      ok: false,
      error: result.error.message,
      code: result.error.code,
      retryable: result.error.retryable,
    };
  }

  return { ok: true, response: result.data.response };
}

/**
 * Explicitly applies local rule-based classification & template replies and labels
 * affected reviews as 'local_rules' (never 'live_ai').
 */
export function applyLocalRuleFallback(
  reviews: ReviewItem[],
  targetIds?: Set<string>
): ReviewItem[] {
  return reviews.map((r) => {
    if (targetIds && !targetIds.has(r.id)) return r;
    const sentiment = classifySentiment(r.text, r.rating);
    const themes = classifyThemes(r.text, r.venueType);
    const tone: ResponseTone =
      r.rating <= 2 ? 'Empathetic' : r.rating >= 4 ? 'Friendly' : 'Professional';
    const aiResponse = generateGroundedResponse({
      text: r.text,
      rating: r.rating,
      sentiment,
      themes,
      tone,
      venueType: r.venueType,
    });
    return {
      ...r,
      sentiment,
      themes,
      aiResponse,
      tone,
      aiStatus: 'local_rules',
      aiError: undefined,
      aiModel: undefined,
    };
  });
}

function hasSuccessfulGeminiSynthesis(analysis?: AIAnalysisSummary | null): boolean {
  if (!analysis) return false;
  if (analysis.synthesisStatus === 'failed' || analysis.synthesisStatus === 'not_run') {
    return false;
  }
  if (analysis.lastError) return false;
  return analysis.sourceMode === 'live' || analysis.sourceMode === 'partial_live';
}

/**
 * Reconciles a persisted batch completion banner against current review coverage
 * (for example after failed/pending items are completed via local rule-based fallback)
 * while preserving historical Gemini batch failure and synthesis failure metadata.
 */
export function reconcileBatchCompletionBanner(
  banner: BatchCompletionSummary | null,
  reviews: ReviewItem[],
  batchRecords: BatchSummaryRecord[] = [],
  persistedAnalysis?: AIAnalysisSummary | null
): BatchCompletionSummary | null {
  if (!banner) return null;

  const coverage = computeAnalysisCoverage(reviews, batchRecords);
  const liveCount = coverage.liveProcessedCount;
  const localCount = coverage.localRulesCount;
  const failedCount = coverage.failedCount;
  const pendingCount = coverage.pendingCount;
  const totalProcessed = liveCount + localCount;
  const totalTarget = coverage.totalReviews > 0 ? coverage.totalReviews : banner.totalTargetReviews;

  const failedBatchesFromRecords = batchRecords.filter(
    (b) => b.status === 'failed' || b.status === 'partial'
  ).length;
  const completedBatchesFromRecords = batchRecords.filter(
    (b) => b.status === 'completed' || b.status === 'partial'
  ).length;

  const historicalFailedReviews = Math.max(
    banner.historicalFailedReviews ?? 0,
    banner.failedReviews,
    failedCount
  );
  const historicalFailedBatches = Math.max(
    banner.historicalFailedBatches ?? 0,
    banner.failedBatches,
    failedBatchesFromRecords
  );
  const completedBatches =
    completedBatchesFromRecords > 0 ? completedBatchesFromRecords : banner.completedBatches;
  const totalBatches = Math.max(
    banner.totalBatches,
    batchRecords.length,
    completedBatches + historicalFailedBatches
  );

  const liveSynthesisSucceeded = hasSuccessfulGeminiSynthesis(persistedAnalysis);
  const synthesisFailed = liveSynthesisSucceeded
    ? false
    : Boolean(
        banner.synthesisFailed ||
          persistedAnalysis?.synthesisStatus === 'failed' ||
          persistedAnalysis?.lastError ||
          historicalFailedBatches > 0 ||
          (liveCount > 0 && liveCount < totalTarget)
      );
  const synthesisError = liveSynthesisSucceeded
    ? undefined
    : banner.synthesisError ?? persistedAnalysis?.lastError;

  let outcome: BatchCompletionSummary['outcome'] = banner.outcome;
  let message = banner.message;

  if (failedCount === 0 && pendingCount === 0 && totalTarget > 0 && liveCount === totalTarget) {
    outcome = 'completed';
    message = `Live Gemini AI analysis completed for all ${liveCount} of ${totalTarget} reviews.`;
  } else if (failedCount === 0 && pendingCount === 0 && liveCount > 0 && localCount > 0) {
    outcome = 'partial';
    message = `Total processing coverage: ${totalProcessed} of ${totalTarget} reviews processed (${liveCount}/${totalTarget} Live Gemini AI + ${localCount}/${totalTarget} local rule-based fallback; 0 failed, 0 pending).`;
  } else if (failedCount === 0 && pendingCount === 0 && liveCount === 0 && localCount > 0) {
    outcome = 'partial';
    message = `Local rule-based processing complete: ${totalProcessed} of ${totalTarget} reviews processed locally (0 Live Gemini AI).`;
  } else if (banner.outcome === 'cancelled') {
    outcome = 'cancelled';
    message = `Analysis cancelled. Preserved ${liveCount} Live Gemini AI reviews; ${pendingCount} remain Pending AI${
      failedCount > 0 ? ` and ${failedCount} Failed AI` : ''
    }.`;
  } else if (liveCount > 0) {
    outcome = 'partial';
    message = `Partial Gemini AI completion: ${liveCount} of ${totalTarget} reviews succeeded, ${failedCount} failed${
      pendingCount > 0 ? `, ${pendingCount} pending` : ''
    }${localCount > 0 ? `, ${localCount} local rule-based` : ''}. Successful results are saved; only failed/pending reviews need retry.`;
  } else {
    outcome = 'failed';
  }

  return {
    ...banner,
    outcome,
    totalTargetReviews: totalTarget,
    succeededReviews: liveCount,
    localRulesReviews: localCount,
    totalProcessedReviews: totalProcessed,
    failedReviews: failedCount,
    pendingReviews: pendingCount,
    completedBatches,
    failedBatches: failedCount === 0 && pendingCount === 0 ? 0 : historicalFailedBatches,
    historicalFailedReviews,
    historicalFailedBatches,
    synthesisFailed,
    synthesisError,
    totalBatches,
    message,
  };
}

/**
 * Builds an explicitly labelled local deterministic summary after rule-based fallback,
 * preserving historical Gemini batch records and synthesis failure context.
 */
export function buildLocalFallbackAnalysisSummary(
  reviews: ReviewItem[],
  existingAnalysis?: AIAnalysisSummary | null,
  batchRecords: BatchSummaryRecord[] = [],
  banner?: BatchCompletionSummary | null
): AIAnalysisSummary {
  const effectiveBatches =
    batchRecords.length > 0 ? batchRecords : existingAnalysis?.batchSummaries ?? [];
  const coverage = computeAnalysisCoverage(reviews, effectiveBatches);
  const { scopeLabel } = resolveDatasetScope(reviews);
  const liveReviews = reviews.filter((r) => r.aiStatus === 'live_ai');
  const deterministic = buildDeterministicAnalysis(reviews);
  const hasImported = reviews.some((r) => !r.isDemoData);

  const hasPriorFailure =
    Boolean(existingAnalysis?.lastError) ||
    existingAnalysis?.synthesisStatus === 'failed' ||
    effectiveBatches.some((b) => b.status === 'failed' || b.status === 'partial') ||
    Boolean(banner && ((banner.historicalFailedBatches ?? banner.failedBatches) > 0 || banner.synthesisFailed));

  const preservedError =
    existingAnalysis?.lastError ??
    banner?.synthesisError ??
    (hasPriorFailure
      ? 'Final Gemini summary synthesis did not complete; displaying locally generated summary from computed review metrics.'
      : undefined);

  return {
    ...deterministic,
    sourceMode: hasImported ? 'local_fallback' : 'demo',
    synthesisStatus: hasPriorFailure ? 'failed' : 'not_run',
    scopeLabel,
    liveAiStats: toDatasetNumericalStats(liveReviews),
    fullDatasetStats: toDatasetNumericalStats(reviews),
    coverage,
    batchSummaries: effectiveBatches,
    lastError: preservedError,
    updatedAt: new Date().toISOString(),
  };
}
