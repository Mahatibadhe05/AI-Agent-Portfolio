import test from 'node:test';
import assert from 'node:assert/strict';
import { ReviewItem } from '../types/review';
import {
  applyLocalRuleFallback,
  buildLocalFallbackAnalysisSummary,
  FetchLike,
  generateSingleReviewResponse,
  parseRetryAfterMs,
  reconcileBatchCompletionBanner,
  resolveDatasetScope,
  runBatchReviewAnalysis,
  synthesizeDatasetSummary,
} from './aiPipeline';

function makeSyntheticReviews(count: number): ReviewItem[] {
  return Array.from({ length: count }, (_, idx) => {
    const num = idx + 1;
    const rating = (idx % 5) + 1;
    return {
      id: `ZOM-${num}`,
      originalReviewId: `ZOM-${num}`,
      venueId: 'imported:test-bistro',
      venueName: 'Test Bistro',
      venueType: 'restaurant',
      source: 'Zomato',
      reviewerLabel: 'Anonymous Guest',
      rating,
      date: '2026-11-20',
      text: `Review #${num}: Fresh biryani and friendly staff, wait time was ${5 + (idx % 30)} minutes. Contact user${num}@example.com`,
      sentiment: 'Neutral',
      themes: ['Staff & Service'],
      aiResponse: '',
      tone: 'Professional',
      approvalStatus: 'pending',
      isDemoData: false,
      aiStatus: 'pending_ai',
    };
  });
}

function makeHeaders(map: Record<string, string> = {}) {
  const lower = Object.fromEntries(
    Object.entries(map).map(([k, v]) => [k.toLowerCase(), v])
  );
  return {
    get(name: string) {
      return lower[name.toLowerCase()] ?? null;
    },
  };
}

test('processes 100 reviews in 10 sequential batches with exact ID mapping, PII redaction, and synthesis', async () => {
  const input = makeSyntheticReviews(100);
  const requests: Array<{ url: string; body: Record<string, unknown> }> = [];
  const progressSnapshots: Array<{ processed: number; total: number; completedBatches: number }> = [];

  const mockFetch: FetchLike = async (url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    requests.push({ url, body });

    if (url === '/api/ai/analyze-reviews') {
      const batch = body.reviews as Array<{ id: string; text: string; rating: number }>;
      assert.ok(batch.length <= 10 && batch.length > 0);
      // Verify PII redacted before API call
      for (const r of batch) {
        assert.ok(!r.text.includes('@example.com'));
        assert.ok(r.text.includes('[EMAIL_REDACTED]'));
      }

      return {
        ok: true,
        status: 200,
        headers: makeHeaders(),
        json: async () => ({
          mode: 'live',
          result: {
            executiveSummary: `Batch summary for ${batch[0].id}..${batch[batch.length - 1].id}`,
            positiveHighlights: ['Fresh biryani'],
            negativeHighlights: ['Occasional waiting time'],
            recommendations: ['Monitor kitchen pass times'],
            items: batch.map((r) => ({
              id: r.id,
              sentiment: r.rating >= 4 ? 'Positive' : r.rating <= 2 ? 'Negative' : 'Neutral',
              themes: ['Food Quality', 'Staff & Service', 'Waiting Time'],
              suggestedResponse: `Thank you for reviewing Test Bistro (${r.id}). We appreciate your feedback on our biryani and service.`,
            })),
          },
        }),
      };
    }

    if (url === '/api/ai/synthesize-summary') {
      const batches = body.batchSummaries as unknown[];
      assert.equal(batches.length, 10);
      return {
        ok: true,
        status: 200,
        headers: makeHeaders(),
        json: async () => ({
          mode: 'live',
          result: {
            executiveSummary: 'Combined executive summary across all 100 reviews.',
            positiveHighlights: ['Consistent praise for fresh biryani'],
            negativeHighlights: ['Wait times during busy periods'],
            recommendations: [
              {
                title: 'Streamline peak-hour pacing',
                detail: 'Stagger seating during peak dinner service.',
                priority: 'High',
                theme: 'Waiting Time',
              },
            ],
          },
        }),
      };
    }

    throw new Error(`Unexpected URL: ${url}`);
  };

  const batchRun = await runBatchReviewAnalysis(input, {
    minRequestIntervalMs: 0,
    fetchImpl: mockFetch,
    sleepImpl: async () => {},
    onBatchComplete: (_reviews, _rec, prog) => {
      progressSnapshots.push({
        processed: prog.processedReviews,
        total: prog.totalTargetReviews,
        completedBatches: prog.completedBatches,
      });
    },
  });

  assert.equal(batchRun.cancelled, false);
  assert.equal(batchRun.batchRecords.length, 10);
  assert.equal(requests.filter((r) => r.url === '/api/ai/analyze-reviews').length, 10);
  assert.equal(progressSnapshots.length, 10);
  assert.deepEqual(progressSnapshots[0], { processed: 10, total: 100, completedBatches: 1 });
  assert.deepEqual(progressSnapshots[9], { processed: 100, total: 100, completedBatches: 10 });

  for (let i = 0; i < 100; i++) {
    const rev = batchRun.reviews[i];
    assert.equal(rev.id, `ZOM-${i + 1}`);
    assert.equal(rev.aiStatus, 'live_ai');
    assert.equal(rev.approvalStatus, 'pending');
    assert.deepEqual(rev.themes, ['Food Quality', 'Staff & Service', 'Waiting Time']);
    assert.ok(rev.aiResponse.includes(`ZOM-${i + 1}`));
  }

  // Re-running without forceReanalyze should make 0 duplicate API calls
  const secondRun = await runBatchReviewAnalysis(batchRun.reviews, {
    minRequestIntervalMs: 0,
    fetchImpl: mockFetch,
    sleepImpl: async () => {},
  });
  assert.equal(secondRun.batchRecords.length, 0);
  assert.equal(requests.filter((r) => r.url === '/api/ai/analyze-reviews').length, 10);

  // Synthesis combines all 10 batch summaries
  const summary = await synthesizeDatasetSummary(batchRun.reviews, batchRun.batchRecords, {
    minRequestIntervalMs: 0,
    fetchImpl: mockFetch,
    sleepImpl: async () => {},
  });
  assert.equal(summary.sourceMode, 'live');
  assert.equal(summary.coverage?.isComplete, true);
  assert.equal(summary.coverage?.liveProcessedCount, 100);
  assert.equal(summary.executiveSummary, 'Combined executive summary across all 100 reviews.');
});

