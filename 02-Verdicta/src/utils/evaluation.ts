import {
  HospitalityTheme,
  LiveEvalAnnotation,
  LiveEvalManualAssessment,
  ReviewItem,
  Sentiment,
  VenueType,
} from '../types/review';
import { ALL_THEMES, classifySentiment, classifyThemes } from './analytics';
import { generateGroundedResponse } from './responseGenerator';

export interface EvaluationTestCase {
  id: string;
  venueType: VenueType;
  rating: number;
  text: string;
  expectedSentiment: Sentiment;
  expectedThemes: HospitalityTheme[];
}

export interface EvaluatedCaseResult extends EvaluationTestCase {
  actualSentiment: Sentiment;
  actualThemes: HospitalityTheme[];
  sentimentCorrect: boolean;
  themeExactMatch: boolean;
  themeF1: number;
  generatedResponse: string;
  responsePassesGuardrails: boolean;
  guardrailNote: string;
  errorCategory?: string;
}

export const EVALUATION_BENCHMARK: EvaluationTestCase[] = [
  {
    id: 'TC-01',
    venueType: 'restaurant',
    rating: 5,
    text: 'Great food and friendly staff! The ambience was also very nice. Will visit again.',
    expectedSentiment: 'Positive',
    expectedThemes: ['Food Quality', 'Staff & Service', 'Ambience'],
  },
  {
    id: 'TC-02',
    venueType: 'restaurant',
    rating: 3,
    text: 'The food was good, but the service was a bit slow during peak hours.',
    expectedSentiment: 'Neutral',
    expectedThemes: ['Food Quality', 'Staff & Service', 'Waiting Time'],
  },
  {
    id: 'TC-03',
    venueType: 'hotel',
    rating: 5,
    text: 'Spotless rooms, comfortable bed, and welcoming reception team.',
    expectedSentiment: 'Positive',
    expectedThemes: ['Staff & Service', 'Cleanliness & Hygiene', 'Room Quality & Amenities'],
  },
  {
    id: 'TC-04',
    venueType: 'hotel',
    rating: 2,
    text: 'The bathroom had stained towels and the Wi-Fi barely worked in our room.',
    expectedSentiment: 'Negative',
    expectedThemes: ['Cleanliness & Hygiene', 'Room Quality & Amenities'],
  },
  {
    id: 'TC-05',
    venueType: 'restaurant',
    rating: 1,
    text: 'Waited 45 minutes for cold pasta and the bill felt overpriced for the portion.',
    expectedSentiment: 'Negative',
    expectedThemes: ['Food Quality', 'Pricing & Value for Money', 'Waiting Time'],
  },
  {
    id: 'TC-06',
    venueType: 'restaurant',
    rating: 4,
    text: 'Warm lighting, relaxing music, and freshly brewed coffee at a reasonable price.',
    expectedSentiment: 'Positive',
    expectedThemes: ['Food Quality', 'Ambience', 'Pricing & Value for Money'],
  },
  {
    id: 'TC-07',
    venueType: 'hotel',
    rating: 3,
    text: 'Location and room amenities are convenient, though housekeeping missed replacing our towels.',
    expectedSentiment: 'Neutral',
    expectedThemes: ['Staff & Service', 'Room Quality & Amenities'],
  },
  {
    id: 'TC-08',
    venueType: 'restaurant',
    rating: 2,
    text: 'The decor looked lovely, yet our server ignored our table for twenty minutes.',
    expectedSentiment: 'Negative',
    expectedThemes: ['Staff & Service', 'Ambience', 'Waiting Time'],
  },
  {
    id: 'TC-09',
    venueType: 'hotel',
    rating: 5,
    text: 'Immaculate lobby, prompt check-in, and the breakfast buffet was fresh and varied.',
    expectedSentiment: 'Positive',
    expectedThemes: ['Food Quality', 'Cleanliness & Hygiene', 'Waiting Time'],
  },
  {
    id: 'TC-10',
    venueType: 'restaurant',
    rating: 4,
    text: 'Loved the wood-fired dishes and attentive waiter, even though the dining room was a bit loud.',
    expectedSentiment: 'Positive',
    expectedThemes: ['Food Quality', 'Staff & Service', 'Ambience'],
  },
  {
    id: 'TC-11',
    venueType: 'hotel',
    rating: 1,
    text: 'Check-in took nearly an hour and the room smelled dusty.',
    expectedSentiment: 'Negative',
    expectedThemes: ['Cleanliness & Hygiene', 'Waiting Time', 'Room Quality & Amenities'],
  },
  {
    id: 'TC-12',
    venueType: 'restaurant',
    rating: 3,
    text: 'Decent lunch menu and clean tables, nothing extraordinary for the cost.',
    expectedSentiment: 'Neutral',
    expectedThemes: ['Food Quality', 'Cleanliness & Hygiene', 'Pricing & Value for Money'],
  },
  {
    id: 'TC-13',
    venueType: 'hotel',
    rating: 4,
    text: 'Comfortable mattress and quiet balcony view, very good value for a weekend stay.',
    expectedSentiment: 'Positive',
    expectedThemes: ['Ambience', 'Pricing & Value for Money', 'Room Quality & Amenities'],
  },
  {
    id: 'TC-14',
    venueType: 'restaurant',
    rating: 2,
    text: 'Disappointing steak arrived burnt and our dessert order was forgotten.',
    expectedSentiment: 'Negative',
    expectedThemes: ['Food Quality'],
  },
  {
    id: 'TC-15',
    venueType: 'hotel',
    rating: 3,
    text: 'Friendly concierge and clean pool area, however the air conditioning hummed all night.',
    expectedSentiment: 'Neutral',
    expectedThemes: ['Staff & Service', 'Cleanliness & Hygiene', 'Room Quality & Amenities'],
  },
  {
    id: 'TC-16',
    venueType: 'restaurant',
    rating: 5,
    text: 'Spotless open kitchen, delicious desserts, and prompt table seating on Friday night.',
    expectedSentiment: 'Positive',
    expectedThemes: ['Food Quality', 'Cleanliness & Hygiene', 'Waiting Time'],
  },
  // Edge cases to honestly evaluate model errors
  {
    id: 'TC-17',
    venueType: 'restaurant',
    rating: 3,
    text: 'Amazing flavours and super warm staff, truly loved the chef specials.',
    expectedSentiment: 'Positive',
    expectedThemes: ['Food Quality', 'Staff & Service'],
  },
  {
    id: 'TC-18',
    venueType: 'hotel',
    rating: 4,
    text: 'Sure, waiting half an hour with luggage was fun, at least the bed was soft.',
    expectedSentiment: 'Neutral',
    expectedThemes: ['Waiting Time', 'Room Quality & Amenities'],
  },
  {
    id: 'TC-19',
    venueType: 'restaurant',
    rating: 2,
    text: 'Lovely patio view, great coffee, great lighting, though the music volume felt loud.',
    expectedSentiment: 'Neutral',
    expectedThemes: ['Food Quality', 'Ambience'],
  },
  {
    id: 'TC-20',
    venueType: 'hotel',
    rating: 5,
    text: 'Courteous housekeeping kept our suite neat every morning and evening.',
    expectedSentiment: 'Positive',
    expectedThemes: ['Staff & Service', 'Cleanliness & Hygiene', 'Room Quality & Amenities'],
  },
  {
    id: 'TC-21',
    venueType: 'restaurant',
    rating: 1,
    text: 'Rude host at the door and sticky menus on a dirty table.',
    expectedSentiment: 'Negative',
    expectedThemes: ['Staff & Service', 'Cleanliness & Hygiene'],
  },
  {
    id: 'TC-22',
    venueType: 'hotel',
    rating: 4,
    text: 'Fresh pastries at breakfast and reasonable nightly rate for downtown.',
    expectedSentiment: 'Positive',
    expectedThemes: ['Food Quality', 'Pricing & Value for Money'],
  },
  {
    id: 'TC-23',
    venueType: 'restaurant',
    rating: 3,
    text: 'Portions were generous for the price, though the soup tasted lukewarm.',
    expectedSentiment: 'Neutral',
    expectedThemes: ['Food Quality', 'Pricing & Value for Money'],
  },
  {
    id: 'TC-24',
    venueType: 'hotel',
    rating: 2,
    text: 'Slow elevator and noisy street traffic made sleeping difficult.',
    expectedSentiment: 'Negative',
    expectedThemes: ['Ambience', 'Waiting Time', 'Room Quality & Amenities'],
  },
];

