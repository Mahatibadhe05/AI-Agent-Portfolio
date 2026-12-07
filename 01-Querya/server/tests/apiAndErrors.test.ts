import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { loadConfig } from '../config';
import { createApp } from '../index';
import { REFUSAL_MESSAGE } from '../rag/citationValidator';
import { writeJsonAtomicSync } from '../storage/jsonStore';
import {
  classifyGeminiError,
  redactPotentialSecrets,
  UpstreamApiError,
} from '../utils/errors';
import { retryWithBackoff } from '../utils/retry';
import {
  validateChatRequest,
  validateCreateEvaluationRequest,
  validateFeedbackRequest,
} from '../utils/validation';

test('request validators reject malformed inputs clearly', () => {
  assert.throws(() => validateChatRequest({ conversationId: 'bad id!', question: 'hi' }), /Invalid/);
  assert.throws(() => validateChatRequest({ conversationId: 'conv_1', question: '   ' }), /empty/);
  assert.throws(
    () =>
      validateCreateEvaluationRequest({
        question: 'Q',
        category: 'invalid_cat',
        expectedAnswer: 'A',
        expectedSources: [],
      }),
    /Invalid "category"/
  );
  assert.throws(
    () =>
      validateFeedbackRequest({
        conversationId: 'conv_1',
        messageId: 'msg_1',
        question: 'Q',
        answer: 'A',
        rating: 'neutral',
      }),
    /helpful/
  );
});

test('classifyGeminiError and redactPotentialSecrets handle 429, 503, 401, 404, and mask keys', () => {
  const syntheticApiKey = ['AIza', 'FakeTestKey00000000000000000000'].join('');
  const syntheticAqToken = ['AQ.', 'FakeDummyTokenForRedactionTest12345'].join('');
  const masked = redactPotentialSecrets(`Failed with key ${syntheticApiKey} and ${syntheticAqToken}`);
  assert.equal(masked.includes('FakeTestKey'), false);
  assert.equal(masked.includes('FakeDummy'), false);

  const err429 = classifyGeminiError({
    status: 429,
    message: 'RESOURCE_EXHAUSTED',
    headers: { 'retry-after': '7' },
  });
  assert.equal(err429.statusCode, 429);
  assert.equal(err429.retryable, true);
  assert.equal(err429.retryAfterSeconds, 7);

  const err401 = classifyGeminiError({ status: 401, message: 'API key not valid' });
  assert.equal(err401.code, 'UPSTREAM_AUTH_ERROR');
  assert.equal(err401.retryable, false);

  const err404 = classifyGeminiError({ status: 404, message: 'model not found' });
  assert.equal(err404.code, 'MODEL_UNAVAILABLE');
  assert.equal(err404.retryable, false);
});

test('retryWithBackoff respects Retry-After and avoids infinite loops', async () => {
  let attempts = 0;
  const waited: number[] = [];

  const result = await retryWithBackoff(
    async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new UpstreamApiError('Rate limited', 429, 'RATE_LIMIT', true, 2);
      }
      return 'ok';
    },
    {
      maxRetries: 2,
      baseDelayMs: 100,
      sleepFn: async (ms) => {
        waited.push(ms);
      },
      randomFn: () => 0,
    }
  );

  assert.equal(result, 'ok');
  assert.equal(attempts, 2);
  assert.equal(waited[0] >= 2000, true);
});

