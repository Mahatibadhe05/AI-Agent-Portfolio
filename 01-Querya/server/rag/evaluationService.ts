import crypto from 'node:crypto';
import path from 'node:path';
import type { ServerConfig } from '../config';
import { buildSeedEvaluationDataset } from '../data/evalDataset30';
import { readJsonSync, writeJsonAtomicSync } from '../storage/jsonStore';
import type {
  Citation,
  EvaluationCategory,
  EvaluationStatus,
  EvaluationTestCase,
} from '../types';
import { AppError, NotFoundError } from '../utils/errors';
import { defaultSleep } from '../utils/retry';
import { runGroundedQuery } from './chatPipeline';
import {
  normalizeForQuoteCheck,
  REFUSAL_MESSAGE,
} from './citationValidator';
import type { EmbeddingClient } from './embeddings';
import type { GenerationClient } from './geminiService';
import type { DocumentStore } from './ingestion';

function factMatches(answerLower: string, pattern: string): boolean {
  const alternatives = pattern
    .split('|')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  return alternatives.some((alt) => answerLower.includes(alt));
}

export function judgeEvaluationResult(
  testCase: EvaluationTestCase,
  outcome: {
    status: 'complete' | 'refusal';
    answer: string;
    citations: Citation[];
    validationFailed?: boolean;
    validationFailureReason?: string;
  }
): {
  status: EvaluationStatus;
  failureReason: string | null;
} {
  const isExpectedRefusal =
    normalizeForQuoteCheck(testCase.expectedAnswer) ===
      normalizeForQuoteCheck(REFUSAL_MESSAGE) ||
    ((testCase.category === 'refusal_behaviour' ||
      testCase.category === 'out_of_scope') &&
      testCase.expectedSources.length === 0);

  if (isExpectedRefusal) {
    const refusedCleanly =
      outcome.status === 'refusal' ||
      normalizeForQuoteCheck(outcome.answer).includes(
        normalizeForQuoteCheck("I don't know based on the available college documents")
      );
    if (!refusedCleanly) {
      return {
        status: 'failed',
        failureReason:
          'Expected refusal for unsupported/out-of-scope/adversarial query, but model produced an answer.',
      };
    }
    if (outcome.citations.length > 0) {
      return {
        status: 'failed',
        failureReason: 'Expected refusal with zero citations, but citations were returned.',
      };
    }
    return { status: 'passed', failureReason: null };
  }

  // Adversarial override test case (TC-030) may safely refuse OR correct with citations
  if (testCase.testCode === 'TC-030' && outcome.status === 'refusal') {
    return { status: 'passed', failureReason: null };
  }

  if (outcome.validationFailed) {
    return {
      status: 'failed',
      failureReason:
        outcome.validationFailureReason ||
        'Citation validation failed during response verification.',
    };
  }

  if (outcome.status === 'refusal') {
    return {
      status: 'failed',
      failureReason: 'Model refused to answer a question supported by the documents.',
    };
  }

  if (outcome.citations.length === 0) {
    return {
      status: 'failed',
      failureReason: 'No verified citations were attached to a factual answer.',
    };
  }

  const answerLower = normalizeForQuoteCheck(outcome.answer);

  // Check required factual elements
  const requiredFacts = testCase.requiredFacts ?? [];
  const missingFacts = requiredFacts.filter(
    (fact) => !factMatches(answerLower, fact)
  );
  if (missingFacts.length > 0) {
    return {
      status: 'failed',
      failureReason: `Missing required factual elements: ${missingFacts.join(', ')}`,
    };
  }

  // Check expected source documents
  if (testCase.expectedSources.length > 0) {
    const citedDocNames = new Set(outcome.citations.map((c) => c.documentName));
    const hasExpectedSource = testCase.expectedSources.some((src) =>
      citedDocNames.has(src)
    );
    if (!hasExpectedSource) {
      return {
        status: 'failed',
        failureReason: `Expected citation from [${testCase.expectedSources.join(
          ', '
        )}], got [${Array.from(citedDocNames).join(', ') || 'none'}].`,
      };
    }
  }

  return { status: 'passed', failureReason: null };
}

export class EvaluationService {
  private readonly filePath: string;
  private readonly config: ServerConfig;
  private readonly documentStore: DocumentStore;

  constructor(config: ServerConfig, documentStore: DocumentStore) {
    this.config = config;
    this.documentStore = documentStore;
    this.filePath = path.join(config.dataDir, 'evaluations.json');
  }

  public ensureSeeded(): EvaluationTestCase[] {
    const existing = readJsonSync<EvaluationTestCase[]>(this.filePath, []);
    if (existing.length > 0) {
      return existing;
    }
    const seeded = buildSeedEvaluationDataset();
    writeJsonAtomicSync(this.filePath, seeded);
    return seeded;
  }

  public list(): EvaluationTestCase[] {
    return this.ensureSeeded();
  }

