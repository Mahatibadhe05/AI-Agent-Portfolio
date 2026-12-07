import { GoogleGenAI, Type } from '@google/genai';
import { EVALUATION_DATASET } from '../src/data/evalDataset';
import {
  computeEvaluationMetrics,
  evaluateClaimAgainstFixtures,
} from '../src/lib/citationEngine';
import { getGeminiMaxRequestsPerRun, getGeminiModelName } from './geminiPipeline';
import type {
  ClaimStatus,
  EvaluationCase,
  EvaluationCaseOutcome,
  EvaluationRunSummary,
} from '../src/types/verifica';

export function runOfflineEvaluationSuite(): EvaluationRunSummary {
  const start = Date.now();
  const outcomes = EVALUATION_DATASET.map((c) => evaluateClaimAgainstFixtures(c));
  const metrics = computeEvaluationMetrics(EVALUATION_DATASET, outcomes);
  const passedCases = outcomes.filter((o) => o.passed).length;

  return {
    runId: `EVR-OFFLINE-${Date.now()}`,
    mode: 'offline_fixture',
    executedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - start),
    totalCases: EVALUATION_DATASET.length,
    passedCases,
    failedCases: EVALUATION_DATASET.length - passedCases,
    metrics,
    outcomes,
    limitations: [
      'Offline fixture evaluations test deterministic claim-verification rules against curated evidence excerpts; they do not measure live web search retrieval recall.',
      'Use "Run Live Gemini Check" to evaluate live LLM verification behavior on compatible test cases when GEMINI_API_KEY is configured.',
    ],
  };
}

export async function runLiveSubsetEvaluationSuite(
  subsetLimit = 6
): Promise<EvaluationRunSummary> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is required to run live Gemini evaluations.');
  }

  const ai = new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const start = Date.now();
  // Select a representative cross-section across failure modes
  const detBaselinePlaceholder = (
    evalCase: EvaluationCase,
    reasoning: string
  ): EvaluationCaseOutcome => ({
    ...evaluateClaimAgainstFixtures(evalCase),
    passed: false,
    reasoning,
  });

  const selectedCases: EvaluationCase[] = [
    EVALUATION_DATASET[0], // correct numerical
    EVALUATION_DATASET[3], // incorrect numerical
    EVALUATION_DATASET[9], // conflicting sources
    EVALUATION_DATASET[14], // geo scope mismatch
    EVALUATION_DATASET[17], // unit mismatch
    EVALUATION_DATASET[23], // abstention / insufficient evidence
  ].slice(0, subsetLimit);

  const outcomes: EvaluationCaseOutcome[] = [];
  const budgetLimit = Math.min(subsetLimit, getGeminiMaxRequestsPerRun());
  let callsUsed = 0;

  for (const evalCase of selectedCases) {
    if (callsUsed >= budgetLimit) {
      outcomes.push({
        ...detBaselinePlaceholder(evalCase, `Strict Gemini request budget (${budgetLimit}) exhausted.`),
      });
      break;
    }
    const detBaseline = evaluateClaimAgainstFixtures(evalCase);
    try {
      callsUsed++;
      const resp = await ai.models.generateContent({
        model: getGeminiModelName(),
        contents: `Requested Scope: ${evalCase.requestedScope}\nRequested Period: ${evalCase.requestedPeriod}\n\nClaim (${evalCase.claimType}): "${evalCase.claimText}" (Numeric: ${evalCase.claimNumericValue}, Unit: ${evalCase.claimUnit}, Geography: ${evalCase.claimGeography}, Period: ${evalCase.claimPeriod})\n\nEvidence Fixtures:\n${JSON.stringify(evalCase.evidenceFixtures, null, 2)}`,
        config: {
          systemInstruction:
            'Evaluate the claim strictly against the provided evidence fixtures. Return "supported" only if meaning, value, unit, geography, period, and fact/forecast framing all match. Return "needs_review" if conflicting, outdated, ambiguous scope, or invalid URL. Return "unsupported" if evidence is missing, unit mismatches, or number is false.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              status: {
                type: Type.STRING,
                enum: ['supported', 'needs_review', 'unsupported'],
              },
              reasoning: { type: Type.STRING },
            },
            required: ['status', 'reasoning'],
          },
        },
      });

      const parsed = JSON.parse((resp.text || '{}').trim()) as {
        status?: string;
        reasoning?: string;
      };
      const predictedStatus: ClaimStatus =
        parsed.status === 'supported' ||
        parsed.status === 'needs_review' ||
        parsed.status === 'unsupported'
          ? parsed.status
          : detBaseline.predictedStatus;

      outcomes.push({
        ...detBaseline,
        predictedStatus,
        passed: predictedStatus === evalCase.expectedStatus,
        reasoning: `[Live Gemini + Guardrail] ${parsed.reasoning || detBaseline.reasoning}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      outcomes.push({
        ...detBaseline,
        passed: false,
        reasoning: `Live evaluation call failed: ${msg}`,
      });
      if (/\b429\b|resource_exhausted|quota|rate\s*limit/i.test(msg)) {
        break; // Immediate termination on quota exhaustion
      }
    }
  }

  const metrics = computeEvaluationMetrics(selectedCases, outcomes);
  const passedCases = outcomes.filter((o) => o.passed).length;

  return {
    runId: `EVR-LIVE-${Date.now()}`,
    mode: 'live_gemini',
    executedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
    totalCases: selectedCases.length,
    passedCases,
    failedCases: selectedCases.length - passedCases,
    metrics,
    outcomes,
    limitations: [
      'Live Gemini evaluation tests a representative 6-case sample covering correct citations, numerical distortion, conflicting sources, scope mismatch, unit mismatch, and abstention to conserve API quota.',
      'Full 25-case coverage is available via the deterministic offline fixture suite.',
    ],
  };
}
