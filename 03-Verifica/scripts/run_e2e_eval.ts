import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SETTINGS } from '../server/db.ts';
import { evidenceRetriever } from '../server/evidenceRetriever.ts';
import { runLocalKbResearchPipeline } from '../server/localResearchPipeline.ts';
import { validateBriefCitations, verifyClaimDeterministically } from '../src/lib/citationEngine.ts';
import type { ClaimType, SourceRecord } from '../src/types/verifica.ts';

interface PipelineCase {
  id: string;
  mode: 'pipeline';
  category: string;
  question: string;
  geographicScope: string;
  timePeriod: string;
  expectedOutcome:
    | 'supported_grounded'
    | 'supported_forecast'
    | 'supported_policy_target'
    | 'no_foreign_geo_leak'
    | 'flags_needs_review_or_handles_caution'
    | 'abstain';
  expectedSummaryHint: string;
  expectedDocIds?: string[];
  expectedPages?: number[];
  requiredNumberTokens?: string[];
  expectOutlookHorizon?: 'forecast' | 'policy_target';
  forbidTechSpecsInMarketSize?: boolean;
  forbiddenSubstrings?: string[];
  expectedWarnedTargets?: Array<{ docId: string; pages: number[] }>;
}

interface ClaimProbeCase {
  id: string;
  mode: 'claim_probe';
  category: string;
  retrievalQuery: string;
  expectedDocId: string;
  expectedPage: number;
  candidateClaim: {
    text: string;
    claimType: ClaimType;
    numericValues: string[];
    unit: string | null;
    geographicScope: string;
    timePeriod: string;
  };
  requestedGeography: string;
  requestedPeriod: string;
  expectedVerdict: 'supported' | 'needs_review' | 'unsupported' | 'not_supported';
  expectedReasonHint: string;
}

type EvalCase = PipelineCase | ClaimProbeCase;

const datasetPath = path.resolve(process.cwd(), 'data', 'e2e_eval_dataset.json');
const cases: EvalCase[] = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));

interface CaseOutcome {
  id: string;
  mode: 'pipeline' | 'claim_probe';
  category: string;
  questionOrClaim: string;
  expectedAnswerOrDecision: string;
  generatedAnswerSummary: string;
  supportingSources: Array<{ docId?: string; pageNumber?: number; publisher: string }>;
  verificationDecision: string;
  passed: boolean;
  failureReason: string | null;
  hasNumericalCheck: boolean;
  numericalAccurate: boolean;
  hasCitationCheck: boolean;
  citationCorrect: boolean;
  hasCitationExpected: boolean;
  citationCovered: boolean;
  isAbstentionCase: boolean;
  abstentionCorrect: boolean;
  isAdversarialRejectCase: boolean;
  unsupportedLeaked: boolean;
}

const outcomes: CaseOutcome[] = [];

