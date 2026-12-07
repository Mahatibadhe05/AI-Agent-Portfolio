import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEvaluationMetrics,
  computeVerificationMetrics,
  deduplicateSources,
  evaluateClaimAgainstFixtures,
  formatBriefAsMarkdown,
  isValidHttpUrl,
  normalizeUrlForDedup,
  sanitizeBriefBullets,
  sanitizeSafeExternalUrl,
  validateBriefCitations,
  validateResearchInput,
  verifyClaimDeterministically,
} from './citationEngine';
import { DEMO_INDIA_EV_BRIEF } from '../data/demoBrief';
import { EVALUATION_DATASET } from '../data/evalDataset';
import { AppSettingsPatchSchema } from '../types/verifica';

test('URL normalization strips tracking params and trailing slashes', () => {
  const a = normalizeUrlForDedup('https://www.iea.org/reports/global-ev-outlook-2025/?utm_source=google&ref=123');
  const b = normalizeUrlForDedup('http://iea.org/reports/global-ev-outlook-2025');
  assert.equal(a, b);
});

test('isValidHttpUrl blocks localhost, private IPv4/IPv6 ranges, credentials, unsafe schemes, and invalid TLDs', () => {
  assert.equal(isValidHttpUrl('https://niti.gov.in/'), true);
  assert.equal(isValidHttpUrl('http://localhost:3000/test'), false);
  assert.equal(isValidHttpUrl('http://0.0.0.0:8080/'), false);
  assert.equal(isValidHttpUrl('http://172.16.0.5/internal'), false);
  assert.equal(isValidHttpUrl('http://100.64.0.1/cgnat'), false);
  assert.equal(isValidHttpUrl('http://169.254.169.254/latest'), false);
  assert.equal(isValidHttpUrl('http://[::1]:3000/test'), false);
  assert.equal(isValidHttpUrl('http://[fe80::1]/link-local'), false);
  assert.equal(isValidHttpUrl('http://[fd00::1]/ula'), false);
  assert.equal(isValidHttpUrl('http://[::ffff:127.0.0.1]/mapped'), false);
  assert.equal(isValidHttpUrl('https://user:pass@example.com/report'), false);
  assert.equal(isValidHttpUrl('https://metadata.internal/token'), false);
  assert.equal(isValidHttpUrl('https://fake.invalid/report'), false);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isValidHttpUrl('ftp://files.example.com/report.pdf'), false);
  assert.equal(sanitizeSafeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeSafeExternalUrl('https://niti.gov.in/'), 'https://niti.gov.in/');
});

test('deduplicateSources merges duplicate URLs without double-counting', () => {
  const dupResult = deduplicateSources([
    {
      ...DEMO_INDIA_EV_BRIEF.sources[0],
      id: 'SRC-A',
      url: 'https://e-amrit.niti.gov.in/?utm_source=test',
    },
    {
      ...DEMO_INDIA_EV_BRIEF.sources[0],
      id: 'SRC-B',
      url: 'https://www.e-amrit.niti.gov.in',
      excerpts: ['Additional excerpt from duplicate URL.'],
    },
  ]);

  assert.equal(dupResult.canonical.length, 1);
  assert.equal(dupResult.duplicates.length, 1);
  assert.equal(dupResult.duplicates[0].retrievalStatus, 'duplicate');
  assert.equal(dupResult.canonical[0].excerpts.length, 3);
});

test('validateResearchInput enforces topic length and custom fields', () => {
  assert.equal(validateResearchInput({ topic: 'EV', category: 'Market Research', geographicScope: 'India', timePeriod: 'Last 5 years' }).ok, false);
  assert.equal(
    validateResearchInput({
      topic: 'Indian electric vehicle battery recycling market outlook',
      category: 'Market Research',
      geographicScope: 'Custom region',
      customRegion: '',
      timePeriod: 'Last 5 years',
    }).ok,
    false
  );
  assert.equal(
    validateResearchInput({
      topic: 'Indian electric vehicle battery recycling market outlook',
      category: 'Market Research',
      geographicScope: 'India',
      timePeriod: 'Last 5 years',
    }).ok,
    true
  );
});