test('retries transient 429 with Retry-After and 503 with exponential backoff, but does not retry 401', async () => {
  assert.equal(parseRetryAfterMs('3'), 3000);
  assert.equal(parseRetryAfterMs(null), null);

  const sleepCalls: number[] = [];
  let attempt = 0;
  const reviews = makeSyntheticReviews(5);

  const retryFetch: FetchLike = async () => {
    attempt++;
    if (attempt === 1) {
      return {
        ok: false,
        status: 429,
        headers: makeHeaders({ 'Retry-After': '4' }),
        json: async () => ({
          error: 'Rate limit reached',
          code: 'AI_RATE_LIMITED',
          retryable: true,
        }),
      };
    }
    if (attempt === 2) {
      return {
        ok: false,
        status: 503,
        headers: makeHeaders(),
        json: async () => ({
          error: 'Temporary outage',
          code: 'AI_TRANSIENT_ERROR',
          retryable: true,
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      headers: makeHeaders(),
      json: async () => ({
        mode: 'live',
        result: {
          executiveSummary: 'Recovered after retries',
          positiveHighlights: ['Good'],
          negativeHighlights: [],
          recommendations: ['Keep it up'],
          items: reviews.map((r) => ({
            id: r.id,
            sentiment: 'Positive',
            themes: ['Food Quality'],
            suggestedResponse: `Thank you for your feedback on Test Bistro (${r.id}).`,
          })),
        },
      }),
    };
  };

  const res = await runBatchReviewAnalysis(reviews, {
    maxRetries: 2,
    baseRetryDelayMs: 500,
    minRequestIntervalMs: 0,
    fetchImpl: retryFetch,
    sleepImpl: async (ms) => {
      sleepCalls.push(ms);
    },
  });

  assert.equal(attempt, 3);
  assert.deepEqual(sleepCalls, [4000, 1000]); // Retry-After 4s, then 500 * 2^1 = 1000ms
  assert.equal(res.reviews.every((r) => r.aiStatus === 'live_ai'), true);

  // Permanent 401 should stop on first attempt without retrying
  let authAttempts = 0;
  const authFailFetch: FetchLike = async () => {
    authAttempts++;
    return {
      ok: false,
      status: 401,
      headers: makeHeaders(),
      json: async () => ({
        error: 'Invalid API key',
        code: 'AI_AUTH_ERROR',
        retryable: false,
      }),
    };
  };

  const authRes = await runBatchReviewAnalysis(makeSyntheticReviews(20), {
    maxRetries: 2,
    minRequestIntervalMs: 0,
    fetchImpl: authFailFetch,
    sleepImpl: async () => {},
  });

  assert.equal(authAttempts, 1);
  assert.equal(authRes.permanentErrorCode, 'AI_AUTH_ERROR');
  assert.equal(authRes.reviews.every((r) => r.aiStatus === 'failed_ai'), true);
});

test('supports partial failures, retrying only failed batches, and partial summary labelling', async () => {
  const input = makeSyntheticReviews(25); // 3 batches: 10, 10, 5
  let callCount = 0;

  const partialFetch: FetchLike = async (url, init) => {
    if (url === '/api/ai/synthesize-summary') {
      return {
        ok: true,
        status: 200,
        headers: makeHeaders(),
        json: async () => ({
          mode: 'live',
          result: {
            executiveSummary: 'Partial synthesis for 15 of 25 reviews.',
            positiveHighlights: ['Good biryani'],
            negativeHighlights: ['Slow wait'],
            recommendations: [
              {
                title: 'Address wait times',
                detail: 'Add host support.',
                priority: 'High',
                theme: 'Waiting Time',
              },
            ],
          },
        }),
      };
    }

    callCount++;
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      reviews: Array<{ id: string }>;
    };

    // Fail batch 2 (ZOM-11..ZOM-20) on initial run
    if (body.reviews[0].id === 'ZOM-11' && callCount <= 4) {
      return {
        ok: false,
        status: 502,
        headers: makeHeaders(),
        json: async () => ({
          error: 'Upstream timeout',
          code: 'AI_TRANSIENT_ERROR',
          retryable: true,
        }),
      };
    }

    return {
      ok: true,
      status: 200,
      headers: makeHeaders(),
      json: async () => ({
        mode: 'live',
        result: {
          executiveSummary: 'Batch ok',
          positiveHighlights: ['Good'],
          negativeHighlights: [],
          recommendations: ['Keep going'],
          items: body.reviews.map((r) => ({
            id: r.id,
            sentiment: 'Positive',
            themes: ['Food Quality'],
            suggestedResponse: `Thank you for visiting Test Bistro (${r.id}). We appreciate your review.`,
          })),
        },
      }),
    };
  };

  const firstRun = await runBatchReviewAnalysis(input, {
    maxRetries: 1, // batch 2 tries twice, fails
    baseRetryDelayMs: 1,
    minRequestIntervalMs: 0,
    fetchImpl: partialFetch,
    sleepImpl: async () => {},
  });

  assert.equal(firstRun.batchRecords[0].status, 'completed');
  assert.equal(firstRun.batchRecords[1].status, 'failed');
  assert.equal(firstRun.batchRecords[2].status, 'completed');
  assert.equal(firstRun.reviews.filter((r) => r.aiStatus === 'live_ai').length, 15);
  assert.equal(firstRun.reviews.filter((r) => r.aiStatus === 'failed_ai').length, 10);

  const partialSummary = await synthesizeDatasetSummary(firstRun.reviews, firstRun.batchRecords, {
    minRequestIntervalMs: 0,
    fetchImpl: partialFetch,
    sleepImpl: async () => {},
  });
  assert.equal(partialSummary.sourceMode, 'partial_live');
  assert.equal(partialSummary.coverage?.isComplete, false);
  assert.equal(partialSummary.coverage?.liveProcessedCount, 15);
  assert.equal(partialSummary.coverage?.failedCount, 10);

  // Retry failed batches only -> should send ONLY 1 request for the 10 failed reviews
  const callsBeforeRetry = callCount;
  const retryRun = await runBatchReviewAnalysis(firstRun.reviews, {
    maxRetries: 0,
    minRequestIntervalMs: 0,
    fetchImpl: partialFetch,
    sleepImpl: async () => {},
  });

  assert.equal(callCount - callsBeforeRetry, 1);
  assert.equal(retryRun.batchRecords.length, 1);
  assert.equal(retryRun.batchRecords[0].reviewIds.length, 10);
  assert.equal(retryRun.batchRecords[0].reviewIds[0], 'ZOM-11');
  assert.equal(retryRun.reviews.filter((r) => r.aiStatus === 'live_ai').length, 25);
});

test('cancellation stops subsequent batches without losing completed results', async () => {
  const input = makeSyntheticReviews(20);
  const controller = new AbortController();

  const cancelFetch: FetchLike = async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      reviews: Array<{ id: string }>;
    };
    // Abort right after batch 1 resolves
    setTimeout(() => controller.abort(), 0);
    return {
      ok: true,
      status: 200,
      headers: makeHeaders(),
      json: async () => ({
        mode: 'live',
        result: {
          executiveSummary: 'Batch 1 done',
          positiveHighlights: ['Good'],
          negativeHighlights: [],
          recommendations: ['Maintain'],
          items: body.reviews.map((r) => ({
            id: r.id,
            sentiment: 'Positive',
            themes: ['Food Quality'],
            suggestedResponse: `Thank you for visiting Test Bistro (${r.id}). We value your review.`,
          })),
        },
      }),
    };
  };

  const res = await runBatchReviewAnalysis(input, {
    minRequestIntervalMs: 0,
    signal: controller.signal,
    fetchImpl: cancelFetch,
    sleepImpl: async () => {},
    onBatchComplete: () => {
      controller.abort();
    },
  });

  assert.equal(res.cancelled, true);
  assert.equal(res.batchRecords[0].status, 'completed');
  assert.equal(res.batchRecords[1].status, 'cancelled');
  assert.equal(res.reviews.slice(0, 10).every((r) => r.aiStatus === 'live_ai'), true);
  assert.equal(res.reviews.slice(10).every((r) => r.aiStatus === 'pending_ai'), true);
});

