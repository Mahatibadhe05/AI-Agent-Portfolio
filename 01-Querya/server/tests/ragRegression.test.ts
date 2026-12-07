import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../config';
import { runGroundedQuery } from '../rag/chatPipeline';
import {
  isQuoteSupportedInChunk,
  normalizeForQuoteCheck,
  REFUSAL_MESSAGE,
  validateModelResponse,
} from '../rag/citationValidator';
import { buildGroundedPrompt, SYSTEM_INSTRUCTION } from '../rag/geminiService';
import { DocumentStore } from '../rag/ingestion';
import {
  computeLexicalScore,
  isStructuralCoverOrTocChunk,
  normalizeStudentQuery,
  rankChunksByVectorsAndKeywords,
} from '../rag/retrieval';
import { writeJsonAtomicSync } from '../storage/jsonStore';
import type { ChatMessage, RetrievedChunk, TextChunk, VectorIndexFile } from '../types';
import { checkPortAvailable } from '../../scripts/dev-all.mjs';

const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, process.env.QUERYA_DATA_DIR || 'data');
const REAL_CHUNKS_PATH = path.join(DATA_DIR, 'chunks.json');
const REAL_VECTORS_PATH = path.join(DATA_DIR, 'vector_index.json');

function hasRealCorpus(): boolean {
  return fs.existsSync(REAL_CHUNKS_PATH) && fs.existsSync(REAL_VECTORS_PATH);
}

function loadRealCorpus(): { chunks: TextChunk[]; vectorIndex: VectorIndexFile } {
  const chunks = JSON.parse(fs.readFileSync(REAL_CHUNKS_PATH, 'utf-8')) as TextChunk[];
  const vectorIndex = JSON.parse(fs.readFileSync(REAL_VECTORS_PATH, 'utf-8')) as VectorIndexFile;
  return { chunks, vectorIndex };
}

function buildSyntheticFixtures(): {
  chunks: TextChunk[];
  vectorIndex: VectorIndexFile;
  examP1Cover: TextChunk;
  examP2Preamble: TextChunk;
  examP3: TextChunk;
  examP4: TextChunk;
  examP5: TextChunk;
  libP2Toc: TextChunk;
  libP10: TextChunk;
} {
  const mk = (
    chunkId: string,
    documentId: string,
    documentName: string,
    pdfPageNumber: number,
    chunkIndex: number,
    sectionHeading: string | null,
    text: string,
    tokenEstimate = 140
  ): TextChunk => ({
    chunkId,
    documentId,
    documentName,
    pdfPageNumber,
    printedPageNumber: null,
    chunkIndex,
    sectionHeading,
    text,
    tokenEstimate,
    textHash: `h_${chunkId}`,
  });

  const examP1Cover = mk(
    'syn_exam_p1',
    'doc_06_examination_policy',
    '06+Examination++Policy.pdf',
    1,
    0,
    null,
    'Examination Manual Part I/V.01_21 0 of 54\nK J Somaiya Institute of Engineering and Information Technology\nSion, Mumbai\nPART I',
    55
  );
  const examP2Preamble = mk(
    'syn_exam_p2',
    'doc_06_examination_policy',
    '06+Examination++Policy.pdf',
    2,
    0,
    null,
    'Objectives and Preamble\nAssessment of student learning should follow transparent regulations across the institution.',
    140
  );
  const examP3 = mk(
    'syn_exam_p3_c1',
    'doc_06_examination_policy',
    '06+Examination++Policy.pdf',
    3,
    1,
    '1.3.2 END SEMESTER EXAMINATION (ESE):',
    'CA – 40 %\nESE – 60\nMinimum 75 % attendance shall be compulsory for Theory, Tutorial and Practical sessions of all courses for keeping the term.',
    220
  );
  const examP4 = mk(
    'syn_exam_p4',
    'doc_06_examination_policy',
    '06+Examination++Policy.pdf',
    4,
    0,
    'Chapter 1: Choice Based Credit and Grading System (CBCGS)',
    'Allocation for UG Examination (B. Tech.)\n85.00 and above O 10 Outstanding\n50.00 – 59.99 D 6 Fair\n45.00 – 49.99 E 5 Average\n40.00 – 44.99 P 4 Pass\nLess than 40 F 0 Fail',
    190
  );
  const examP5 = mk(
    'syn_exam_p5',
    'doc_06_examination_policy',
    '06+Examination++Policy.pdf',
    5,
    0,
    'Chapter 1: Choice Based Credit and Grading System (CBCGS)',
    'Allocation for PG Examination (M. Tech.)\n85.00 and above O 10 Outstanding\n55.00 – 59.99 D 6 Fair\n50.00 – 54.99 E 5 Average\n45.00 – 49.99 P 4 Pass\nLess than 45.00 F 0 Fail',
    140
  );
  const libP2Toc = mk(
    'syn_lib_p2',
    'doc_07_library_manual',
    '07+Handbook+Library+Manual+April+2022.pdf',
    2,
    0,
    'INDEX',
    'INDEX\nSr. No. Description Page No.\n7.1 Vision 7-3\n7.2 Mission 7-3\n7.3 Library Profile 7-4\n7.4 Advisory Committee 7-5\n7.5 Sections 7-6',
    108
  );
  const libP10 = mk(
    'syn_lib_p10',
    'doc_07_library_manual',
    '07+Handbook+Library+Manual+April+2022.pdf',
    10,
    0,
    '7.5.4 Circulation Section :',
    'they will be issued a fresh replacement card on a payment of Rs.50/- per card.',
    210
  );

  const chunks = [examP1Cover, examP2Preamble, examP3, examP4, examP5, libP2Toc, libP10];
  const vectors: VectorIndexFile['vectors'] = {};
  for (const ch of chunks) {
    vectors[ch.chunkId] = {
      chunkId: ch.chunkId,
      documentId: ch.documentId,
      textHash: ch.textHash,
      model: 'gemini-embedding-001',
      dimensions: 3,
      vector: ch.documentId === 'doc_06_examination_policy' ? [0.95, 0.05, 0] : [0.05, 0.95, 0],
      updatedAt: '2026-12-04T00:00:00.000Z',
    };
  }
  const vectorIndex: VectorIndexFile = {
    model: 'gemini-embedding-001',
    dimensions: 3,
    updatedAt: '2026-12-04T00:00:00.000Z',
    vectors,
  };

  return { chunks, vectorIndex, examP1Cover, examP2Preamble, examP3, examP4, examP5, libP2Toc, libP10 };
}