test('demo brief passes citation integrity and metrics calculation', () => {
  const check = validateBriefCitations(DEMO_INDIA_EV_BRIEF);
  assert.equal(check.valid, true);
  assert.equal(check.uncitedNumericBullets.length, 0);
  assert.equal(check.danglingCitations.length, 0);
  assert.equal(check.unsupportedExposed.length, 0);

  const metrics = computeVerificationMetrics(DEMO_INDIA_EV_BRIEF.sources, DEMO_INDIA_EV_BRIEF.claims);
  assert.equal(metrics.sourcesRetrieved, 8);
  assert.equal(metrics.claimsAnalysed, 12);
  assert.equal(metrics.claimsVerified, 10);
  assert.equal(metrics.needsReview, 2);
});

test('25-case evaluation suite runs deterministically with 100% expected classification match', () => {
  assert.equal(EVALUATION_DATASET.length, 25);
  const outcomes = EVALUATION_DATASET.map((c) => evaluateClaimAgainstFixtures(c));
  const passed = outcomes.filter((o) => o.passed).length;
  assert.equal(passed, 25);

  const metrics = computeEvaluationMetrics(EVALUATION_DATASET, outcomes);
  assert.equal(metrics.length, 8);
  const accuracy = metrics.find((m) => m.key === 'claim_verification_accuracy');
  assert.equal(accuracy?.valuePct, 100);
});