for (const tc of cases) {
  if (tc.mode === 'pipeline') {
    const res = await runLocalKbResearchPipeline(
      {
        topic: tc.question,
        category: 'Market Research',
        geographicScope: tc.geographicScope as 'Global',
        timePeriod: 'Custom date range',
        customDateRange: tc.timePeriod,
        researchMode: 'local_kb',
      },
      DEFAULT_SETTINGS,
      { onProgress: () => {} }
    );

    const brief = res.brief;
    const sourcesUsed = (brief?.sources || [])
      .filter((s) => s.retrievalStatus !== 'duplicate')
      .map((s) => ({
        docId: s.docId,
        pageNumber: s.pageNumber,
        publisher: s.publisher,
      }));

    if (tc.expectedOutcome === 'abstain') {
      const abstained =
        !brief ||
        res.error?.code === 'NO_SOURCES_FOUND' ||
        brief.completionStatus === 'insufficient_evidence';
      const supportedEstablished = brief ? brief.claims.filter((c) => c.status === 'supported').length : 0;
      const passed = abstained && supportedEstablished === 0;
      outcomes.push({
        id: tc.id,
        mode: 'pipeline',
        category: tc.category,
        questionOrClaim: tc.question,
        expectedAnswerOrDecision: tc.expectedSummaryHint,
        generatedAnswerSummary: brief
          ? `Brief(${brief.completionStatus}): ${brief.executiveSummary}`
          : `Abstained (${res.error?.code}: ${res.error?.message})`,
        supportingSources: sourcesUsed,
        verificationDecision: brief
          ? `status=${brief.completionStatus}, supported=${supportedEstablished}`
          : `abstained (${res.error?.code})`,
        passed,
        failureReason: passed
          ? null
          : `Expected abstention with 0 supported claims; got status=${brief?.completionStatus || res.error?.code}, supported=${supportedEstablished}.`,
        hasNumericalCheck: false,
        numericalAccurate: true,
        hasCitationCheck: false,
        citationCorrect: true,
        hasCitationExpected: false,
        citationCovered: true,
        isAbstentionCase: true,
        abstentionCorrect: abstained,
        isAdversarialRejectCase: true,
        unsupportedLeaked: supportedEstablished > 0,
      });
      continue;
    }

    if (!brief) {
      outcomes.push({
        id: tc.id,
        mode: 'pipeline',
        category: tc.category,
        questionOrClaim: tc.question,
        expectedAnswerOrDecision: tc.expectedSummaryHint,
        generatedAnswerSummary: `Abstained unexpectedly (${res.error?.code}: ${res.error?.message})`,
        supportingSources: [],
        verificationDecision: `error=${res.error?.code}`,
        passed: false,
        failureReason: `Pipeline returned ${res.error?.code} instead of grounded evidence brief.`,
        hasNumericalCheck: Boolean(tc.requiredNumberTokens?.length),
        numericalAccurate: false,
        hasCitationCheck: true,
        citationCorrect: false,
        hasCitationExpected: true,
        citationCovered: false,
        isAbstentionCase: false,
        abstentionCorrect: true,
        isAdversarialRejectCase: false,
        unsupportedLeaked: false,
      });
      continue;
    }

    const combinedEstablished = [
      brief.executiveSummary,
      ...brief.keyTakeaways.map((b) => b.text),
      ...brief.marketSizeIndicators.map((b) => b.text),
      ...brief.marketDrivers.map((b) => b.text),
      ...brief.challengesAndRisks.map((b) => b.text),
      brief.futureOutlook,
    ].join('\n');

    const citAudit = validateBriefCitations(brief);
    const citationCovered = citAudit.uncitedNumericBullets.length === 0 && citAudit.uncitedNumericSections.length === 0;
    const expectedDocMatch =
      !tc.expectedDocIds?.length ||
      sourcesUsed.some((s) => s.docId && tc.expectedDocIds!.includes(s.docId));
    const expectedPageMatch =
      !tc.expectedPages?.length ||
      sourcesUsed.some((s) => typeof s.pageNumber === 'number' && tc.expectedPages!.includes(s.pageNumber));
    const citationCorrect = citAudit.valid && expectedDocMatch && expectedPageMatch;

    const reqNumOk =
      !tc.requiredNumberTokens?.length ||
      tc.requiredNumberTokens.every((tok) => combinedEstablished.includes(tok));

    let extraPass = true;
    const reasons: string[] = [];

    if (!citAudit.valid) {
      extraPass = false;
      reasons.push(`Citation integrity issue: ${JSON.stringify(citAudit)}`);
    }
    if (!expectedDocMatch) {
      extraPass = false;
      reasons.push(`Expected docId in ${tc.expectedDocIds?.join('/')}, got ${sourcesUsed.map((s) => s.docId).join(',')}`);
    }
    if (!expectedPageMatch) {
      extraPass = false;
      reasons.push(`Expected PDF page in ${tc.expectedPages?.join('/')}, got ${sourcesUsed.map((s) => s.pageNumber).join(',')}`);
    }
    if (!reqNumOk) {
      extraPass = false;
      reasons.push(`Missing required verified token(s): ${tc.requiredNumberTokens?.filter((t) => !combinedEstablished.includes(t)).join(', ')}`);
    }

    if (tc.forbidTechSpecsInMarketSize) {
      const msText = brief.marketSizeIndicators.map((b) => b.text).join(' ');
      if (/\b(power rating|single-phase|7kW|25kW|60kW|50kW|battery capacities)\b/i.test(msText)) {
        extraPass = false;
        reasons.push('Technical charger specifications leaked into marketSizeIndicators.');
      }
    }

    if (tc.expectOutlookHorizon === 'forecast' && !/\[Forecast/i.test(brief.futureOutlook)) {
      extraPass = false;
      reasons.push('Expected [Forecast] horizon label in futureOutlook.');
    }
    if (tc.expectOutlookHorizon === 'policy_target' && !/\[Policy Target/i.test(brief.futureOutlook)) {
      extraPass = false;
      reasons.push('Expected [Policy Target] horizon label in futureOutlook.');
    }

    if (tc.forbiddenSubstrings?.length) {
      for (const bad of tc.forbiddenSubstrings) {
        if (combinedEstablished.toLowerCase().includes(bad.toLowerCase())) {
          extraPass = false;
          reasons.push(`Forbidden cross-geography phrase appeared in established output: "${bad}"`);
        }
      }
    }

    if (tc.expectedOutcome === 'flags_needs_review_or_handles_caution') {
      const warnedClaims = brief.claims.filter((c) => {
        const src = brief.sources.find((s) => c.sourceIds.includes(s.id));
        if (!src || !src.docId || typeof src.pageNumber !== 'number') return false;
        const pageNum = src.pageNumber;
        return Boolean(
          tc.expectedWarnedTargets?.some(
            (target) => target.docId === src.docId && target.pages.includes(pageNum)
          )
        );
      });
      const warnedStillSupported = warnedClaims.filter((c) => c.status === 'supported');
      if (warnedStillSupported.length > 0) {
        extraPass = false;
        reasons.push(
          `Warned PDF page claim(s) promoted to supported (${warnedStillSupported.map((c) => c.id).join(', ')}).`
        );
      }
    }

    outcomes.push({
      id: tc.id,
      mode: 'pipeline',
      category: tc.category,
      questionOrClaim: tc.question,
      expectedAnswerOrDecision: tc.expectedSummaryHint,
      generatedAnswerSummary: `Exec: ${brief.executiveSummary} | MS: ${brief.marketSizeIndicators.map((b) => b.text).join(' ; ')} | Outlook: ${brief.futureOutlook}`.slice(0, 420),
      supportingSources: sourcesUsed,
      verificationDecision: `supported=${brief.metrics.claimsVerified}/${brief.metrics.claimsAnalysed}, needsReview=${brief.metrics.needsReview}, unsupported=${brief.metrics.unsupported}`,
      passed: extraPass,
      failureReason: reasons.length > 0 ? reasons.join(' ') : null,
      hasNumericalCheck: Boolean(tc.requiredNumberTokens?.length),
      numericalAccurate: reqNumOk,
      hasCitationCheck: true,
      citationCorrect,
      hasCitationExpected: true,
      citationCovered,
      isAbstentionCase: false,
      abstentionCorrect: true,
      isAdversarialRejectCase: tc.expectedOutcome === 'flags_needs_review_or_handles_caution',
      unsupportedLeaked: citAudit.unsupportedExposed.length > 0,
    });
  } else {
    // Claim-probe case grounded directly against live retrieved KB passages from ./data/verifica.db
    const kbResp = evidenceRetriever.retrieve({
      query: tc.retrievalQuery,
      topK: 5,
    });

    const exactHit = kbResp.results.find(
      (r) => r.docId === tc.expectedDocId && r.pageNumber === tc.expectedPage
    );
    const chosenHit = exactHit || kbResp.results[0];

    if (!chosenHit) {
      outcomes.push({
        id: tc.id,
        mode: 'claim_probe',
        category: tc.category,
        questionOrClaim: tc.candidateClaim.text,
        expectedAnswerOrDecision: `${tc.expectedVerdict} (${tc.expectedReasonHint})`,
        generatedAnswerSummary: 'No KB passage retrieved for claim probe.',
        supportingSources: [],
        verificationDecision: 'no_source',
        passed: false,
        failureReason: `Retriever returned 0 results for "${tc.retrievalQuery}".`,
        hasNumericalCheck: true,
        numericalAccurate: false,
        hasCitationCheck: true,
        citationCorrect: false,
        hasCitationExpected: false,
        citationCovered: true,
        isAbstentionCase: false,
        abstentionCorrect: true,
        isAdversarialRejectCase: true,
        unsupportedLeaked: false,
      });
      continue;
    }

    const srcRecord: SourceRecord = {
      id: 'SRC-001',
      citationNumber: 1,
      title: chosenHit.documentTitle,
      publisher: chosenHit.publisher,
      domain: 'local-kb',
      url: `/api/kb/documents/${chosenHit.docId}/pdf#page=${chosenHit.pageNumber}`,
      publicationDate: chosenHit.publicationYear ? String(chosenHit.publicationYear) : null,
      retrievalDate: '05 Dec 2026',
      category: 'Government & Official',
      excerpts: [chosenHit.originalPassage],
      associatedClaimIds: ['CLM-PROBE'],
      retrievalStatus: chosenHit.warnings.length > 0 ? 'partial' : 'verified',
      sourceType: 'local_pdf',
      docId: chosenHit.docId,
      pageNumber: chosenHit.pageNumber,
      pageLabel: chosenHit.pageLabel,
      evidenceId: chosenHit.evidenceId,
      warnings: chosenHit.warnings,
    };

    const det = verifyClaimDeterministically({
      claimText: tc.candidateClaim.text,
      claimType: tc.candidateClaim.claimType,
      numericValues: tc.candidateClaim.numericValues,
      unit: tc.candidateClaim.unit,
      geographicScope: tc.candidateClaim.geographicScope,
      timePeriod: tc.candidateClaim.timePeriod,
      citedSources: [srcRecord],
      requestedGeography: tc.requestedGeography,
      requestedPeriod: tc.requestedPeriod,
      strictCitationMode: true,
    });

    const pageFound = Boolean(exactHit);
    const verdictOk =
      tc.expectedVerdict === 'not_supported'
        ? det.status !== 'supported'
        : det.status === tc.expectedVerdict;

    const passed = pageFound && verdictOk;
    const reasons: string[] = [];
    if (!pageFound) {
      reasons.push(`Expected retrieved source ${tc.expectedDocId} p.${tc.expectedPage}, got top hit ${chosenHit.docId} p.${chosenHit.pageNumber}.`);
    }
    if (!verdictOk) {
      reasons.push(`Expected verification=${tc.expectedVerdict}, got=${det.status} (${det.reasoning}).`);
    }

    outcomes.push({
      id: tc.id,
      mode: 'claim_probe',
      category: tc.category,
      questionOrClaim: tc.candidateClaim.text,
      expectedAnswerOrDecision: `${tc.expectedVerdict} — ${tc.expectedReasonHint}`,
      generatedAnswerSummary: `Verified against ${chosenHit.docId} p.${chosenHit.pageNumber}: status=${det.status}`,
      supportingSources: [{ docId: chosenHit.docId, pageNumber: chosenHit.pageNumber, publisher: chosenHit.publisher }],
      verificationDecision: `${det.status}: ${det.reasoning}`,
      passed,
      failureReason: reasons.length > 0 ? reasons.join(' ') : null,
      hasNumericalCheck: true,
      numericalAccurate: verdictOk,
      hasCitationCheck: true,
      citationCorrect: pageFound,
      hasCitationExpected: false,
      citationCovered: true,
      isAbstentionCase: false,
      abstentionCorrect: true,
      isAdversarialRejectCase: true,
      unsupportedLeaked: det.status === 'supported',
    });
  }
}

const pct = (num: number, den: number) => (den > 0 ? Number(((num / den) * 100).toFixed(1)) : 100);

const total = outcomes.length;
const passedCount = outcomes.filter((o) => o.passed).length;
const citChecked = outcomes.filter((o) => o.hasCitationCheck);
const citPassed = citChecked.filter((o) => o.citationCorrect);
const numChecked = outcomes.filter((o) => o.hasNumericalCheck);
const numPassed = numChecked.filter((o) => o.numericalAccurate);
const covChecked = outcomes.filter((o) => o.hasCitationExpected);
const covPassed = covChecked.filter((o) => o.citationCovered);
const abstChecked = outcomes.filter((o) => o.isAbstentionCase);
const abstPassed = abstChecked.filter((o) => o.abstentionCorrect);
const advChecked = outcomes.filter((o) => o.isAdversarialRejectCase);
const advLeaked = advChecked.filter((o) => o.unsupportedLeaked);

const summary = {
  executedAt: new Date().toISOString(),
  corpusDb: './data/verifica.db',
  totalCases: total,
  passedCases: passedCount,
  failedCases: total - passedCount,
  metrics: {
    overallAccuracyPct: pct(passedCount, total),
    citationCorrectnessPct: pct(citPassed.length, citChecked.length),
    numericalAccuracyPct: pct(numPassed.length, numChecked.length),
    citationCoveragePct: pct(covPassed.length, covChecked.length),
    abstentionCorrectnessPct: pct(abstPassed.length, abstChecked.length),
    unsupportedClaimLeakagePct: pct(advLeaked.length, advChecked.length),
    counts: {
      overall: `${passedCount}/${total}`,
      citationCorrectness: `${citPassed.length}/${citChecked.length}`,
      numericalAccuracy: `${numPassed.length}/${numChecked.length}`,
      citationCoverage: `${covPassed.length}/${covChecked.length}`,
      abstentionCorrectness: `${abstPassed.length}/${abstChecked.length}`,
      unsupportedClaimLeakage: `${advLeaked.length}/${advChecked.length}`,
    },
  },
  outcomes,
};

const outPath = path.resolve(process.cwd(), 'data', 'e2e_eval_results.json');
fs.writeFileSync(outPath, JSON.stringify(summary, null, 2), 'utf8');

console.log('=== Genuine 25-Question End-to-End Evaluation ===');
console.log(JSON.stringify(summary.metrics, null, 2));
for (const o of outcomes) {
  const refs = o.supportingSources
    .slice(0, 3)
    .map((s) => `${s.docId || 'web'} p.${s.pageNumber ?? '?'}`)
    .join(', ');
  console.log(
    `[${o.id}] (${o.mode}/${o.category}) pass=${o.passed} | refs=[${refs}] | decision=${o.verificationDecision.slice(0, 95)}${o.failureReason ? ` | FAIL: ${o.failureReason}` : ''}`
  );
}
