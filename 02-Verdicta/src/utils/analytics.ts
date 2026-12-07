import {
  AIAnalysisSummary,
  AnalysisCoverage,
  BatchSummaryRecord,
  HospitalityTheme,
  ReviewItem,
  Sentiment,
  ThemeBreakdown,
  VenueOption,
  VenueType,
} from '../types/review';

export const ALL_THEMES: HospitalityTheme[] = [
  'Food Quality',
  'Staff & Service',
  'Cleanliness & Hygiene',
  'Ambience',
  'Pricing & Value for Money',
  'Waiting Time',
  'Room Quality & Amenities',
];

export function sanitizeThemes(rawThemes: unknown): HospitalityTheme[] {
  if (!Array.isArray(rawThemes)) return [];
  const valid = new Set<HospitalityTheme>();
  for (const item of rawThemes) {
    if (typeof item === 'string' && ALL_THEMES.includes(item as HospitalityTheme)) {
      valid.add(item as HospitalityTheme);
    }
  }
  return Array.from(valid);
}

export function sanitizeSentiment(rawSentiment: unknown): Sentiment | null {
  if (rawSentiment === 'Positive' || rawSentiment === 'Negative' || rawSentiment === 'Neutral') {
    return rawSentiment;
  }
  return null;
}

export function computeAnalysisCoverage(
  reviews: ReviewItem[],
  batchSummaries: BatchSummaryRecord[] = []
): AnalysisCoverage {
  const totalReviews = reviews.length;
  let liveProcessedCount = 0;
  let localRulesCount = 0;
  let pendingCount = 0;
  let failedCount = 0;

  for (const r of reviews) {
    const status = r.aiStatus ?? 'local_rules';
    if (status === 'live_ai') liveProcessedCount++;
    else if (status === 'pending_ai') pendingCount++;
    else if (status === 'failed_ai') failedCount++;
    else localRulesCount++;
  }

  const completedBatches = batchSummaries.filter((b) => b.status === 'completed').length;
  const partialBatches = batchSummaries.filter((b) => b.status === 'partial').length;
  const failedBatches = batchSummaries.filter((b) => b.status === 'failed').length;
  const totalBatches = batchSummaries.length;

  const isComplete =
    totalReviews > 0 &&
    liveProcessedCount === totalReviews &&
    failedCount === 0 &&
    pendingCount === 0;

  return {
    totalReviews,
    liveProcessedCount,
    localRulesCount,
    pendingCount,
    failedCount,
    completedBatches,
    partialBatches,
    failedBatches,
    totalBatches,
    isComplete,
  };
}

const POSITIVE_CUES = [
  'delicious',
  'fresh',
  'friendly',
  'attentive',
  'spotless',
  'immaculate',
  'comfortable',
  'cozy',
  'welcoming',
  'great',
  'excellent',
  'wonderful',
  'loved',
  'amazing',
  'impressed',
  'courteous',
  'outstanding',
  'memorable',
  'relaxing',
  'prompt',
  'reasonable',
  'clean',
  'tasty',
  'warm',
];

const NEGATIVE_CUES = [
  'slow',
  'cold',
  'rude',
  'dirty',
  'stained',
  'noisy',
  'loud',
  'overpriced',
  'expensive',
  'disappointing',
  'waited',
  'delay',
  'delayed',
  'underwhelming',
  'stale',
  'ignored',
  'unhelpful',
  'cramped',
  'dusty',
  'mediocre',
  'burnt',
  'salty',
  'broken',
  'poor',
  'worst',
  'terrible',
];

const MIXED_CONTRAST_CUES = ['but', 'however', 'although', 'though', 'except'];

export function classifySentiment(text: string, rating: number): Sentiment {
  const lower = text.toLowerCase();
  const posHits = POSITIVE_CUES.filter((cue) => lower.includes(cue)).length;
  const negHits = NEGATIVE_CUES.filter((cue) => lower.includes(cue)).length;
  const hasContrast = MIXED_CONTRAST_CUES.some((c) => new RegExp(`\\b${c}\\b`).test(lower));

  if (rating >= 4) {
    if (negHits >= 2 && posHits <= 1) {
      return 'Neutral';
    }
    return 'Positive';
  }

  if (rating <= 2) {
    if (posHits >= 3 && negHits === 0) {
      return 'Neutral';
    }
    return 'Negative';
  }

  // 3-star review logic: check balance of positive vs negative signals
  if (hasContrast && posHits > 0 && negHits > 0) {
    return 'Neutral';
  }
  if (posHits >= negHits + 2) {
    return 'Positive';
  }
  if (negHits >= posHits + 2) {
    return 'Negative';
  }
  return 'Neutral';
}