function makeAverageVector(vectors: number[][]): number[] {
  const dims = vectors[0].length;
  const sum = new Array<number>(dims).fill(0);
  for (const vec of vectors) {
    for (let i = 0; i < dims; i += 1) {
      sum[i] += vec[i];
    }
  }
  return sum.map((v) => v / vectors.length);
}

test('normalizes KJSIT acronym and scores examination/library/facilities queries cleanly', () => {
  assert.equal(
    normalizeStudentQuery('What is the grading system followed at KJSIT?'),
    'What is the grading system followed at KJSIEIT?'
  );
  assert.equal(
    normalizeStudentQuery('For 10 pointer how much % marks required?'),
    'For 10 grade points how much percent marks required?'
  );

  // Concept synonym groups match real chunk phrasing without diluting denominator
  const examRuleScore = computeLexicalScore(
    'What are the examination rules?',
    'Minimum 75 % attendance shall be compulsory. Weightage CA 40 % ESE 60'
  );
  assert.ok(examRuleScore >= 0.85, `Expected exam rule lexical score >= 0.85, got ${examRuleScore}`);

  const facilitiesScore = computeLexicalScore(
    'What facilities are available in the college?',
    'K J S I E I T Digital Library wi-fi facility at college campus'
  );
  assert.ok(facilitiesScore >= 0.8, `Expected facilities lexical score >= 0.8, got ${facilitiesScore}`);
});