test('single response generator reports API failures without silent fallback and explicit local fallback labels local_rules', async () => {
  const [sample] = makeSyntheticReviews(1);

  const failingFetch: FetchLike = async () => ({
    ok: false,
    status: 503,
    headers: makeHeaders(),
    json: async () => ({
      error: 'API key missing',
      code: 'AI_NOT_CONFIGURED',
      retryable: false,
    }),
  });

  const failed = await generateSingleReviewResponse(sample, 'Professional', {
    fetchImpl: failingFetch,
    sleepImpl: async () => {},
  });
  assert.equal(failed.ok, false);
  if (!failed.ok) {
    assert.equal(failed.code, 'AI_NOT_CONFIGURED');
  }

  const localUpdated = applyLocalRuleFallback([sample]);
  assert.equal(localUpdated[0].aiStatus, 'local_rules');
  assert.ok(localUpdated[0].aiResponse.length > 20);
});

test('partial batch recovery preserves 9 valid reviews when 1 review fails guardrails and retries only that 1 review', async () => {
  const input = makeSyntheticReviews(10);
  const requestedBatchIds: string[][] = [];

  const partialItemFetch: FetchLike = async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      reviews: Array<{ id: string }>;
    };
    requestedBatchIds.push(body.reviews.map((r) => r.id));

    return {
      ok: true,
      status: 200,
      headers: makeHeaders(),
      json: async () => ({
        mode: 'live',
        result: {
          executiveSummary: 'Batch analysed',
          positiveHighlights: ['Fresh biryani'],
          negativeHighlights: [],
          recommendations: ['Keep quality high'],
          items: body.reviews.map((r) => ({
            id: r.id,
            sentiment: 'Positive',
            themes: ['Food Quality'],
            // On first pass, ZOM-7 triggers guardrail by offering a refund
            suggestedResponse:
              r.id === 'ZOM-7' && requestedBatchIds.length === 1
                ? 'We are sorry and will issue a full refund immediately.'
                : `Thank you for reviewing Test Bistro (${r.id}). We appreciate your visit.`,
          })),
        },
      }),
    };
  };

  const firstRun = await runBatchReviewAnalysis(input, {
    minRequestIntervalMs: 0,
    fetchImpl: partialItemFetch,
    sleepImpl: async () => {},
  });

  assert.equal(firstRun.batchRecords[0].status, 'partial');
  assert.equal(firstRun.batchRecords[0].succeededCount, 9);
  assert.deepEqual(firstRun.batchRecords[0].failedReviewIds, ['ZOM-7']);
  assert.equal(firstRun.reviews.filter((r) => r.aiStatus === 'live_ai').length, 9);
  assert.equal(firstRun.reviews.find((r) => r.id === 'ZOM-7')?.aiStatus, 'failed_ai');

  // Retry only the failed individual review
  const retryRun = await runBatchReviewAnalysis(firstRun.reviews, {
    minRequestIntervalMs: 0,
    fetchImpl: partialItemFetch,
    sleepImpl: async () => {},
  });

  assert.equal(requestedBatchIds.length, 2);
  assert.deepEqual(requestedBatchIds[1], ['ZOM-7']);
  assert.equal(retryRun.reviews.filter((r) => r.aiStatus === 'live_ai').length, 10);
});