const THEME_KEYWORDS: Record<HospitalityTheme, string[]> = {
  'Food Quality': [
    'food',
    'dish',
    'dishes',
    'menu',
    'breakfast',
    'dinner',
    'lunch',
    'pasta',
    'coffee',
    'dessert',
    'steak',
    'flavor',
    'flavour',
    'tasty',
    'delicious',
    'fresh',
    'portion',
    'meal',
    'chef',
    'cuisine',
    'buffet',
    'cold',
    'burnt',
    'salad',
    'drink',
    'cocktail',
    'biryani',
    'kebab',
    'kebabs',
    'curry',
    'dosa',
    'haleem',
    'starter',
    'starters',
    'taste',
    'tasted',
    'spicy',
    'served',
  ],
  'Staff & Service': [
    'staff',
    'service',
    'server',
    'waiter',
    'waitress',
    'host',
    'reception',
    'concierge',
    'team',
    'manager',
    'friendly',
    'attentive',
    'rude',
    'helpful',
    'courteous',
    'check-in',
    'checkin',
    'housekeeping',
    'hospitality',
    'welcoming',
  ],
  'Cleanliness & Hygiene': [
    'clean',
    'cleanliness',
    'spotless',
    'hygiene',
    'hygienic',
    'dirty',
    'stained',
    'dust',
    'dusty',
    'bathroom',
    'restroom',
    'linen',
    'towels',
    'sanitised',
    'sanitized',
    'tidy',
    'neat',
    'smell',
    'odor',
  ],
  Ambience: [
    'ambience',
    'ambiance',
    'atmosphere',
    'decor',
    'lighting',
    'music',
    'noisy',
    'loud',
    'quiet',
    'cozy',
    'vibe',
    'interior',
    'seating',
    'terrace',
    'patio',
    'view',
    'aesthetic',
  ],
  'Pricing & Value for Money': [
    'price',
    'prices',
    'pricing',
    'value',
    'money',
    'expensive',
    'overpriced',
    'affordable',
    'reasonable',
    'worth',
    'bill',
    'cost',
    'charge',
    'fee',
    'budget',
  ],
  'Waiting Time': [
    'wait',
    'waited',
    'waiting',
    'slow',
    'delay',
    'delayed',
    'queue',
    'line',
    'minutes',
    'hour',
    'hours',
    'prompt',
    'quick',
    'fast',
    'peak',
    'check-in took',
    'table took',
  ],
  'Room Quality & Amenities': [
    'room',
    'rooms',
    'bed',
    'mattress',
    'pillow',
    'suite',
    'wifi',
    'wi-fi',
    'ac',
    'air conditioning',
    'shower',
    'pool',
    'gym',
    'spa',
    'amenities',
    'balcony',
    'parking',
    'elevator',
    'stay',
  ],
};

export function classifyThemes(text: string, venueType: VenueType): HospitalityTheme[] {
  const lower = text.toLowerCase();
  const matched: HospitalityTheme[] = [];

  for (const theme of ALL_THEMES) {
    if (theme === 'Room Quality & Amenities' && venueType === 'restaurant') {
      continue;
    }
    const keywords = THEME_KEYWORDS[theme];
    const hasMatch = keywords.some((kw) => lower.includes(kw));
    if (hasMatch) {
      matched.push(theme);
    }
  }

  if (matched.length === 0) {
    matched.push(venueType === 'hotel' ? 'Room Quality & Amenities' : 'Staff & Service');
  }

  return matched;
}

export function computeKpis(reviews: ReviewItem[]) {
  const total = reviews.length;
  const positiveCount = reviews.filter((r) => r.sentiment === 'Positive').length;
  const negativeCount = reviews.filter((r) => r.sentiment === 'Negative').length;
  const neutralCount = reviews.filter((r) => r.sentiment === 'Neutral').length;

  const pct = (count: number) => (total === 0 ? 0 : Math.round((count / total) * 100));

  const pendingCount = reviews.filter((r) => r.approvalStatus === 'pending').length;
  const approvedCount = reviews.filter((r) => r.approvalStatus === 'approved').length;
  const rejectedCount = reviews.filter((r) => r.approvalStatus === 'rejected').length;

  const avgRating =
    total === 0
      ? 0
      : Number((reviews.reduce((sum, r) => sum + r.rating, 0) / total).toFixed(2));

  return {
    total,
    positiveCount,
    negativeCount,
    neutralCount,
    positivePct: pct(positiveCount),
    negativePct: pct(negativeCount),
    neutralPct: pct(neutralCount),
    pendingCount,
    approvedCount,
    rejectedCount,
    avgRating,
  };
}