test('formatBriefAsMarkdown includes title, references, and limitations', () => {
  const md = formatBriefAsMarkdown(DEMO_INDIA_EV_BRIEF);
  assert.match(md, /# India's Electric Vehicle \(EV\) Market Outlook/);
  assert.match(md, /## References/);
  assert.match(md, /## Research & Verification Limitations/);
  assert.match(md, /\[1\] NITI Aayog/);
});

test('unsupported_claim_rate increases when an unsupported claim is predicted as supported', () => {
  const baselineOutcomes = EVALUATION_DATASET.map((c) => evaluateClaimAgainstFixtures(c));
  const baselineMetrics = computeEvaluationMetrics(EVALUATION_DATASET, baselineOutcomes);
  const baselineLeakage = baselineMetrics.find((m) => m.key === 'unsupported_claim_rate');
  const expectedUnsupportedCount = EVALUATION_DATASET.filter(
    (c) => c.expectedStatus === 'unsupported'
  ).length;

  assert.equal(baselineLeakage?.numerator, 0);
  assert.equal(baselineLeakage?.denominator, expectedUnsupportedCount);
  assert.equal(baselineLeakage?.valuePct, 0);

  // Simulate one ground-truth unsupported claim erroneously marked as supported
  const leakedOutcomes = baselineOutcomes.map((o) =>
    o.caseId === 'EVL-004' ? { ...o, predictedStatus: 'supported' as const, passed: false } : o
  );
  const leakedMetrics = computeEvaluationMetrics(EVALUATION_DATASET, leakedOutcomes);
  const leakedRate = leakedMetrics.find((m) => m.key === 'unsupported_claim_rate');

  assert.equal(leakedRate?.numerator, 1);
  assert.equal(leakedRate?.denominator, expectedUnsupportedCount);
  assert.ok((leakedRate?.valuePct ?? 0) > 0);
});

test('sanitizeBriefBullets does not assign blind fallback citation [1] when citations are missing or invalid', () => {
  const validCitations = new Set([1, 2]);
  const sanitized = sanitizeBriefBullets(
    [
      {
        text: 'Uncited market valuation claim of USD 50 billion.',
        citationNumbers: [],
        claimIds: ['CLM-001'],
        claimType: 'estimate',
      },
      {
        text: 'Dangling citation claim [99] without valid source.',
        citationNumbers: [99],
        claimIds: ['CLM-002'],
        claimType: 'fact',
      },
      {
        text: 'Valid cited market claim [2] with supporting source.',
        citationNumbers: [2],
        claimIds: ['CLM-003'],
        claimType: 'fact',
      },
    ],
    validCitations,
    'tk'
  );

  assert.deepEqual(sanitized[0].citationNumbers, []);
  assert.equal(sanitized[0].text.includes('[1]'), false);
  assert.deepEqual(sanitized[1].citationNumbers, []);
  assert.equal(sanitized[1].text.includes('[99]'), false);
  assert.equal(sanitized[1].text.includes('[1]'), false);
  assert.deepEqual(sanitized[2].citationNumbers, [2]);
});

test('AppSettingsPatchSchema rejects unknown keys and invalid types', () => {
  assert.equal(
    AppSettingsPatchSchema.safeParse({
      defaultCategory: 'Market Research',
      strictCitationMode: false,
    }).success,
    true
  );
  assert.equal(
    AppSettingsPatchSchema.safeParse({
      strictCitationMode: 'yes',
    }).success,
    false
  );
  assert.equal(
    AppSettingsPatchSchema.safeParse({
      unknownSetting: true,
    }).success,
    false
  );
});

test('validateBriefCitations checks executiveSummary and futureOutlook for uncited numbers and dangling citations', () => {
  const brokenBrief = {
    ...DEMO_INDIA_EV_BRIEF,
    executiveSummary: 'India EV sales jumped 42% in 2025 without any citation.',
    futureOutlook: 'Market could hit USD 30 billion by 2030 [99].',
  };
  const check = validateBriefCitations(brokenBrief);
  assert.equal(check.valid, false);
  assert.deepEqual(check.uncitedNumericSections, ['executiveSummary']);
  assert.deepEqual(check.danglingCitations, [99]);
});

test('verifyClaimDeterministically catches unit mismatch, numeric distortion, forecast-as-fact, and PDF table warnings', () => {
  const baseSource = DEMO_INDIA_EV_BRIEF.sources[0];

  // Unit mismatch: USD Million vs USD Billion
  const unitFail = verifyClaimDeterministically({
    claimText: 'India EV ecosystem reached USD 8.4 million in 2025.',
    claimType: 'estimate',
    numericValues: ['USD 8.4 million'],
    unit: 'USD Million',
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [baseSource],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(unitFail.status, 'unsupported');
  assert.equal(unitFail.unitMatches, false);

  // Numeric distortion: 25.0 vs 8.4
  const numFail = verifyClaimDeterministically({
    claimText: 'India EV ecosystem reached USD 25.0 billion in 2025.',
    claimType: 'estimate',
    numericValues: ['USD 25.0 billion'],
    unit: 'USD Billion',
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [baseSource],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(numFail.status, 'unsupported');
  assert.equal(numFail.numericMatches, false);

  // Local PDF table layout warning downgrades quantitative claim to needs_review
  const pdfWarn = verifyClaimDeterministically({
    claimText: 'India EV sales reached 2.08 million in 2024.',
    claimType: 'fact',
    numericValues: ['2.08 million'],
    unit: 'Million',
    geographicScope: 'India',
    timePeriod: '2024',
    citedSources: [
      {
        ...baseSource,
        sourceType: 'local_pdf',
        url: '/api/kb/documents/KB-NITI-EV-200B-2025/pdf#page=18',
        excerpts: ['Sale of EVs in India went up to 2.08 million in 2024.'],
        warnings: ['potential_table_or_chart_layout'],
      },
    ],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(pdfWarn.status, 'needs_review');
});

test('Phase 3.1 strict numerical verification rejects wrong figures within old 5% tolerance and accepts precision rounding and valid unit conversions', () => {
  const mkSource = (excerpt: string, pubDate = 'May 2025') => ({
    ...DEMO_INDIA_EV_BRIEF.sources[0],
    publicationDate: pubDate,
    excerpts: [excerpt],
    warnings: undefined,
  });

  // 1. Wrong numbers within old 5% tolerance (104 vs 100 GWh, 25% vs 24%, $208 Bn vs $200 Bn, 10.4 vs 10.0)
  const wrong104 = verifyClaimDeterministically({
    claimText: 'Battery demand in India reached 104 GWh in 2025.',
    claimType: 'fact',
    numericValues: ['104 GWh'],
    unit: 'GWh',
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [mkSource('Battery demand in India reached 100 GWh in 2025.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(wrong104.status, 'unsupported');
  assert.equal(wrong104.numericMatches, false);

  const wrong25 = verifyClaimDeterministically({
    claimText: 'EV share of two-wheelers in India stood at 25% in 2025.',
    claimType: 'fact',
    numericValues: ['25%'],
    unit: '%',
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [mkSource('EV share of two-wheelers in India stood at 24% in 2025.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(wrong25.status, 'unsupported');

  const wrong10_4 = verifyClaimDeterministically({
    claimText: 'Electric passenger car penetration reached 10.4% in 2025.',
    claimType: 'fact',
    numericValues: ['10.4%'],
    unit: '%',
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [mkSource('Electric passenger car penetration reached 10.0% in 2025.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(wrong10_4.status, 'unsupported');

  // 2a. Legitimate rounding justified by higher source precision (24.6% -> 25%, 2.46 million -> 2.5 million)
  const validRoundingPct = verifyClaimDeterministically({
    claimText: 'EV share of two-wheelers in India reached 25% in 2025.',
    claimType: 'fact',
    numericValues: ['25%'],
    unit: '%',
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [mkSource('EV share of two-wheelers in India reached 24.6% in 2025.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(validRoundingPct.status, 'supported');

  // Wrong direction rounding (24.6% claimed as 24%) must still fail
  const badRoundingDir = verifyClaimDeterministically({
    claimText: 'EV share of two-wheelers in India reached 24% in 2025.',
    claimType: 'fact',
    numericValues: ['24%'],
    unit: '%',
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [mkSource('EV share of two-wheelers in India reached 24.6% in 2025.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(badRoundingDir.status, 'unsupported');

  // 2b. Legitimate unit conversion ($2.5 billion == USD 2,500 million; 1.5 MW == 1,500 kW)
  const usdConversion = verifyClaimDeterministically({
    claimText: 'India EV financing reached USD 2.5 billion in 2025.',
    claimType: 'fact',
    numericValues: ['USD 2.5 billion'],
    unit: 'USD Billion',
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [mkSource('India EV financing reached USD 2,500 million in 2025.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(usdConversion.status, 'supported');

  const powerConversion = verifyClaimDeterministically({
    claimText: 'Charging hub capacity in Delhi reached 1.5 MW in 2025.',
    claimType: 'fact',
    numericValues: ['1.5 MW'],
    unit: 'MW',
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [mkSource('Charging hub capacity in Delhi reached 1,500 kW in 2025.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(powerConversion.status, 'supported');

  // 2c. Percentages (%) vs percentage points (pp)
  const pctVsPp = verifyClaimDeterministically({
    claimText: 'India EV adoption increased by 5% in 2025.',
    claimType: 'fact',
    numericValues: ['5%'],
    unit: '%',
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [mkSource('India EV adoption increased by 5 percentage points in 2025.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(pctVsPp.status, 'unsupported');

  // 2d. Approximate source figure reported without approximation qualifier
  const approxAsExact = verifyClaimDeterministically({
    claimText: 'India installed 2000 public charging stations in 2025.',
    claimType: 'fact',
    numericValues: ['2000'],
    unit: null,
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [mkSource('India installed approximately 2,000 public charging stations in 2025.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(approxAsExact.status, 'needs_review');
});

test('Phase 3.1 catches wrong geography/period, metric basis, target vs outcome, fabricated sentence co-occurrence, and <25% cross-source conflicts', () => {
  const mkSource = (id: string, excerpt: string, pubDate = 'May 2025') => ({
    ...DEMO_INDIA_EV_BRIEF.sources[0],
    id,
    excerpts: [excerpt],
    publicationDate: pubDate,
    warnings: undefined,
  });

  // 3. Explicit country/period contradictions -> unsupported; ambiguous Global superset -> needs_review
  const geoConflict = verifyClaimDeterministically({
    claimText: 'EV sales share reached 14% in India in 2024.',
    claimType: 'fact',
    numericValues: ['14%'],
    unit: '%',
    geographicScope: 'India',
    timePeriod: '2024',
    citedSources: [mkSource('S1', 'EV sales share reached 14% in Europe in 2024.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(geoConflict.status, 'unsupported');
  assert.equal(geoConflict.scopeMatches, false);

  const ambiguousGlobalSuperset = verifyClaimDeterministically({
    claimText: 'EV sales reached 17 million units in India in 2024.',
    claimType: 'fact',
    numericValues: ['17 million'],
    unit: 'Million',
    geographicScope: 'India',
    timePeriod: '2024',
    citedSources: [mkSource('S1', 'Global electric vehicle sales reached 17 million units in 2024.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(ambiguousGlobalSuperset.status, 'needs_review');

  const periodConflict = verifyClaimDeterministically({
    claimText: 'India EV sales grew 35% in 2023.',
    claimType: 'fact',
    numericValues: ['35%'],
    unit: '%',
    geographicScope: 'India',
    timePeriod: '2023',
    citedSources: [mkSource('S1', 'India EV sales grew 35% in 2024.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(periodConflict.status, 'unsupported');
  assert.equal(periodConflict.periodMatches, false);

  // 4. Metric basis distinction (sales vs registrations vs stock vs production) & vehicle category
  const salesVsStock = verifyClaimDeterministically({
    claimText: 'India EV sales reached 4.5 million units in 2024.',
    claimType: 'fact',
    numericValues: ['4.5 million'],
    unit: 'Million',
    geographicScope: 'India',
    timePeriod: '2024',
    citedSources: [mkSource('S1', 'India cumulative EV stock on the road reached 4.5 million units in 2024.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(salesVsStock.status, 'needs_review');

  const segmentMismatch = verifyClaimDeterministically({
    claimText: 'India electric two-wheeler adoption reached 18% in 2024.',
    claimType: 'fact',
    numericValues: ['18%'],
    unit: '%',
    geographicScope: 'India',
    timePeriod: '2024',
    citedSources: [mkSource('S1', 'India electric buses adoption reached 18% in 2024.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(segmentMismatch.status, 'needs_review');

  // 6. Policy target presented as achieved outcome
  const targetAsOutcome = verifyClaimDeterministically({
    claimText: 'India achieved 30% EV penetration.',
    claimType: 'fact',
    numericValues: ['30%'],
    unit: '%',
    geographicScope: 'India',
    timePeriod: '2030',
    citedSources: [mkSource('S1', 'India sets a policy target of 30% EV penetration by 2030.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(targetAsOutcome.status, 'needs_review');

  // 7. Co-occurrence trap: same number exists in passage in a DIFFERENT sentence/subject
  const coOccurrenceTrap = verifyClaimDeterministically({
    claimText: 'Public charging tariffs in India dropped by 18% in 2024.',
    claimType: 'fact',
    numericValues: ['18%'],
    unit: '%',
    geographicScope: 'India',
    timePeriod: '2024',
    citedSources: [
      mkSource(
        'S1',
        'Highway battery swapping stations expanded rapidly across corridors. Domestic scooter localization rose 18% in 2024 due to PLI rules. Commercial tariff reforms remain under consultation.'
      ),
    ],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.notEqual(coOccurrenceTrap.status, 'supported');

  // Completely unrelated/fabricated citation fails as unsupported
  const fabricatedCitation = verifyClaimDeterministically({
    claimText: 'Green hydrogen aviation turbines accounted for 40% of domestic flights in India.',
    claimType: 'fact',
    numericValues: ['40%'],
    unit: '%',
    geographicScope: 'India',
    timePeriod: '2024',
    citedSources: [mkSource('S1', 'Two-wheeler charging tariff subsidy grew 40% across municipal bus depots.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(fabricatedCitation.status, 'unsupported');

  // 8. Conflicting comparable sources (10.0 vs 11.5 million = 15%, previously missed by 25% threshold)
  const conflict15Pct = verifyClaimDeterministically({
    claimText: 'EV deployment reached 10.0 million vehicles in 2025.',
    claimType: 'fact',
    numericValues: ['10.0 million'],
    unit: 'Million',
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [
      mkSource('S1', 'EV deployment reached 10.0 million vehicles in 2025.'),
      mkSource('S2', 'EV deployment reached 11.5 million vehicles in 2025.'),
    ],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(conflict15Pct.status, 'needs_review');
});

test('validateBriefCitations detects ungrounded numbers introduced during synthesis', () => {
  const hallucinatedSynthesisBrief = {
    ...DEMO_INDIA_EV_BRIEF,
    executiveSummary: 'India EV investment surged to USD 45.9 billion in 2025 [1].',
  };
  const audit = validateBriefCitations(hallucinatedSynthesisBrief);
  assert.equal(audit.valid, false);
  assert.ok(audit.ungroundedSynthesisNumbers.some((u) => u.section === 'executiveSummary'));
});

test('Phase 4 verification flags CLM-012-style warned PDF pages, ambiguous ranges, and <1% cross-source discrepancies as needs_review', () => {
  const mkSource = (id: string, excerpt: string, warnings?: Array<'potential_table_or_chart_layout' | 'garbled_or_ocr_artifacts'>) => ({
    ...DEMO_INDIA_EV_BRIEF.sources[0],
    id,
    excerpts: [excerpt],
    publicationDate: 'May 2025',
    warnings,
  });

  // Non-numeric / temporal claim from table-warned PDF page (like CLM-012) must NOT be Supported
  const warnedNonNumeric = verifyClaimDeterministically({
    claimText: 'PM-eBus Sewa and FAME-II drove public transport EV momentum since 2021 in India.',
    claimType: 'fact',
    numericValues: [],
    unit: null,
    geographicScope: 'India',
    timePeriod: '2021',
    citedSources: [
      mkSource(
        'S-WARN',
        'PM-eBus Sewa and FAME-II drove public transport EV momentum since 2021 in India.',
        ['potential_table_or_chart_layout']
      ),
    ],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(warnedNonNumeric.status, 'needs_review');

  // Ambiguous single-endpoint cherry-picking from a source range
  const rangeCherryPick = verifyClaimDeterministically({
    claimText: 'India EV passenger car cost premium reached 40% over ICE models in 2025.',
    claimType: 'fact',
    numericValues: ['40%'],
    unit: '%',
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [mkSource('S-RNG', 'India EV passenger car cost premium is 25-40% over ICE models in 2025.')],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(rangeCherryPick.status, 'needs_review');

  // Sub-1% non-rounding conflict (30.0% vs 30.2% = 0.67% difference) must still flag needs_review
  const subOnePctConflict = verifyClaimDeterministically({
    claimText: 'India two-wheeler EV share reached 30.0% in 2025.',
    claimType: 'fact',
    numericValues: ['30.0%'],
    unit: '%',
    geographicScope: 'India',
    timePeriod: '2025',
    citedSources: [
      mkSource('S-A', 'India two-wheeler EV share reached 30.0% in 2025.'),
      mkSource('S-B', 'India two-wheeler EV share reached 30.2% in 2025.'),
    ],
    requestedGeography: 'India',
    requestedPeriod: 'Last 5 years',
  });
  assert.equal(subOnePctConflict.status, 'needs_review');

  // Markdown export separates horizon types, Needs Review items, and emits official public URLs instead of localhost links
  const briefWithTargetAndReview = {
    ...DEMO_INDIA_EV_BRIEF,
    sources: [
      {
        ...DEMO_INDIA_EV_BRIEF.sources[0],
        sourceType: 'local_pdf' as const,
        domain: 'local-kb',
        url: '/api/kb/documents/KB-NITI-WRI-IEMI-2025/pdf#page=28',
        pageNumber: 28,
        docId: 'KB-NITI-WRI-IEMI-2025',
        officialUrl: 'https://www.niti.gov.in/sites/default/files/2026-09/India-Electric-Mobility-Index-IEMI-2025.pdf',
      },
    ],
    keyTakeaways: [
      {
        id: 'tk-t',
        text: 'Government targets 30% EV sales by 2030 [1].',
        citationNumbers: [1],
        claimIds: ['CLM-001'],
        claimType: 'projection' as const,
        timeHorizonType: 'policy_target' as const,
      },
    ],
  };
  const md = formatBriefAsMarkdown(briefWithTargetAndReview);
  assert.ok(md.includes('**[Policy Target]**'));
  assert.ok(md.includes('Physical PDF p. 28'));
  assert.ok(md.includes('https://www.niti.gov.in/sites/default/files/2026-09/India-Electric-Mobility-Index-IEMI-2025.pdf'));
  assert.equal(md.includes('127.0.0.1'), false);
  assert.ok(md.includes('Pending Manual Review (Separate from Established Findings)'));
  assert.ok(md.includes('Unique Document'));
  assert.ok(md.includes('not measured factual accuracy'));
});