test('multi-restaurant dataset never attributes summary to first restaurant and enforces RPM pacing & per-run request cap', async () => {
  const multiVenueReviews: ReviewItem[] = [
    { ...makeSyntheticReviews(1)[0], id: 'R1', venueId: 'imported:gal-punjab-di', venueName: 'Gal Punjab Di' },
    { ...makeSyntheticReviews(1)[0], id: 'R2', venueId: 'imported:flechazo', venueName: 'Flechazo' },
    { ...makeSyntheticReviews(1)[0], id: 'R3', venueId: 'imported:faasos', venueName: 'Faasos' },
  ];

  const scope = resolveDatasetScope(multiVenueReviews);
  assert.equal(scope.venueCount, 3);
  assert.ok(scope.scopeLabel.includes('Multi-Restaurant'));
  assert.ok(!scope.scopeLabel.includes('Gal Punjab Di'));

  let synthPayload: Record<string, unknown> | null = null;
  let nowClock = 100_000;
  const sleepDurations: number[] = [];

  const pacedFetch: FetchLike = async (url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    if (url === '/api/ai/synthesize-summary') {
      synthPayload = body;
      return {
        ok: true,
        status: 200,
        headers: makeHeaders(),
        json: async () => ({
          mode: 'live',
          result: {
            executiveSummary: 'Multi-restaurant summary across 3 restaurants.',
            positiveHighlights: ['Guests praised food quality'],
            negativeHighlights: ['Reviewers reported waiting times'],
            recommendations: [
              {
                title: 'Balance peak service pacing',
                detail: 'Stagger seating at busy dining hours.',
                priority: 'High',
                theme: 'Waiting Time',
              },
            ],
          },
        }),
      };
    }

    const items = (body.reviews as Array<{ id: string }>).map((r) => ({
      id: r.id,
      sentiment: 'Positive',
      themes: ['Food Quality'],
      suggestedResponse: `Thank you for sharing feedback (${r.id}). We appreciate your visit.`,
    }));

    return {
      ok: true,
      status: 200,
      headers: makeHeaders(),
      json: async () => ({
        mode: 'live',
        result: {
          executiveSummary: 'Batch ok',
          positiveHighlights: ['Good'],
          negativeHighlights: [],
          recommendations: ['Maintain'],
          items,
        },
      }),
    };
  };

  // Run 15 reviews in batches of 10 (2 requests) with 12,500ms pacing
  const fifteenMulti = Array.from({ length: 15 }, (_, idx) => ({
    ...multiVenueReviews[idx % 3],
    id: `M-${idx + 1}`,
  }));

  const runRes = await runBatchReviewAnalysis(fifteenMulti, {
    minRequestIntervalMs: 12_500,
    maxRequestsPerRun: 5,
    fetchImpl: pacedFetch,
    nowImpl: () => nowClock,
    sleepImpl: async (ms) => {
      sleepDurations.push(ms);
      nowClock += ms;
    },
  });

  assert.equal(runRes.requestsUsed, 2);
  assert.deepEqual(sleepDurations, [12_500]);

  const summary = await synthesizeDatasetSummary(runRes.reviews, runRes.batchRecords, {
    minRequestIntervalMs: 0,
    fetchImpl: pacedFetch,
    sleepImpl: async () => {},
  });

  assert.ok(synthPayload);
  assert.equal((synthPayload as Record<string, unknown>).venueCount, 3);
  assert.ok(String((synthPayload as Record<string, unknown>).scopeLabel).includes('Multi-Restaurant'));
  assert.equal(summary.liveAiStats?.totalReviews, 15);
  assert.equal(summary.fullDatasetStats?.totalReviews, 15);

  // Verify per-run request cap stops before exceeding daily quota budget
  const thirtyReviews = Array.from({ length: 30 }, (_, idx) => ({
    ...multiVenueReviews[idx % 3],
    id: `CAP-${idx + 1}`,
  }));
  const cappedRes = await runBatchReviewAnalysis(thirtyReviews, {
    minRequestIntervalMs: 0,
    maxRequestsPerRun: 2,
    fetchImpl: pacedFetch,
    sleepImpl: async () => {},
  });
  assert.equal(cappedRes.quotaBudgetReached, true);
  assert.equal(cappedRes.requestsUsed, 2);
  assert.equal(cappedRes.reviews.filter((r) => r.aiStatus === 'live_ai').length, 20);
  assert.equal(cappedRes.reviews.filter((r) => r.aiStatus === 'pending_ai').length, 10);
});