export function computeThemeBreakdowns(reviews: ReviewItem[]): ThemeBreakdown[] {
  const total = reviews.length;
  return ALL_THEMES.map((theme) => {
    const matching = reviews.filter((r) => r.themes.includes(theme));
    const count = matching.length;
    const positive = matching.filter((r) => r.sentiment === 'Positive').length;
    const negative = matching.filter((r) => r.sentiment === 'Negative').length;
    const neutral = matching.filter((r) => r.sentiment === 'Neutral').length;
    const avgRating =
      count === 0
        ? 0
        : Number((matching.reduce((s, r) => s + r.rating, 0) / count).toFixed(1));
    const percentage = total === 0 ? 0 : Math.round((count / total) * 100);

    return {
      theme,
      count,
      percentage,
      positive,
      negative,
      neutral,
      avgRating,
      summary: buildThemeSummary(theme, count, positive, negative, neutral, avgRating),
    };
  }).sort((a, b) => b.count - a.count);
}

function buildThemeSummary(
  theme: HospitalityTheme,
  count: number,
  positive: number,
  negative: number,
  neutral: number,
  avgRating: number
): string {
  if (count === 0) {
    return `No customer reviews currently reference ${theme.toLowerCase()} for this selection.`;
  }
  const posShare = Math.round((positive / count) * 100);
  if (posShare >= 70) {
    return `Strong driver of guest satisfaction (${posShare}% positive across ${count} reviews, averaging ${avgRating}/5). Guests frequently praise consistency here.`;
  }
  if (negative >= positive) {
    return `Primary friction point with ${negative} negative and ${neutral} neutral mentions out of ${count} reviews (${avgRating}/5 avg). Targeted operational follow-up recommended.`;
  }
  return `Mixed guest perception across ${count} reviews (${positive} positive, ${neutral} neutral, ${negative} negative; ${avgRating}/5 avg). Strong peaks offset by occasional inconsistency.`;
}