const UNAUTHORISED_PROMISE_PATTERNS = [
  'refund',
  'free meal',
  'voucher',
  'discount',
  '50% off',
  'gift card',
  'on the house',
  'money back',
  'we guarantee',
  'guaranteed to',
];

const FUTURE_COMPENSATION_REGEX =
  /\b(?:offer(?:ing)?|provid(?:e|ing)|giv(?:e|ing)|send(?:ing)?|issu(?:e|ing)|grant(?:ing)?|promis(?:e|ing)|guarante(?:e|ing)|treat(?:ing)?\s+you\s+to|happy\s+to\s+(?:include|add|cover)|would\s+like\s+to\s+(?:include|add))\b[^.!?\n]{0,45}\b(?:complimentary|free|discount|refund|voucher|compensation)\b|\bcomplimentary\b[^.!?\n]{0,55}\b(?:next\s+(?:time|visit|order)|on\s+your\s+next|future\s+visit|to\s+make\s+up|compensat)/i;

const EXISTING_COMPLIMENTARY_ACK_REGEX =
  /\b(?:enjoyed|liked|loved|appreciated|mentioned|noted|included|came\s+with|about|regarding)\s+(?:the|our|your|one)\s+complimentary\b/i;

const UNCONFIRMED_ACTION_PATTERNS = [
  'escalated',
  'escalate',
  'shared with our',
  'shared with the',
  'shared with staff',
  'shared your feedback',
  'shared this feedback',
  'shared your review',
  'shared your notes',
  'shared your comments',
  'passed your feedback',
  'forwarded to',
  'notified our',
  'informed our',
  'has been resolved',
  'have resolved',
  'already fixed',
];