test('reconciles stale partial batch banner after local rule-based fallback completes remaining 10 reviews without hiding historical failures', () => {
  const reviews = makeSyntheticReviews(100).map((r, idx) =>
    idx < 90
      ? { ...r, aiStatus: 'live_ai' as const, aiModel: 'gemini-4-hydrogen' }
      : { ...r, aiStatus: 'local_rules' as const }
  );

  const staleBanner = {
    outcome: 'partial' as const,
    totalTargetReviews: 100,
    succeededReviews: 90,
    failedReviews: 10,
    pendingReviews: 0,
    completedBatches: 9,
    failedBatches: 1,
    totalBatches: 10,
    requestsUsed: 15,
    message:
      'Partial Gemini AI completion: 90 of 100 reviews succeeded, 10 failed. Successful results are saved; only failed/pending reviews need retry.',
    timestamp: '2026-12-04T10:00:00.000Z',
  };

  const reconciled = reconcileBatchCompletionBanner(staleBanner, reviews, [], null);
  assert.ok(reconciled);
  assert.equal(reconciled.outcome, 'partial');
  assert.equal(reconciled.succeededReviews, 90);
  assert.equal(reconciled.localRulesReviews, 10);
  assert.equal(reconciled.totalProcessedReviews, 100);
  assert.equal(reconciled.failedReviews, 0);
  assert.equal(reconciled.pendingReviews, 0);
  assert.equal(reconciled.failedBatches, 0);
  assert.equal(reconciled.historicalFailedReviews, 10);
  assert.equal(reconciled.historicalFailedBatches, 1);
  assert.equal(reconciled.completedBatches, 9);
  assert.equal(reconciled.totalBatches, 10);
  assert.equal(reconciled.synthesisFailed, true);
  assert.ok(reconciled.message.includes('100 of 100 reviews processed'));
  assert.ok(reconciled.message.includes('90/100 Live Gemini AI'));
  assert.ok(reconciled.message.includes('10/100 local rule-based fallback'));
  assert.ok(!reconciled.message.includes('10 failed'));

  const batch10FailedRecords = Array.from({ length: 10 }, (_, idx) => ({
    batchIndex: idx,
    batchNumber: idx + 1,
    reviewIds: reviews.slice(idx * 10, (idx + 1) * 10).map((r) => r.id),
    succeededCount: idx < 9 ? 10 : 0,
    status: (idx < 9 ? 'completed' : 'failed') as 'completed' | 'failed',
    error: idx === 9 ? '503 UNAVAILABLE' : undefined,
    errorCode: idx === 9 ? 'AI_TRANSIENT_ERROR' : undefined,
    attempts: idx === 9 ? 3 : 1,
  }));

  const fallbackSummary = buildLocalFallbackAnalysisSummary(
    reviews,
    {
      executiveSummary: 'Partial summary',
      positiveHighlights: [],
      negativeHighlights: [],
      complaints: [],
      strengths: [],
      recommendations: [],
      sourceMode: 'partial_live',
      synthesisStatus: 'failed',
      lastError: 'Gemini API rate limit reached. Retrying with backoff.',
    },
    batch10FailedRecords,
    reconciled
  );

  assert.equal(fallbackSummary.sourceMode, 'local_fallback');
  assert.equal(fallbackSummary.synthesisStatus, 'failed');
  assert.equal(
    fallbackSummary.lastError,
    'Gemini API rate limit reached. Retrying with backoff.'
  );
  assert.equal(fallbackSummary.batchSummaries?.length, 10);
  assert.equal(fallbackSummary.batchSummaries?.[9].status, 'failed');
  assert.equal(fallbackSummary.liveAiStats?.totalReviews, 90);
  assert.equal(fallbackSummary.fullDatasetStats?.totalReviews, 100);
});