export function buildDeterministicAnalysis(reviews: ReviewItem[]): AIAnalysisSummary {
  const kpis = computeKpis(reviews);
  const themes = computeThemeBreakdowns(reviews).filter((t) => t.count > 0);
  const topStrengthThemes = [...themes]
    .sort((a, b) => b.positive - a.positive)
    .slice(0, 3);
  const topFrictionThemes = [...themes]
    .filter((t) => t.negative + t.neutral > 0)
    .sort((a, b) => b.negative - a.negative)
    .slice(0, 3);

  const executiveSummary =
    reviews.length === 0
      ? 'No reviews match the current filter criteria. Import a CSV dataset or switch venues to inspect insights.'
      : `Across ${kpis.total} customer reviews (average ${kpis.avgRating}/5), ${kpis.positivePct}% express positive sentiment, ${kpis.neutralPct}% are neutral or mixed, and ${kpis.negativePct}% highlight negative experiences. ${
          topStrengthThemes[0]
            ? `${topStrengthThemes[0].theme} stands out as the leading driver of praise (${topStrengthThemes[0].positive} positive mentions)`
            : ''
        }${
          topFrictionThemes[0] && topFrictionThemes[0].negative > 0
            ? `, while ${topFrictionThemes[0].theme} accounts for the highest share of critical feedback (${topFrictionThemes[0].negative} negative mentions).`
            : '.'
        }`;

  const positiveHighlights: string[] = [];
  const negativeHighlights: string[] = [];

  for (const t of topStrengthThemes) {
    if (t.positive > 0) {
      positiveHighlights.push(
        `${t.theme}: ${t.positive} positive mentions (${Math.round((t.positive / t.count) * 100)}% favourable) with an average rating of ${t.avgRating}/5.`
      );
    }
  }
  for (const t of topFrictionThemes) {
    if (t.negative > 0) {
      negativeHighlights.push(
        `${t.theme}: ${t.negative} negative and ${t.neutral} neutral mentions flagged for service recovery and process tuning.`
      );
    }
  }

  const complaints = themes
    .filter((t) => t.negative > 0)
    .sort((a, b) => b.negative - a.negative)
    .slice(0, 4)
    .map((t) => ({
      label:
        t.theme === 'Waiting Time'
          ? 'Peak-hour delays & slow pacing'
          : t.theme === 'Pricing & Value for Money'
          ? 'Perceived price-to-portion or rate gap'
          : t.theme === 'Staff & Service'
          ? 'Inconsistent attentiveness during busy shifts'
          : t.theme === 'Cleanliness & Hygiene'
          ? 'Housekeeping & restroom inspection misses'
          : t.theme === 'Food Quality'
          ? 'Temperature or seasoning inconsistency'
          : t.theme === 'Ambience'
          ? 'Evening noise levels & table spacing'
          : 'In-room amenity & Wi-Fi reliability',
      count: t.negative,
      theme: t.theme,
    }));

  const strengths = themes
    .filter((t) => t.positive > 0)
    .sort((a, b) => b.positive - a.positive)
    .slice(0, 4)
    .map((t) => ({
      label:
        t.theme === 'Food Quality'
          ? 'Fresh ingredients & memorable flavour profile'
          : t.theme === 'Staff & Service'
          ? 'Warm, attentive frontline hospitality'
          : t.theme === 'Cleanliness & Hygiene'
          ? 'Spotless dining & guestroom presentation'
          : t.theme === 'Ambience'
          ? 'Inviting lighting, greenery & atmosphere'
          : t.theme === 'Room Quality & Amenities'
          ? 'Comfortable bedding & well-kept suites'
          : t.theme === 'Pricing & Value for Money'
          ? 'Fair pricing for overall guest experience'
          : 'Smooth arrival & prompt seating',
      count: t.positive,
      theme: t.theme,
    }));

  const recommendations: AIAnalysisSummary['recommendations'] = [];
  for (const c of complaints.slice(0, 3)) {
    recommendations.push({
      title: `Address ${c.theme} bottlenecks`,
      detail:
        c.theme === 'Waiting Time'
          ? 'Introduce pre-arrival wait estimates and stagger peak-hour seating or check-in staffing between 7:00 PM and 9:00 PM.'
          : c.theme === 'Staff & Service'
          ? 'Run short pre-shift briefings focused on table check-ins and proactive communication when orders or rooms run behind.'
          : c.theme === 'Cleanliness & Hygiene'
          ? 'Add a mid-service 30-minute restroom and lobby touch-point checklist before peak occupancy.'
          : c.theme === 'Food Quality'
          ? 'Audit pass-to-table holding times so hot dishes leave the kitchen immediately and arrive at target temperature.'
          : c.theme === 'Pricing & Value for Money'
          ? 'Clarify portion details, tasting inclusions, or breakfast pairings on menus and booking confirmations.'
          : 'Verify room readiness checks (Wi-Fi signal, climate control, and soundproofing seals) prior to guest arrival.',
      priority: c.count >= 5 ? 'High' : 'Medium',
      theme: c.theme,
    });
  }

  if (recommendations.length === 0) {
    recommendations.push({
      title: 'Maintain current hospitality standards',
      detail:
        'Recognise frontline staff praised in recent positive reviews and continue human review on all guest replies.',
      priority: 'Medium',
      theme: 'Staff & Service',
    });
  }

  const hasImported = reviews.some((r) => !r.isDemoData);
  const coverage = computeAnalysisCoverage(reviews);

  return {
    executiveSummary,
    positiveHighlights,
    negativeHighlights,
    complaints,
    strengths,
    recommendations,
    sourceMode: hasImported ? 'local_fallback' : 'demo',
    coverage,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Derives active property dropdown options directly from the active review dataset
 * so imported Zomato restaurants appear dynamically instead of hardcoded demo venues.
 */
export function deriveVenuesFromReviews(reviews: ReviewItem[]): VenueOption[] {
  const map = new Map<string, VenueOption>();
  for (const r of reviews) {
    if (!map.has(r.venueId)) {
      map.set(r.venueId, {
        id: r.venueId,
        name: r.venueName || 'Unspecified Restaurant',
        type: r.venueType,
        location: r.isDemoData ? 'Demo Property' : r.source,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}