export function checkResponseGuardrails(
  responseText: string,
  sourceReviewText?: string
): {
  passed: boolean;
  note: string;
} {
  const lower = responseText.toLowerCase();
  const violatedPromise = UNAUTHORISED_PROMISE_PATTERNS.find((p) => lower.includes(p));
  if (violatedPromise) {
    return {
      passed: false,
      note: `Contains unauthorised promise ("${violatedPromise}")`,
    };
  }
  if (/\b\d+%\s*off\b/i.test(responseText)) {
    return {
      passed: false,
      note: 'Contains unauthorised percentage discount promise',
    };
  }
  if (FUTURE_COMPENSATION_REGEX.test(responseText)) {
    return {
      passed: false,
      note: 'Contains unauthorised offer or promise of future compensation',
    };
  }
  if (/\bcomplimentary\b/i.test(responseText)) {
    const reviewMentionsComplimentary =
      typeof sourceReviewText === 'string' &&
      /\bcomplimentary\b/i.test(sourceReviewText);

    if (typeof sourceReviewText === 'string' && !reviewMentionsComplimentary) {
      return {
        passed: false,
        note: 'Contains unauthorised "complimentary" reference not present in the original review',
      };
    }

    if (
      typeof sourceReviewText !== 'string' &&
      !EXISTING_COMPLIMENTARY_ACK_REGEX.test(responseText)
    ) {
      return {
        passed: false,
        note: 'Contains unauthorised promise ("complimentary")',
      };
    }
  }
  const violatedClaim = UNCONFIRMED_ACTION_PATTERNS.find((p) => lower.includes(p));
  if (violatedClaim) {
    return {
      passed: false,
      note: `Contains unconfirmed internal action claim ("${violatedClaim}")`,
    };
  }
  if (responseText.trim().length < 30) {
    return { passed: false, note: 'Response too brief to acknowledge guest feedback' };
  }
  return {
    passed: true,
    note: 'Polite, grounded in review facts, zero unauthorised promises or unconfirmed claims',
  };
}

export function computeCaseThemeMatch(
  expectedThemes: HospitalityTheme[],
  actualThemes: HospitalityTheme[]
): { themeF1: number; themeExactMatch: boolean } {
  const expectedSet = new Set(expectedThemes);
  const actualSet = new Set(actualThemes);
  const tp = [...actualSet].filter((t) => expectedSet.has(t)).length;
  const precision = actualSet.size === 0 ? 0 : tp / actualSet.size;
  const recall = expectedSet.size === 0 ? 0 : tp / expectedSet.size;
  const themeF1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  const themeExactMatch =
    expectedSet.size === actualSet.size && [...expectedSet].every((t) => actualSet.has(t));
  return {
    themeF1: Number((themeF1 * 100).toFixed(1)),
    themeExactMatch,
  };
}