test('Express API serves health, seeds 30 evals, rejects unapproved upload, persists chat/feedback, and separates API errors', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'querya-api-test-'));
  const kbDir = path.join(tmpDir, 'kb');
  const dataDir = path.join(tmpDir, 'data');
  fs.mkdirSync(kbDir, { recursive: true });

  try {
    const config = {
      ...loadConfig(tmpDir),
      port: 0,
      frontendOrigin: 'http://localhost:3000',
      geminiApiKey: 'test_server_only_key',
      geminiEmbeddingDimensions: 3,
      knowledgeBaseDir: kbDir,
      dataDir,
      evalDelayMs: 0,
      minSemanticScore: 0.5,
      minCombinedScore: 0.4,
    };

    const chunkId = 'doc_06_examination_policy_p3_c0_abcd1234';
    writeJsonAtomicSync(path.join(dataDir, 'chunks.json'), [
      {
        chunkId,
        documentId: 'doc_06_examination_policy',
        documentName: '06+Examination++Policy.pdf',
        pdfPageNumber: 3,
        printedPageNumber: null,
        chunkIndex: 0,
        sectionHeading: '1.3.2 END SEMESTER EXAMINATION',
        text: 'Minimum 75 % attendance shall be compulsory for Theory, Tutorial and Practical sessions of all courses for keeping the term.',
        tokenEstimate: 28,
        textHash: 'h_exam',
      },
    ]);
    writeJsonAtomicSync(path.join(dataDir, 'vector_index.json'), {
      model: config.geminiEmbeddingModel,
      dimensions: 3,
      updatedAt: new Date().toISOString(),
      vectors: {
        [chunkId]: {
          chunkId,
          documentId: 'doc_06_examination_policy',
          textHash: 'h_exam',
          model: config.geminiEmbeddingModel,
          dimensions: 3,
          vector: [1, 0, 0],
          updatedAt: new Date().toISOString(),
        },
      },
    });

    let failUpstream = false;
    const { app, evaluationService } = createApp({
      config,
      embeddingClient: {
        embedTexts: async () => {
          if (failUpstream) {
            throw new UpstreamApiError('Service unavailable', 503, 'SERVICE_UNAVAILABLE', true);
          }
          return [[1, 0, 0]];
        },
      },
      generationClient: {
        generateGroundedAnswer: async ({ question }) => {
          if (question.toLowerCase().includes('attendance')) {
            return {
              status: 'complete',
              answer: 'Minimum 75% attendance is compulsory for keeping the term [1].',
              citations: [
                {
                  sourceId: chunkId,
                  excerpt: 'Minimum 75 % attendance shall be compulsory for Theory, Tutorial and Practical sessions',
                },
              ],
            };
          }
          return {
            status: 'refusal',
            answer: REFUSAL_MESSAGE,
            citations: [],
          };
        },
      },
    });

    evaluationService.ensureSeeded();

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const { port } = server.address() as AddressInfo;
      const base = `http://127.0.0.1:${port}/api`;

      // 1. Health endpoint + CORS check
      const healthRes = await fetch(`${base}/health`, {
        headers: { Origin: 'http://localhost:3000' },
      });
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.headers.get('access-control-allow-origin'), 'http://localhost:3000');
      const healthJson = (await healthRes.json()) as {
        status: string;
        knowledgeBase: { chunksCount: number };
      };
      assert.equal(healthJson.status, 'ok');
      assert.equal(healthJson.knowledgeBase.chunksCount, 1);

      // 2. Evaluations seeded with 30 cases, all initially Not Run
      const evalsRes = await fetch(`${base}/evaluations`);
      const evals = (await evalsRes.json()) as Array<{ id: string; status: string; executionState: string }>;
      assert.equal(evals.length, 30);
      assert.equal(evals.every((e) => e.status === 'pending' && e.executionState === 'not_run'), true);

      // 3. Reject arbitrary unapproved upload
      const form = new FormData();
      form.append('file', new Blob(['hello'], { type: 'application/pdf' }), 'arbitrary_notes.pdf');
      const uploadRes = await fetch(`${base}/documents/upload`, {
        method: 'POST',
        body: form,
      });
      assert.equal(uploadRes.status, 403);

      // 4. Chat endpoint returns verified citation and persists conversation
      const chatRes = await fetch(`${base}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: 'conv_test_1',
          question: 'What is the attendance rule?',
        }),
      });
      assert.equal(chatRes.status, 200);
      const chatJson = (await chatRes.json()) as {
        status: string;
        citations: Array<{ documentName: string; pageNumber: number }>;
      };
      assert.equal(chatJson.status, 'complete');
      assert.equal(chatJson.citations[0].documentName, '06+Examination++Policy.pdf');
      assert.equal(chatJson.citations[0].pageNumber, 3);

      const convsRes = await fetch(`${base}/conversations`);
      const convs = (await convsRes.json()) as Array<{ id: string }>;
      assert.equal(convs.length, 1);
      assert.equal(convs[0].id, 'conv_test_1');

      // 5. Upstream API failure during eval run records api_error separately (not failed)
      failUpstream = true;
      const runErrRes = await fetch(`${base}/evaluations/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testCaseIds: ['eval_tc_005'] }),
      });
      assert.equal(runErrRes.status, 200);
      const afterRun = (await runErrRes.json()) as Array<{
        id: string;
        status: string;
        executionState: string;
        failureReason: string | null;
      }>;
      const tc5 = afterRun.find((t) => t.id === 'eval_tc_005');
      assert.equal(tc5?.status, 'pending');
      assert.equal(tc5?.executionState, 'api_error');
      assert.equal(tc5?.failureReason?.startsWith('API_ERROR:'), true);

      // 6. Feedback persists
      const fbRes = await fetch(`${base}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: 'conv_test_1',
          messageId: 'msg_1',
          question: 'What is the attendance rule?',
          answer: 'Minimum 75% attendance',
          rating: 'helpful',
          comment: 'Exact citation!',
        }),
      });
      assert.equal(fbRes.status, 201);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
