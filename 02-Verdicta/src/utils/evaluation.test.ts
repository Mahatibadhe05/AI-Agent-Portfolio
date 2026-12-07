import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveEvalAnnotation, ReviewItem } from '../types/review';
import {
  buildLiveEvaluationCsv,
  createEmptyManualAssessment,
  runEvaluationSuite,
  runLiveEvaluationComparison,
  selectReproducibleLiveEvalSample,
} from './evaluation';

function makeMixedDataset(): ReviewItem[] {
  const items: ReviewItem[] = [];
  for (let i = 1; i <= 100; i++) {
    const rating = ((i - 1) % 5) + 1;
    const isComplex = i % 3 === 0;
    const isMedium = i % 3 === 1;
    const text = isComplex
      ? `Review ${i}: The biryani and ambience were enjoyable, however we waited 35 minutes for starters and pricing felt slightly steep compared to portion size in the dining room.`
      : isMedium
      ? `Review ${i}: Friendly server and fresh food served at a clean table during dinner service.`
      : `Review ${i}: Good food and quick service.`;

    items.push({
      id: `R${String(i).padStart(3, '0')}__${i - 1}`,
      originalReviewId: `R${String(i).padStart(3, '0')}`,
      sourceRow: 1000 + i,
      venueId: 'imported:venue',
      venueName: 'Test Venue',
      venueType: 'restaurant',
      source: 'Zomato',
      reviewerLabel: 'Anonymous Guest',
      rating,
      date: '2026-12-01',
      text,
      sentiment: rating >= 4 ? 'Positive' : rating <= 2 ? 'Negative' : 'Neutral',
      themes: isComplex ? ['Food Quality', 'Waiting Time', 'Pricing & Value for Money'] : ['Food Quality', 'Staff & Service'],
      aiResponse: `Thank you for sharing feedback on Review ${i}. We appreciate your visit and comments on our service.`,
      editedResponse: 'HUMAN EDITED RESPONSE THAT SHOULD NOT BE EVALUATED AS ORIGINAL AI',
      tone: 'Professional',
      approvalStatus: 'pending',
      isDemoData: false,
      // 80 live_ai, 20 failed_ai/local_rules
      aiStatus: i <= 80 ? 'live_ai' : i <= 90 ? 'failed_ai' : 'local_rules',
    });
  }
  return items;
}

test('rule-based benchmark explicitly identifies local heuristic prediction source', () => {
  const report = runEvaluationSuite(makeMixedDataset());
  assert.ok(report.predictionSource.includes('Local Rule-Based Engine'));
  assert.equal(report.totalCases, 24);
});

test('reproducible sampler picks 25 unique live_ai reviews across ratings/complexities independent of AI predictions', () => {
  const dataset = makeMixedDataset();
  const sampleA = selectReproducibleLiveEvalSample(dataset, 25);

  assert.equal(sampleA.length, 25);
  assert.equal(new Set(sampleA.map((r) => r.id)).size, 25);
  assert.ok(sampleA.every((r) => r.aiStatus === 'live_ai'));

  // Covers all 5 star ratings
  const ratingsCovered = new Set(sampleA.map((r) => r.rating));
  assert.equal(ratingsCovered.size, 5);

  // Changing AI predictions must NOT change the selected sample
  const mutatedDataset = dataset.map((r) => ({
    ...r,
    sentiment: 'Negative' as const,
    themes: ['Ambience' as const],
    aiResponse: 'Changed response',
  }));
  const sampleB = selectReproducibleLiveEvalSample(mutatedDataset, 25);
  assert.deepEqual(
    sampleA.map((r) => r.id),
    sampleB.map((r) => r.id)
  );
});

test('live evaluation comparison hides unlocked items, distinguishes incomplete vs complete, and uses original aiResponse', () => {
  const dataset = makeMixedDataset();
  const sample = selectReproducibleLiveEvalSample(dataset, 25);

  const annotations: Record<string, LiveEvalAnnotation> = {};
  // Annotate first 2: #0 locked (match), #1 unlocked (must be ignored!)
  annotations[sample[0].id] = {
    reviewId: sample[0].id,
    expectedSentiment: sample[0].sentiment,
    expectedThemes: [...sample[0].themes],
    locked: true,
    lockedAt: '2026-12-04T14:00:00Z',
    manualAssessment: {
      ...createEmptyManualAssessment(),
      relevance: 'pass',
      politeness: 'pass',
      factualGrounding: 'pass',
      noUnauthorisedPromises: 'pass',
    },
  };
  annotations[sample[1].id] = {
    reviewId: sample[1].id,
    expectedSentiment: sample[1].sentiment,
    expectedThemes: [...sample[1].themes],
    locked: false,
    manualAssessment: createEmptyManualAssessment(),
  };

  const partialReport = runLiveEvaluationComparison(sample, annotations);
  assert.equal(partialReport.totalSampled, 25);
  assert.equal(partialReport.lockedCount, 1);
  assert.equal(partialReport.unlockedCount, 24);
  assert.equal(partialReport.isComplete, false);
  assert.equal(partialReport.results.length, 1);
  assert.equal(partialReport.results[0].originalAiResponse, sample[0].aiResponse);
  assert.ok(!partialReport.results[0].originalAiResponse.includes('HUMAN EDITED'));

  // CSV export hides unlocked AI predictions
  const csv = buildLiveEvaluationCsv(sample, annotations);
  assert.ok(csv.includes('HIDDEN_UNTIL_LOCKED'));
  assert.ok(csv.includes('Incomplete: 1/25 locked'));

  // Lock all 25 (with 1 intentional mismatch on #2)
  for (let i = 1; i < sample.length; i++) {
    const r = sample[i];
    annotations[r.id] = {
      reviewId: r.id,
      expectedSentiment: i === 2 ? (r.sentiment === 'Positive' ? 'Negative' : 'Positive') : r.sentiment,
      expectedThemes: i === 2 ? ['Cleanliness & Hygiene'] : [...r.themes],
      locked: true,
      lockedAt: '2026-12-04T14:05:00Z',
      manualAssessment: {
        ...createEmptyManualAssessment(),
        relevance: 'pass',
        politeness: 'pass',
        factualGrounding: 'pass',
        noUnauthorisedPromises: 'pass',
      },
    };
  }

  const fullReport = runLiveEvaluationComparison(sample, annotations);
  assert.equal(fullReport.isComplete, true);
  assert.equal(fullReport.lockedCount, 25);
  assert.equal(fullReport.sentimentCorrectCount, 24);
  assert.equal(fullReport.sentimentAccuracy, 96);
  assert.equal(fullReport.themeExactMatchCount, 24);
  assert.equal(fullReport.errorBreakdown.length, 1);
  assert.equal(fullReport.responseGuardrailPassRate, 100);
});