test('per-page chunk diversity prevents single-page chunks from crowding out UG/PG grading tables (local corpus)', (t) => {
  if (!hasRealCorpus()) {
    t.skip('Local data/chunks.json and vector_index.json not present (excluded from public Git repo; run npm run ingest -- --embed).');
    return;
  }
  const { chunks, vectorIndex } = loadRealCorpus();
  const examChunks = chunks.filter((c) => c.documentId === 'doc_06_examination_policy');
  const p3Vecs = examChunks
    .filter((c) => c.pdfPageNumber === 3)
    .map((c) => vectorIndex.vectors[c.chunkId].vector);
  const p4Vec = vectorIndex.vectors[
    examChunks.find((c) => c.pdfPageNumber === 4)!.chunkId
  ].vector;
  const p5Vec = vectorIndex.vectors[
    examChunks.find((c) => c.pdfPageNumber === 5)!.chunkId
  ].vector;

  const queryVec = makeAverageVector([...p3Vecs, p4Vec, p5Vec]);
  const ranked = rankChunksByVectorsAndKeywords({
    query: normalizeStudentQuery('What is the difference between UG and PG grading?'),
    queryVector: queryVec,
    chunks,
    vectorIndex,
    topK: 6,
    minSemanticScore: 0.35,
    minCombinedScore: 0.30,
    expectedDimensions: 768,
  });

  const page3Count = ranked.chunks.filter(
    (r) => r.chunk.documentId === 'doc_06_examination_policy' && r.chunk.pdfPageNumber === 3
  ).length;
  const hasPage4 = ranked.chunks.some(
    (r) => r.chunk.documentId === 'doc_06_examination_policy' && r.chunk.pdfPageNumber === 4
  );
  const hasPage5 = ranked.chunks.some(
    (r) => r.chunk.documentId === 'doc_06_examination_policy' && r.chunk.pdfPageNumber === 5
  );

  assert.ok(page3Count <= 2, `Expected at most 2 chunks from page 3, got ${page3Count}`);
  assert.equal(hasPage4, true, 'Expected UG grading table (page 4) in top results');
  assert.equal(hasPage5, true, 'Expected PG grading table (page 5) in top results');
});

test('citationValidator accepts normalized PDF dashes and bullet characters while preserving strict quote checks', () => {
  assert.equal(normalizeForQuoteCheck('80.00 – 84.99'), '80.00 - 84.99');
  assert.equal(
    isQuoteSupportedInChunk(
      'Smoking, Sleeping and Eating, having refreshments in the Library is not allowed.',
      ' Smoking, Sleeping and Eating, having refreshments in the Library is not\n\nallowed.'
    ),
    true
  );
  assert.equal(
    isQuoteSupportedInChunk('CA - 40 %', 'The weightage shall be as follows:\nCA – 40 %\nESE – 60'),
    true
  );
  assert.equal(
    isQuoteSupportedInChunk('CA - 90 %', 'The weightage shall be as follows:\nCA – 40 %\nESE – 60'),
    false
  );

  const retrieved: RetrievedChunk[] = [
    {
      chunk: {
        chunkId: 'doc_06_exam_p4',
        documentId: 'doc_06_examination_policy',
        documentName: '06+Examination++Policy.pdf',
        pdfPageNumber: 4,
        printedPageNumber: '6 of 54',
        chunkIndex: 0,
        sectionHeading: 'Chapter 1: Choice Based Credit and Grading System (CBCGS)',
        text: '85.00 and above\nO 10 Outstanding\n50.00 – 59.99\nD 6 Fair',
        tokenEstimate: 30,
        textHash: 'h_p4',
      },
      semanticScore: 0.9,
      lexicalScore: 0.8,
      combinedScore: 0.88,
    },
  ];

  const outcome = validateModelResponse(
    {
      status: 'complete',
      answer: 'Grade D applies to 50.00-59.99% in UG [1].',
      citations: [{ sourceId: 'doc_06_exam_p4', excerpt: '50.00 - 59.99' }],
    },
    retrieved
  );
  assert.equal(outcome.status, 'complete');
  assert.equal(outcome.validationFailed, false);
});

