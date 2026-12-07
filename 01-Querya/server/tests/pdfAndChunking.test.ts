import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../config';
import {
  chunkExtractedPages,
  estimateTokens,
} from '../rag/chunker';
import { DocumentStore } from '../rag/ingestion';
import {
  assemblePageTextFromItems,
  detectPrintedPageNumber,
  extractPdfFile,
} from '../rag/pdfExtractor';
import { writeJsonAtomicSync, readJsonSync } from '../storage/jsonStore';
import type { ExtractedPage } from '../types';

function resolveKbPdf(filename: string): string {
  const kbDir = path.resolve(
    process.cwd(),
    process.env.KNOWLEDGE_BASE_DIR || 'knowledge_base'
  );
  return path.join(kbDir, filename);
}

test('assemblePageTextFromItems reconstructs overlapping PDF layers cleanly offline (portable)', () => {
  const syntheticItems = [
    // Overlapping truncated layer + left column
    { str: 'Letter Grade and Grade Point', transform: [1, 0, 0, 1, 93.7, 666.6], width: 146.9 },
    { str: '85.00 and above', transform: [1, 0, 0, 1, 127.9, 598.9], width: 74.3 },
    { str: '50.00 – 59.99', transform: [1, 0, 0, 1, 129.2, 505.6], width: 62.1 },
    // Repeated truncated header + right columns
    { str: 'Perfo', transform: [1, 0, 0, 1, 433.7, 628.4], width: 26.4 },
    { str: 'O', transform: [1, 0, 0, 1, 270.1, 598.9], width: 8.1 },
    { str: '10', transform: [1, 0, 0, 1, 353.2, 598.9], width: 11.4 },
    { str: 'Outstanding', transform: [1, 0, 0, 1, 437.4, 598.9], width: 55.4 },
    { str: 'D', transform: [1, 0, 0, 1, 270.1, 505.6], width: 8.1 },
    { str: '6', transform: [1, 0, 0, 1, 356.0, 505.6], width: 5.6 },
    { str: 'Fair', transform: [1, 0, 0, 1, 456.0, 505.6], width: 18.2 },
    // Full duplicate overlay layer at identical coordinates
    { str: 'Performance', transform: [1, 0, 0, 1, 433.7, 628.4], width: 62.8 },
    { str: 'Outstanding', transform: [1, 0, 0, 1, 437.4, 598.9], width: 55.3 },
  ];

  const text = assemblePageTextFromItems(syntheticItems);
  assert.equal(text.includes('Performance'), true);
  assert.equal(text.includes('85.00 and above O 10 Outstanding'), true);
  assert.equal(text.includes('50.00 – 59.99 D 6 Fair'), true);
  assert.equal(text.match(/Outstanding/g)?.length ?? 0, 1);
});

test('extractPdfFile extracts real PDF pages and separates PDF page number from printed page number', async (t) => {
  const pdfPath = resolveKbPdf('10++Infrastructure+Policy.pdf');
  if (!fs.existsSync(pdfPath)) {
    t.skip('Local institutional PDF not present (excluded from public Git repo; see knowledge_base/README.md).');
    return;
  }
  const result = await extractPdfFile(
    pdfPath,
    'doc_10_infrastructure_policy',
    '10++Infrastructure+Policy.pdf'
  );

  assert.equal(result.pageCount, 4);
  assert.equal(result.emptyPageCount, 0);
  assert.equal(result.pages[0].pdfPageNumber, 1);
  assert.equal(result.pages[3].pdfPageNumber, 4);
  assert.equal(result.pages[3].printedPageNumber, '10-4');
  assert.equal(
    result.pages[3].text.toLowerCase().includes('three genuine quotations'),
    true
  );
});

test('detectPrintedPageNumber distinguishes printed page labels from PDF page numbers', () => {
  assert.equal(detectPrintedPageNumber('K J S I E I T\n7-12\nReading Room', 12), '7-12');
  assert.equal(detectPrintedPageNumber('Examination Manual 4 of 54', 2), '4 of 54');
  assert.equal(detectPrintedPageNumber('Plain page with no footer', 3), null);
});