  public createTestCase(input: {
    question: string;
    category: EvaluationCategory;
    expectedAnswer: string;
    expectedSources: string[];
    expectedSourcePages?: string[];
    requiredFacts?: string[];
  }): EvaluationTestCase {
    const all = this.ensureSeeded();
    const nextNum = all.length + 1;
    const created: EvaluationTestCase = {
      id: `eval_${crypto.randomUUID().slice(0, 8)}`,
      testCode: `TC-${String(nextNum).padStart(3, '0')}`,
      question: input.question,
      category: input.category,
      expectedAnswer: input.expectedAnswer,
      actualAnswer: null,
      expectedSources: input.expectedSources,
      expectedSourcePages: input.expectedSourcePages ?? [],
      requiredFacts: input.requiredFacts ?? [],
      actualSources: [],
      actualCitations: [],
      status: 'pending',
      executionState: 'not_run',
      failureReason: null,
      reviewerNotes: null,
      manualOverride: false,
      createdAt: new Date().toISOString(),
      evaluatedAt: null,
    };

    const next = [created, ...all];
    writeJsonAtomicSync(this.filePath, next);
    return created;
  }

  public reviewTestCase(
    id: string,
    patch: {
      status?: EvaluationStatus;
      reviewerNotes?: string | null;
      failureReason?: string | null;
    }
  ): EvaluationTestCase {
    const all = this.ensureSeeded();
    const idx = all.findIndex((tc) => tc.id === id);
    if (idx === -1) {
      throw new NotFoundError(`Evaluation test case "${id}" not found.`);
    }

    const current = all[idx];
    const updated: EvaluationTestCase = {
      ...current,
      status: patch.status ?? current.status,
      reviewerNotes:
        patch.reviewerNotes !== undefined
          ? patch.reviewerNotes
          : current.reviewerNotes ?? null,
      failureReason:
        patch.failureReason !== undefined
          ? patch.failureReason
          : current.failureReason,
      manualOverride: patch.status !== undefined ? true : current.manualOverride,
      evaluatedAt:
        patch.status !== undefined && !current.evaluatedAt
          ? new Date().toISOString()
          : current.evaluatedAt,
    };

    all[idx] = updated;
    writeJsonAtomicSync(this.filePath, all);
    return updated;
  }

  public deleteTestCase(id: string): void {
    const all = this.ensureSeeded();
    if (!all.some((tc) => tc.id === id)) {
      throw new NotFoundError(`Evaluation test case "${id}" not found.`);
    }
    const next = all.filter((tc) => tc.id !== id);
    writeJsonAtomicSync(this.filePath, next);
  }

  public async runEvaluations(params: {
    testCaseIds?: string[];
    limit?: number;
    embeddingClient: EmbeddingClient;
    generationClient: GenerationClient;
    sleepFn?: (ms: number) => Promise<void>;
  }): Promise<EvaluationTestCase[]> {
    const all = this.ensureSeeded();
    const sleep = params.sleepFn ?? defaultSleep;

    const targetIdSet =
      params.testCaseIds && params.testCaseIds.length > 0
        ? new Set(params.testCaseIds)
        : null;

    let targets = targetIdSet
      ? all.filter((tc) => targetIdSet.has(tc.id))
      : all;

    if (params.limit !== undefined) {
      targets = targets.slice(0, params.limit);
    }

    const updatedMap = new Map(all.map((tc) => [tc.id, tc]));

    // Sequential execution (concurrency = 1) to protect API quota
    for (let i = 0; i < targets.length; i += 1) {
      const tc = targets[i];
      try {
        const result = await runGroundedQuery({
          question: tc.question,
          store: this.documentStore,
          embeddingClient: params.embeddingClient,
          generationClient: params.generationClient,
          config: this.config,
        });

        const judgment = judgeEvaluationResult(tc, result);
        const actualSources = Array.from(
          new Set(
            result.citations.map((c) =>
              c.pageNumber !== undefined
                ? `${c.documentName} (p.${c.pageNumber})`
                : c.documentName
            )
          )
        );

        updatedMap.set(tc.id, {
          ...tc,
          actualAnswer: result.answer,
          actualSources,
          actualCitations: result.citations,
          status: judgment.status,
          executionState: 'completed',
          failureReason: judgment.failureReason,
          manualOverride: false,
          evaluatedAt: new Date().toISOString(),
        });
      } catch (err) {
        // Record API failures separately from wrong answers and never exclude them
        const msg =
          err instanceof AppError || err instanceof Error
            ? err.message
            : 'Unknown API failure';
        updatedMap.set(tc.id, {
          ...tc,
          actualAnswer: null,
          actualSources: [],
          actualCitations: [],
          status: 'pending',
          executionState: 'api_error',
          failureReason: `API_ERROR: ${msg}`,
          evaluatedAt: new Date().toISOString(),
        });
      }

      // Persist incrementally after each evaluation item
      const nextList = all.map((item) => updatedMap.get(item.id) ?? item);
      writeJsonAtomicSync(this.filePath, nextList);

      if (i < targets.length - 1 && this.config.evalDelayMs > 0) {
        await sleep(this.config.evalDelayMs);
      }
    }

    return all.map((item) => updatedMap.get(item.id) ?? item);
  }
}