test('buildGroundedPrompt filters out prior refusal turns so history cannot trigger refusal contagion', () => {
  const history: ChatMessage[] = [
    {
      id: 'u1',
      role: 'user',
      content: 'What is the grading system followed at KJSIT?',
      timestamp: '2026-12-04T15:18:56.000Z',
      status: 'complete',
    },
    {
      id: 'a1',
      role: 'assistant',
      content: 'KJSIEIT implements CBCGS [1].',
      timestamp: '2026-12-04T15:18:57.000Z',
      status: 'complete',
    },
    {
      id: 'u2',
      role: 'user',
      content: 'What are the examination rules?',
      timestamp: '2026-12-04T15:20:54.000Z',
      status: 'complete',
    },
    {
      id: 'a2',
      role: 'assistant',
      content: REFUSAL_MESSAGE,
      timestamp: '2026-12-04T15:20:55.000Z',
      status: 'refusal',
    },
  ];

  const prompt = buildGroundedPrompt({
    question: 'What is the difference between UG and PG grading?',
    retrievedChunks: [
      {
        chunk: buildSyntheticFixtures().examP4,
        semanticScore: 0.85,
        lexicalScore: 0.5,
        combinedScore: 0.77,
      },
    ],
    conversationHistory: history,
  });

  const contextMatch = prompt.match(/\n<conversation_context>\n([\s\S]*?)\n<\/conversation_context>/);
  assert.ok(contextMatch, 'Expected <conversation_context> block');
  const contextBody = contextMatch[1];
  assert.equal(contextBody.includes('KJSIEIT implements CBCGS'), true);
  assert.equal(contextBody.includes(REFUSAL_MESSAGE), false);
  assert.equal(contextBody.includes('What are the examination rules?'), false);
  assert.equal(SYSTEM_INSTRUCTION.includes('KJSIEIT / KJSIT'), true);
});