test('chunkExtractedPages skips empty pages, preserves headings, and produces stable chunk IDs', () => {
  const pages: ExtractedPage[] = [
    {
      documentId: 'doc_test',
      documentName: 'Test.pdf',
      pdfPageNumber: 1,
      printedPageNumber: '1-1',
      text: '',
      charCount: 0,
      isEmptyOrUnreadable: true,
      warning: 'Empty page',
    },
    {
      documentId: 'doc_test',
      documentName: 'Test.pdf',
      pdfPageNumber: 2,
      printedPageNumber: '1-2',
      text: [
        '3.1 Attendance Policy',
        Array.from({ length: 260 }, (_, i) => `Attendance rule word${i} applies to semester courses.`).join(' '),
      ].join('\n'),
      charCount: 10000,
      isEmptyOrUnreadable: false,
    },
  ];

  const chunksRun1 = chunkExtractedPages(pages, {
    targetTokens: 450,
    maxTokens: 550,
    overlapTokens: 80,
  });
  const chunksRun2 = chunkExtractedPages(pages, {
    targetTokens: 450,
    maxTokens: 550,
    overlapTokens: 80,
  });

  assert.equal(chunksRun1.length >= 2, true);
  assert.equal(chunksRun1[0].pdfPageNumber, 2);
  assert.equal(chunksRun1[0].printedPageNumber, '1-2');
  assert.equal(chunksRun1[0].sectionHeading, '3.1 Attendance Policy');
  assert.deepEqual(
    chunksRun1.map((c) => c.chunkId),
    chunksRun2.map((c) => c.chunkId)
  );
  assert.equal(estimateTokens(chunksRun1[0].text) <= 580, true);
});