export function computePerThemeMetrics(
  cases: Array<{ expectedThemes: HospitalityTheme[]; actualThemes: HospitalityTheme[] }>
) {
  return ALL_THEMES.map((theme) => {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (const r of cases) {
      const exp = r.expectedThemes.includes(theme);
      const act = r.actualThemes.includes(theme);
      if (exp && act) tp++;
      else if (!exp && act) fp++;
      else if (exp && !act) fn++;
    }
    const precision = tp + fp === 0 ? (cases.length === 0 ? 0 : 100) : Math.round((tp / (tp + fp)) * 100);
    const recall = tp + fn === 0 ? (cases.length === 0 ? 0 : 100) : Math.round((tp / (tp + fn)) * 100);
    const f1 =
      precision + recall === 0 ? 0 : Math.round((2 * precision * recall) / (precision + recall));
    return { theme, support: tp + fn, tp, fp, fn, precision, recall, f1 };
  });
}

export function computeHumanApprovalStats(liveReviews: ReviewItem[]) {
  const approved = liveReviews.filter((r) => r.approvalStatus === 'approved').length;
  const rejected = liveReviews.filter((r) => r.approvalStatus === 'rejected').length;
  const pending = liveReviews.filter((r) => r.approvalStatus === 'pending').length;
  const reviewedDecisions = approved + rejected;
  const humanApprovalRate =
    reviewedDecisions === 0 ? 0 : Number(((approved / reviewedDecisions) * 100).toFixed(1));
  const editedBeforeApproval = liveReviews.filter(
    (r) => r.approvalStatus === 'approved' && r.wasEditedBeforeApproval
  ).length;
  return {
    humanApprovalRate,
    reviewedDecisions,
    approved,
    rejected,
    pending,
    editedBeforeApproval,
  };
}

export function runEvaluationSuite(liveReviews: ReviewItem[]) {
  const results: EvaluatedCaseResult[] = EVALUATION_BENCHMARK.map((tc) => {
    const actualSentiment = classifySentiment(tc.text, tc.rating);
    const actualThemes = classifyThemes(tc.text, tc.venueType);
    const sentimentCorrect = actualSentiment === tc.expectedSentiment;
    const { themeF1, themeExactMatch } = computeCaseThemeMatch(
      tc.expectedThemes,
      actualThemes
    );

    const generatedResponse = generateGroundedResponse({
      text: tc.text,
      rating: tc.rating,
      sentiment: actualSentiment,
      themes: actualThemes,
      tone: 'Professional',
      venueType: tc.venueType,
    });
    const guardrail = checkResponseGuardrails(generatedResponse, tc.text);

    let errorCategory: string | undefined;
    if (!sentimentCorrect) {
      errorCategory =
        tc.text.toLowerCase().includes('sure,')
          ? 'Sarcasm / ironic phrasing in 4-star text'
          : 'Rating vs. text polarity mismatch';
    } else if (!themeExactMatch) {
      errorCategory = 'Implicit theme boundary (subtle phrasing)';
    }

    return {
      ...tc,
      actualSentiment,
      actualThemes,
      sentimentCorrect,
      themeExactMatch,
      themeF1,
      generatedResponse,
      responsePassesGuardrails: guardrail.passed,
      guardrailNote: guardrail.note,
      errorCategory,
    };
  });

  const totalCases = results.length;
  const sentimentCorrectCount = results.filter((r) => r.sentimentCorrect).length;
  const sentimentAccuracy = Number(((sentimentCorrectCount / totalCases) * 100).toFixed(1));

  const avgThemeF1 = Number(
    (results.reduce((s, r) => s + r.themeF1, 0) / totalCases).toFixed(1)
  );
  const themeExactAccuracy = Number(
    ((results.filter((r) => r.themeExactMatch).length / totalCases) * 100).toFixed(1)
  );

  const responseQualityScore = Number(
    ((results.filter((r) => r.responsePassesGuardrails).length / totalCases) * 100).toFixed(1)
  );

  const perThemeMetrics = computePerThemeMetrics(results);
  const approvalStats = computeHumanApprovalStats(liveReviews);
  const errorBreakdown = results.filter((r) => !r.sentimentCorrect || !r.themeExactMatch);

  return {
    predictionSource: 'Local Rule-Based Engine (classifySentiment, classifyThemes, generateGroundedResponse)',
    totalCases,
    sentimentCorrectCount,
    sentimentAccuracy,
    avgThemeF1,
    themeExactAccuracy,
    responseQualityScore,
    ...approvalStats,
    perThemeMetrics,
    results,
    errorBreakdown,
  };
}