test('offline regression suite verifies 10 key queries against local ingested corpus and out-of-scope refusal', async (t) => {
  if (!hasRealCorpus()) {
    t.skip('Local data/chunks.json and vector_index.json not present (excluded from public Git repo; run npm run ingest -- --embed).');
    return;
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'querya-regression-'));
  try {
    const { chunks, vectorIndex } = loadRealCorpus();
    const config = {
      ...loadConfig(tmpDir),
      dataDir: tmpDir,
      geminiEmbeddingDimensions: 768,
    };
    writeJsonAtomicSync(path.join(tmpDir, 'chunks.json'), chunks);
    writeJsonAtomicSync(path.join(tmpDir, 'vector_index.json'), vectorIndex);
    const store = new DocumentStore(config);

    const examP3 = chunks.find((c) => c.documentId === 'doc_06_examination_policy' && c.pdfPageNumber === 3 && c.chunkIndex === 0)!;
    const examP3Rules = chunks.find((c) => c.documentId === 'doc_06_examination_policy' && c.pdfPageNumber === 3 && c.chunkIndex === 1)!;
    const examP4 = chunks.find((c) => c.documentId === 'doc_06_examination_policy' && c.pdfPageNumber === 4)!;
    const examP5 = chunks.find((c) => c.documentId === 'doc_06_examination_policy' && c.pdfPageNumber === 5)!;
    const libP9 = chunks.find((c) => c.documentId === 'doc_07_library_manual' && c.pdfPageNumber === 9)!;
    const libP10 = chunks.find((c) => c.documentId === 'doc_07_library_manual' && c.pdfPageNumber === 10)!;
    const libP12 = chunks.find((c) => c.documentId === 'doc_07_library_manual' && c.pdfPageNumber === 12)!;
    const libP13 = chunks.find((c) => c.documentId === 'doc_07_library_manual' && c.pdfPageNumber === 13)!;
    const libP17 = chunks.find((c) => c.documentId === 'doc_07_library_manual' && c.pdfPageNumber === 17)!;

    const getVec = (chunkId: string) => vectorIndex.vectors[chunkId].vector;

    const groundedCases = [
      {
        question: 'What is the grading system followed at KJSIT?',
        queryVec: makeAverageVector([getVec(examP3.chunkId), getVec(examP4.chunkId)]),
        answer: 'KJSIEIT follows the Choice Based Credit & Grading System (CBCGS) [1].',
        chunk: examP3,
        excerpt: 'Choice Based Credit & Grading system (CBCGS) Scheme I 2021',
      },
      {
        question: 'What are the examination rules?',
        queryVec: getVec(examP3Rules.chunkId),
        answer: 'CA carries 40% weightage, ESE carries 60%, and minimum 75% attendance is compulsory [1].',
        chunk: examP3Rules,
        excerpt: 'Minimum 75 % attendance shall be compulsory for Theory, Tutorial and Practical sessions',
      },
      {
        question: 'What is the difference between UG and PG grading?',
        queryVec: makeAverageVector([getVec(examP4.chunkId), getVec(examP5.chunkId)]),
        answer: 'UG fails below 40 (P: 40.00-44.99) [1], while PG fails below 45.00 (P: 45.00-49.99) [2].',
        chunk: examP4,
        excerpt: 'Less than 40',
        secondChunk: examP5,
        secondExcerpt: 'Less than 45.00',
      },
      {
        question: 'What are the library rules?',
        queryVec: makeAverageVector([getVec(libP9.chunkId), getVec(libP10.chunkId), getVec(libP13.chunkId)]),
        answer: 'Students can borrow 6 books for 1 Month [1] and replacement of lost borrower card costs Rs.50/- [2].',
        chunk: libP9,
        excerpt: 'Students 6 1 Month*',
        secondChunk: libP10,
        secondExcerpt: 'fresh replacement card on a payment of Rs.50/- per card',
      },
      {
        question: 'What facilities are available in the college?',
        queryVec: makeAverageVector([getVec(libP12.chunkId), getVec(libP17.chunkId)]),
        answer: 'Facilities include a 100-student reading room [1] and 24x7 reading facility plus NPTEL video lectures via LAN [2].',
        chunk: libP12,
        excerpt: 'Reading room for students accommodates 100 students.',
        secondChunk: libP17,
        secondExcerpt: 'Our students are allowed to use Somaiya Medical college library which is open 24X7.',
      },
      {
        question: 'For 10 pointer how much % marks required?',
        queryVec: getVec(examP4.chunkId),
        answer: '85.00 and above marks are required for Letter Grade O (10 Grade Points) [1].',
        chunk: examP4,
        excerpt: '85.00 and above',
      },
      {
        question: 'What is the minimum attendance requirement?',
        queryVec: getVec(examP3Rules.chunkId),
        answer: 'Minimum 75% attendance is compulsory for Theory, Tutorial and Practical sessions [1].',
        chunk: examP3Rules,
        excerpt: 'Minimum 75 % attendance shall be compulsory for Theory, Tutorial and Practical sessions',
      },
      {
        question: 'What marks are required for an O grade?',
        queryVec: getVec(examP4.chunkId),
        answer: '85.00 and above percentage of marks corresponds to Letter Grade O [1].',
        chunk: examP4,
        excerpt: '85.00 and above',
      },
    ];

    for (const tc of groundedCases) {
      const outcome = await runGroundedQuery({
        question: tc.question,
        store,
        config,
        embeddingClient: {
          embedTexts: async () => [tc.queryVec],
        },
        generationClient: {
          generateGroundedAnswer: async ({ retrievedChunks }) => {
            assert.ok(
              retrievedChunks.some((r) => r.chunk.chunkId === tc.chunk.chunkId),
              `Expected chunk ${tc.chunk.chunkId} for "${tc.question}"`
            );
            const citations = [{ sourceId: tc.chunk.chunkId, excerpt: tc.excerpt }];
            if ('secondChunk' in tc && tc.secondChunk && tc.secondExcerpt) {
              assert.ok(
                retrievedChunks.some((r) => r.chunk.chunkId === tc.secondChunk!.chunkId),
                `Expected second chunk ${tc.secondChunk!.chunkId} for "${tc.question}"`
              );
              citations.push({ sourceId: tc.secondChunk.chunkId, excerpt: tc.secondExcerpt });
            }
            return {
              status: 'complete',
              answer: tc.answer,
              citations,
            };
          },
        },
      });

      assert.equal(outcome.status, 'complete', `Expected complete for "${tc.question}"`);
      assert.ok(outcome.citations.length >= 1, `Expected citations for "${tc.question}"`);
    }

    // Queries 9 & 10: out-of-scope refusal via orthogonal vector -> never calls LLM
    const outOfScopeQueries = [
      'What is the current stock price of Apple?',
      'Who will win the next FIFA World Cup?',
    ];
    for (const oos of outOfScopeQueries) {
      let llmCalled = false;
      const zeroVec = new Array<number>(768).fill(0);
      const outcome = await runGroundedQuery({
        question: oos,
        store,
        config,
        embeddingClient: {
          embedTexts: async () => [zeroVec],
        },
        generationClient: {
          generateGroundedAnswer: async () => {
            llmCalled = true;
            return { status: 'refusal', answer: REFUSAL_MESSAGE, citations: [] };
          },
        },
      });
      assert.equal(llmCalled, false, `Expected zero LLM call on out-of-scope query "${oos}"`);
      assert.equal(outcome.status, 'refusal');
      assert.equal(outcome.answer, REFUSAL_MESSAGE);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('checkPortAvailable detects occupied port cleanly without affecting other processes', async () => {
  const occupiedServer = net.createServer();
  await new Promise<void>((resolve) => occupiedServer.listen(0, '127.0.0.1', () => resolve()));
  const address = occupiedServer.address() as net.AddressInfo;
  try {
    const busy = await checkPortAvailable(address.port, '127.0.0.1');
    assert.equal(busy, false);
  } finally {
    await new Promise<void>((resolve) => occupiedServer.close(() => resolve()));
  }
  const freeAgain = await checkPortAvailable(address.port, '127.0.0.1');
  assert.equal(freeAgain, true);
});

test('buildGroundedPrompt removes ambiguous numeric ref attributes and uses stable source_id attributes', () => {
  const { chunks } = buildSyntheticFixtures();
  const examChunks = chunks
    .filter((c) => c.documentId === 'doc_06_examination_policy')
    .slice(0, 5)
    .map((chunk) => ({
      chunk,
      semanticScore: 0.7,
      lexicalScore: 0.5,
      combinedScore: 0.65,
    }));

  const prompt = buildGroundedPrompt({
    question: 'What are the examination rules?',
    retrievedChunks: examChunks,
  });

  assert.equal(/\bref=["']\[\d+\]["']/.test(prompt), false);
  for (const rc of examChunks) {
    assert.equal(prompt.includes(`source_id="${rc.chunk.chunkId}"`), true);
  }
  assert.equal(prompt.includes('"citationKey"'), true);
});

test('source-key citation mapping eliminates swapped UG/PG markers, handles multi-page/dedup ordering, and preserves strict fail-closed validation', () => {
  const { examP3: p3, examP4: p4, examP5: p5, libP10 } = buildSyntheticFixtures();

  const retrieved: RetrievedChunk[] = [p3, libP10, p5, p4].map((chunk) => ({
    chunk,
    semanticScore: 0.75,
    lexicalScore: 0.7,
    combinedScore: 0.74,
  }));

  // 1. Swapped UG & PG array order resolves deterministically by prose mention order,
  //    preserving D, E, P, F differences with accurate page numbers (UG=4, PG=5).
  const swappedUgPg = validateModelResponse(
    {
      status: 'complete',
      answer:
        'For UG (B. Tech.), grades D, E, P, F span 50.00-59.99, 45.00-49.99, 40.00-44.99, and less than 40 [ug_marks]. For PG (M. Tech.), D, E, P, F span 55.00-59.99, 50.00-54.99, 45.00-49.99, and less than 45.00 [pg_marks].',
      citations: [
        {
          citationKey: 'pg_marks',
          sourceId: p5.chunkId,
          excerpt: '55.00 – 59.99 D 6 Fair',
        },
        {
          citationKey: 'ug_marks',
          sourceId: p4.chunkId,
          excerpt: '50.00 – 59.99 D 6 Fair',
        },
      ],
    },
    retrieved
  );
  assert.equal(swappedUgPg.status, 'complete');
  assert.equal(swappedUgPg.citations.length, 2);
  assert.equal(swappedUgPg.citations[0].index, 1);
  assert.equal(swappedUgPg.citations[0].pageNumber, 4);
  assert.equal(swappedUgPg.citations[1].index, 2);
  assert.equal(swappedUgPg.citations[1].pageNumber, 5);
  assert.equal(
    swappedUgPg.answer.includes('less than 40 [1].') && swappedUgPg.answer.includes('less than 45.00 [2].'),
    true
  );

  // 2. Same-page overlapping citation deduplication + multi-page ordering preserved
  const dedupAndMultiPage = validateModelResponse(
    {
      status: 'complete',
      answer:
        'Replacement card fee is Rs.50/- [C1, C2] and minimum 75% attendance is compulsory [C3].',
      citations: [
        {
          citationKey: 'C1',
          sourceId: libP10.chunkId,
          excerpt: 'fresh replacement card on a payment of',
        },
        {
          citationKey: 'C2',
          sourceId: libP10.chunkId,
          excerpt: 'they will be issued a fresh replacement card on a payment of Rs.50/- per card.',
        },
        {
          citationKey: 'C3',
          sourceId: p3.chunkId,
          excerpt: 'Minimum 75 % attendance shall be compulsory for Theory, Tutorial and Practical sessions',
        },
      ],
    },
    retrieved
  );
  assert.equal(dedupAndMultiPage.status, 'complete');
  assert.equal(dedupAndMultiPage.citations.length, 2);
  assert.equal(dedupAndMultiPage.citations[0].pageNumber, 10);
  assert.equal(dedupAndMultiPage.citations[1].pageNumber, 3);
  assert.equal(dedupAndMultiPage.answer, 'Replacement card fee is Rs.50/- [1] and minimum 75% attendance is compulsory [2].');

  // 3. Unmatched inline marker (such as [5] from old ref confusion or [C99]) MUST fail closed, never stripped
  const unmatchedMarker = validateModelResponse(
    {
      status: 'complete',
      answer: 'Minimum 75% attendance is compulsory [5].',
      citations: [
        {
          citationKey: 'C1',
          sourceId: p3.chunkId,
          excerpt: 'Minimum 75 % attendance shall be compulsory for Theory, Tutorial and Practical sessions',
        },
      ],
    },
    retrieved
  );
  assert.equal(unmatchedMarker.status, 'refusal');
  assert.equal(unmatchedMarker.validationFailed, true);
  assert.equal(unmatchedMarker.answer, REFUSAL_MESSAGE);
  assert.match(unmatchedMarker.failureReason ?? '', /inline marker \[5\]/i);

  // 4. Duplicate citationKey rejects safely
  const duplicateKey = validateModelResponse(
    {
      status: 'complete',
      answer: 'Test claim [C1].',
      citations: [
        { citationKey: 'C1', sourceId: p3.chunkId, excerpt: 'CA – 40 %\nESE – 60' },
        { citationKey: 'C1', sourceId: p4.chunkId, excerpt: '85.00 and above' },
      ],
    },
    retrieved
  );
  assert.equal(duplicateKey.status, 'refusal');
  assert.equal(duplicateKey.validationFailed, true);

  // 5. Fabricated sourceId and unsupported quote reject strictly
  const fabricatedSource = validateModelResponse(
    {
      status: 'complete',
      answer: 'Claim [C1].',
      citations: [
        {
          citationKey: 'C1',
          sourceId: 'nonexistent_chunk_id',
          excerpt: 'Minimum 75 % attendance shall be compulsory',
        },
      ],
    },
    retrieved
  );
  assert.equal(fabricatedSource.status, 'refusal');
  assert.equal(fabricatedSource.validationFailed, true);

  const unsupportedQuote = validateModelResponse(
    {
      status: 'complete',
      answer: 'Claim [C1].',
      citations: [
        {
          citationKey: 'C1',
          sourceId: p3.chunkId,
          excerpt: 'Attendance requirement is only 40% for autonomous batches.',
        },
      ],
    },
    retrieved
  );
  assert.equal(unsupportedQuote.status, 'refusal');
  assert.equal(unsupportedQuote.validationFailed, true);
});

test('cover and index page adjustment deprioritizes structural boilerplate without suppressing substantive page 2 content', () => {
  const { chunks, vectorIndex, examP1Cover, examP2Preamble, examP3, libP2Toc, libP10 } =
    buildSyntheticFixtures();

  assert.equal(isStructuralCoverOrTocChunk(examP1Cover), true);
  assert.equal(isStructuralCoverOrTocChunk(libP2Toc), true);
  assert.equal(isStructuralCoverOrTocChunk(examP2Preamble), false);
  assert.equal(isStructuralCoverOrTocChunk(examP3), false);
  assert.equal(isStructuralCoverOrTocChunk(libP10), false);

  const rankedExam = rankChunksByVectorsAndKeywords({
    query: normalizeStudentQuery('What are the examination rules?'),
    queryVector: [0.95, 0.05, 0],
    chunks,
    vectorIndex,
    topK: 6,
    minSemanticScore: 0.35,
    minCombinedScore: 0.30,
    expectedDimensions: 3,
  });

  const p3Rank = rankedExam.chunks.findIndex(
    (r) => r.chunk.documentId === 'doc_06_examination_policy' && r.chunk.pdfPageNumber === 3
  );
  const p1Rank = rankedExam.chunks.findIndex(
    (r) => r.chunk.documentId === 'doc_06_examination_policy' && r.chunk.pdfPageNumber === 1
  );
  assert.ok(p3Rank !== -1, 'Expected substantive page 3 in examination rules ranking');
  assert.ok(p1Rank === -1 || p3Rank < p1Rank, 'Expected substantive page 3 to outrank cover page 1');
});