test('DocumentStore ingestion is idempotent and deduplicates by content hash, and delete invalidates vectors', async (t) => {
  const srcPdf = resolveKbPdf('10++Infrastructure+Policy.pdf');
  if (!fs.existsSync(srcPdf)) {
    t.skip('Local institutional PDF not present (excluded from public Git repo; see knowledge_base/README.md).');
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'querya-ingest-test-'));
  const kbDir = path.join(tmpDir, 'kb');
  const dataDir = path.join(tmpDir, 'data');
  fs.mkdirSync(kbDir, { recursive: true });

  try {
    fs.copyFileSync(srcPdf, path.join(kbDir, '10++Infrastructure+Policy.pdf'));
    // Unapproved PDF should be skipped
    fs.writeFileSync(path.join(kbDir, 'Random_Unapproved.pdf'), 'not a real approved pdf');

    const config = {
      ...loadConfig(tmpDir),
      knowledgeBaseDir: kbDir,
      dataDir,
    };

    const store = new DocumentStore(config);
    const first = await store.ingestKnowledgeBase(false);
    assert.equal(first.documentsProcessed, 1);
    assert.equal(first.unapprovedFilesSkipped.includes('Random_Unapproved.pdf'), true);
    assert.equal(first.totalPages, 4);

    // Second run without changes should skip unchanged
    const second = await store.ingestKnowledgeBase(false);
    assert.equal(second.documentsProcessed, 0);
    assert.equal(second.documentsSkippedUnchanged, 1);

    // Seed a vector entry for one chunk and verify deletion invalidates it
    const chunks = store.getChunks();
    const index = store.getVectorIndex();
    index.vectors[chunks[0].chunkId] = {
      chunkId: chunks[0].chunkId,
      documentId: chunks[0].documentId,
      textHash: chunks[0].textHash,
      model: config.geminiEmbeddingModel,
      dimensions: config.geminiEmbeddingDimensions,
      vector: new Array(config.geminiEmbeddingDimensions).fill(0.1),
      updatedAt: new Date().toISOString(),
    };
    store.saveVectorIndex(index);

    store.deleteDocument('doc_10_infrastructure_policy');
    assert.equal(store.getDocuments().length, 0);
    assert.equal(store.getChunks().length, 0);
    assert.equal(Object.keys(store.getVectorIndex().vectors).length, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('writeJsonAtomicSync and readJsonSync persist and recover JSON safely', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'querya-json-test-'));
  try {
    const target = path.join(tmpDir, 'nested', 'store.json');
    writeJsonAtomicSync(target, { ok: true, count: 42 });
    const readBack = readJsonSync<{ ok: boolean; count: number }>(target, {
      ok: false,
      count: 0,
    });
    assert.deepEqual(readBack, { ok: true, count: 42 });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('extractPdfFile reconstructs layered Examination Policy pages 3-5 with aligned UG and PG grading rows', async (t) => {
  const examPath = resolveKbPdf('06+Examination++Policy.pdf');
  if (!fs.existsSync(examPath)) {
    t.skip('Local institutional PDF not present (excluded from public Git repo; see knowledge_base/README.md).');
    return;
  }
  const result = await extractPdfFile(
    examPath,
    'doc_06_examination_policy',
    '06+Examination++Policy.pdf'
  );
  assert.equal(result.pageCount, 5);
  assert.equal(result.emptyPageCount, 0);

  const p2 = result.pages[1].text;
  const p3 = result.pages[2].text;
  const p4 = result.pages[3].text;
  const p5 = result.pages[4].text;

  // Duplicate shadowed header lines should be deduplicated
  assert.equal(p2.match(/Objectives and Preamble/g)?.length ?? 0, 1);
  assert.equal(p3.match(/1\.3\.1 THE CONTINUOUS ASSESSMENT \(CA\):/g)?.length ?? 0, 1);
  assert.equal(p3.includes('CA – 40 %'), true);
  assert.equal(p3.includes('ESE – 60'), true);
  assert.equal(p3.includes('Minimum 75 % attendance shall be compulsory'), true);
  assert.equal(p3.includes('Internal Assessment of 10 Marks each.'), true);

  // Every UG (B. Tech.) table row must stay aligned on one contiguous line
  const expectedUgRows = [
    '85.00 and above O 10 Outstanding',
    '80.00 – 84.99 A 9 Excellent',
    '70.00 – 79.99 B 8 Very Good',
    '60.00 – 69.99 C 7 Good',
    '50.00 – 59.99 D 6 Fair',
    '45.00 – 49.99 E 5 Average',
    '40.00 – 44.99 P 4 Pass',
    'Less than 40 F 0 Fail',
    'Absent AB 0 Absent',
  ];
  assert.equal(p4.includes('Allocation for UG Examination (B. Tech.)'), true);
  for (const row of expectedUgRows) {
    assert.equal(p4.includes(row), true, `Expected UG row "${row}" in page 4`);
  }

  // Every PG (M. Tech.) table row must stay aligned on one contiguous line
  const expectedPgRows = [
    '85.00 and above O 10 Outstanding',
    '80.00 – 84.99 A 9 Excellent',
    '70.00 – 79.99 B 8 Very Good',
    '60.00 – 69.99 C 7 Good',
    '55.00 – 59.99 D 6 Fair',
    '50.00 – 54.99 E 5 Average',
    '45.00 – 49.99 P 4 Pass',
    'Less than 45.00 F 0 Fail',
    'Absent AB 0 Absent',
  ];
  assert.equal(p5.includes('Allocation for PG Examination (M. Tech.)'), true);
  for (const row of expectedPgRows) {
    assert.equal(p5.includes(row), true, `Expected PG row "${row}" in page 5`);
  }

  // Chunks preserve contiguous table rows and provenance
  const chunks = chunkExtractedPages(result.pages);
  assert.equal(chunks.some((c) => c.pdfPageNumber === 4 && c.text.includes('85.00 and above O 10 Outstanding')), true);
  assert.equal(chunks.some((c) => c.pdfPageNumber === 5 && c.text.includes('55.00 – 59.99 D 6 Fair')), true);
});

test('non-layered PDFs (Library Manual) remain unaffected by visual layer reconstruction', async (t) => {
  const libPath = resolveKbPdf('07+Handbook+Library+Manual+April+2022.pdf');
  if (!fs.existsSync(libPath)) {
    t.skip('Local institutional PDF not present (excluded from public Git repo; see knowledge_base/README.md).');
    return;
  }
  const res = await extractPdfFile(
    libPath,
    'doc_07_library_manual',
    '07+Handbook+Library+Manual+April+2022.pdf'
  );
  assert.equal(res.pageCount, 22);
  assert.equal(res.pages[11].printedPageNumber, '7-12');
  assert.equal(res.pages[11].text.includes('8.00 a.m. to 7.00 p.m.'), true);
  assert.equal(res.pages[9].text.includes('Rs.50/- per card'), true);
});