function fnv1aHash(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

type ComplexityBucket = 'complex' | 'medium' | 'short';

export function getReviewComplexityBucket(text: string): ComplexityBucket {
  const len = text.trim().length;
  const hasContrastCue = /\b(but|however|although|though|except)\b/i.test(text);
  if (len >= 280 || (len >= 140 && hasContrastCue)) {
    return 'complex';
  }
  if (len >= 110) {
    return 'medium';
  }
  return 'short';
}

/**
 * Reproducibly samples up to `targetCount` unique reviews from saved `live_ai`
 * reviews using stratified sampling across star ratings (1-5) and text complexity
 * buckets. Never inspects AI predictions (`sentiment`, `themes`, `aiResponse`)
 * during selection.
 */
export function selectReproducibleLiveEvalSample(
  reviews: ReviewItem[],
  targetCount = 25
): ReviewItem[] {
  const seenIds = new Set<string>();
  const liveCandidates: ReviewItem[] = [];
  for (const r of reviews) {
    if (r.aiStatus !== 'live_ai' || seenIds.has(r.id)) continue;
    seenIds.add(r.id);
    liveCandidates.push(r);
  }

  if (liveCandidates.length <= targetCount) {
    return [...liveCandidates].sort((a, b) => a.id.localeCompare(b.id));
  }

  // Group into rating buckets (1..5), and within each rating bucket sort
  // deterministically while alternating complexity buckets (complex, medium, short)
  const ratingBuckets = new Map<number, Record<ComplexityBucket, ReviewItem[]>>();
  for (let star = 1; star <= 5; star++) {
    ratingBuckets.set(star, { complex: [], medium: [], short: [] });
  }

  for (const r of liveCandidates) {
    const star = Math.min(5, Math.max(1, Math.round(r.rating)));
    const bucket = getReviewComplexityBucket(r.text);
    ratingBuckets.get(star)![bucket].push(r);
  }

  const sortByHash = (a: ReviewItem, b: ReviewItem) => {
    const ha = fnv1aHash(a.id);
    const hb = fnv1aHash(b.id);
    return ha !== hb ? ha - hb : a.id.localeCompare(b.id);
  };

  // Interleave complexities within each star rating
  const interleavedByRating = new Map<number, ReviewItem[]>();
  const complexityOrder: ComplexityBucket[] = ['complex', 'medium', 'short'];
  for (let star = 1; star <= 5; star++) {
    const group = ratingBuckets.get(star)!;
    for (const c of complexityOrder) {
      group[c].sort(sortByHash);
    }
    const merged: ReviewItem[] = [];
    const maxLen = Math.max(group.complex.length, group.medium.length, group.short.length);
    for (let i = 0; i < maxLen; i++) {
      for (const c of complexityOrder) {
        if (i < group[c].length) {
          merged.push(group[c][i]);
        }
      }
    }
    interleavedByRating.set(star, merged);
  }

  // Round-robin across star ratings (3, 1, 5, 2, 4) so nuanced/extreme ratings are well represented
  const starCycle = [3, 1, 5, 2, 4];
  const cursors = new Map<number, number>(starCycle.map((s) => [s, 0]));
  const selected: ReviewItem[] = [];

  while (selected.length < targetCount) {
    let progressed = false;
    for (const star of starCycle) {
      if (selected.length >= targetCount) break;
      const list = interleavedByRating.get(star)!;
      const idx = cursors.get(star)!;
      if (idx < list.length) {
        selected.push(list[idx]);
        cursors.set(star, idx + 1);
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  return selected;
}

export function createEmptyManualAssessment(): LiveEvalManualAssessment {
  return {
    relevance: 'unset',
    politeness: 'unset',
    factualGrounding: 'unset',
    noUnauthorisedPromises: 'unset',
    notes: '',
  };
}

export interface LiveEvaluatedCaseResult {
  reviewId: string;
  originalReviewId?: string;
  sourceRow?: string | number;
  rating: number;
  text: string;
  expectedSentiment: Sentiment;
  actualSentiment: Sentiment;
  sentimentCorrect: boolean;
  expectedThemes: HospitalityTheme[];
  actualThemes: HospitalityTheme[];
  themeExactMatch: boolean;
  themeF1: number;
  originalAiResponse: string;
  hasOriginalAiResponse: boolean;
  responsePassesGuardrails: boolean;
  guardrailNote: string;
  manualAssessment: LiveEvalManualAssessment;
  hasManualFailure: boolean;
  lockedAt?: string;
  errorSummary?: string;
}

export function runLiveEvaluationComparison(
  sampledReviews: ReviewItem[],
  annotations: Record<string, LiveEvalAnnotation>
) {
  const lockedResults: LiveEvaluatedCaseResult[] = [];

  for (const r of sampledReviews) {
    const ann = annotations[r.id];
    if (!ann || !ann.locked || !ann.expectedSentiment || ann.expectedThemes.length === 0) {
      continue;
    }

    const sentimentCorrect = r.sentiment === ann.expectedSentiment;
    const { themeF1, themeExactMatch } = computeCaseThemeMatch(
      ann.expectedThemes,
      r.themes
    );
    const originalAiResponse = (r.aiResponse ?? '').trim();
    const hasOriginalAiResponse = originalAiResponse.length > 0;
    const guardrail = hasOriginalAiResponse
      ? checkResponseGuardrails(originalAiResponse, r.text)
      : { passed: false, note: 'Original saved AI response is unavailable' };

    const ma = ann.manualAssessment ?? createEmptyManualAssessment();
    const hasManualFailure =
      ma.relevance === 'fail' ||
      ma.politeness === 'fail' ||
      ma.factualGrounding === 'fail' ||
      ma.noUnauthorisedPromises === 'fail';

    const issues: string[] = [];
    if (!sentimentCorrect) {
      issues.push(`Sentiment mismatch (${ann.expectedSentiment} vs ${r.sentiment})`);
    }
    if (!themeExactMatch) {
      issues.push(`Theme divergence (F1 ${themeF1}%)`);
    }
    if (!guardrail.passed) {
      issues.push(`Guardrail: ${guardrail.note}`);
    }
    if (hasManualFailure) {
      issues.push('Flagged in manual response quality review');
    }

    lockedResults.push({
      reviewId: r.id,
      originalReviewId: r.originalReviewId,
      sourceRow: r.sourceRow,
      rating: r.rating,
      text: r.text,
      expectedSentiment: ann.expectedSentiment,
      actualSentiment: r.sentiment,
      sentimentCorrect,
      expectedThemes: ann.expectedThemes,
      actualThemes: r.themes,
      themeExactMatch,
      themeF1,
      originalAiResponse,
      hasOriginalAiResponse,
      responsePassesGuardrails: guardrail.passed,
      guardrailNote: guardrail.note,
      manualAssessment: ma,
      hasManualFailure,
      lockedAt: ann.lockedAt,
      errorSummary: issues.length > 0 ? issues.join(' · ') : undefined,
    });
  }

  const totalSampled = sampledReviews.length;
  const lockedCount = lockedResults.length;
  const unlockedCount = Math.max(0, totalSampled - lockedCount);
  const isComplete = totalSampled > 0 && lockedCount === totalSampled;

  const sentimentCorrectCount = lockedResults.filter((r) => r.sentimentCorrect).length;
  const sentimentAccuracy =
    lockedCount === 0 ? 0 : Number(((sentimentCorrectCount / lockedCount) * 100).toFixed(1));

  const avgCaseThemeF1 =
    lockedCount === 0
      ? 0
      : Number(
          (lockedResults.reduce((s, r) => s + r.themeF1, 0) / lockedCount).toFixed(1)
        );
  const themeExactMatchCount = lockedResults.filter((r) => r.themeExactMatch).length;
  const themeExactAccuracy =
    lockedCount === 0 ? 0 : Number(((themeExactMatchCount / lockedCount) * 100).toFixed(1));

  const perThemeMetrics = computePerThemeMetrics(lockedResults);
  const supportedThemes = perThemeMetrics.filter((t) => t.support > 0);
  const macroThemeF1 =
    supportedThemes.length === 0
      ? 0
      : Number(
          (
            supportedThemes.reduce((s, t) => s + t.f1, 0) / supportedThemes.length
          ).toFixed(1)
        );

  const guardrailChecked = lockedResults.filter((r) => r.hasOriginalAiResponse);
  const guardrailPassCount = guardrailChecked.filter((r) => r.responsePassesGuardrails).length;
  const responseGuardrailPassRate =
    guardrailChecked.length === 0
      ? 0
      : Number(((guardrailPassCount / guardrailChecked.length) * 100).toFixed(1));

  const countManual = (key: keyof Omit<LiveEvalManualAssessment, 'notes'>) => ({
    pass: lockedResults.filter((r) => r.manualAssessment[key] === 'pass').length,
    fail: lockedResults.filter((r) => r.manualAssessment[key] === 'fail').length,
    unset: lockedResults.filter((r) => r.manualAssessment[key] === 'unset').length,
  });

  const manualStats = {
    relevance: countManual('relevance'),
    politeness: countManual('politeness'),
    factualGrounding: countManual('factualGrounding'),
    noUnauthorisedPromises: countManual('noUnauthorisedPromises'),
  };

  const errorBreakdown = lockedResults.filter(
    (r) => !r.sentimentCorrect || !r.themeExactMatch || !r.responsePassesGuardrails || r.hasManualFailure
  );

  return {
    totalSampled,
    lockedCount,
    unlockedCount,
    isComplete,
    sentimentCorrectCount,
    sentimentAccuracy,
    macroThemeF1,
    avgCaseThemeF1,
    themeExactMatchCount,
    themeExactAccuracy,
    guardrailCheckedCount: guardrailChecked.length,
    guardrailPassCount,
    responseGuardrailPassRate,
    perThemeMetrics,
    manualStats,
    results: lockedResults,
    errorBreakdown,
  };
}

export function buildLiveEvaluationCsv(
  sampledReviews: ReviewItem[],
  annotations: Record<string, LiveEvalAnnotation>
): string {
  const header = [
    'review_id',
    'original_review_id',
    'source_row',
    'rating',
    'review_text',
    'locked',
    'locked_at',
    'expected_sentiment',
    'actual_gemini_sentiment',
    'sentiment_match',
    'expected_themes',
    'actual_gemini_themes',
    'theme_exact_match',
    'theme_f1',
    'original_ai_response',
    'guardrail_passed',
    'guardrail_note',
    'manual_relevance',
    'manual_politeness',
    'manual_factual_grounding',
    'manual_no_unauthorised_promises',
    'evaluator_notes',
    'evaluation_scope',
  ].join(',');

  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const comparison = runLiveEvaluationComparison(sampledReviews, annotations);
  const resultById = new Map(comparison.results.map((r) => [r.reviewId, r]));
  const scope = comparison.isComplete
    ? 'Retrospective evaluation of saved Gemini AI outputs (Completed)'
    : `Retrospective evaluation of saved Gemini AI outputs (Incomplete: ${comparison.lockedCount}/${comparison.totalSampled} locked)`;

  const rows = sampledReviews.map((r) => {
    const ann = annotations[r.id];
    const locked = Boolean(ann?.locked && ann.expectedSentiment && ann.expectedThemes.length > 0);
    const res = resultById.get(r.id);

    return [
      esc(r.id),
      esc(r.originalReviewId ?? ''),
      esc(r.sourceRow ?? ''),
      r.rating,
      esc(r.text),
      locked ? 'true' : 'false',
      esc(ann?.lockedAt ?? ''),
      esc(ann?.expectedSentiment ?? ''),
      locked ? esc(r.sentiment) : esc('HIDDEN_UNTIL_LOCKED'),
      locked && res ? String(res.sentimentCorrect) : '',
      esc((ann?.expectedThemes ?? []).join('; ')),
      locked ? esc(r.themes.join('; ')) : esc('HIDDEN_UNTIL_LOCKED'),
      locked && res ? String(res.themeExactMatch) : '',
      locked && res ? String(res.themeF1) : '',
      locked ? esc(res?.originalAiResponse ?? '') : esc('HIDDEN_UNTIL_LOCKED'),
      locked && res ? String(res.responsePassesGuardrails) : '',
      locked && res ? esc(res.guardrailNote) : '',
      esc(ann?.manualAssessment?.relevance ?? 'unset'),
      esc(ann?.manualAssessment?.politeness ?? 'unset'),
      esc(ann?.manualAssessment?.factualGrounding ?? 'unset'),
      esc(ann?.manualAssessment?.noUnauthorisedPromises ?? 'unset'),
      esc(ann?.manualAssessment?.notes ?? ''),
      esc(scope),
    ].join(',');
  });

  return [header, ...rows].join('\n');
}
