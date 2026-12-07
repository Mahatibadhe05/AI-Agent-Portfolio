import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import PDFDocument from 'pdfkit';
import { createEvidenceRetriever } from './evidenceRetriever';
import { createKnowledgeBaseStore } from './knowledgeBase';
import { chunkSinglePageText, extractPdfFromBuffer } from './pdfExtractor';

function buildTestPdfBuffer(pages: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    pages.forEach((content, idx) => {
      if (idx > 0) doc.addPage();
      if (content) {
        doc.fontSize(11).text(content, { width: 480 });
      }
    });
    doc.end();
  });
}

test('extractPdfFromBuffer extracts page-by-page text, preserves numbers/units, and detects empty pages', async () => {
  const pdfBuf = await buildTestPdfBuffer([
    'India EV sales reached 2.08 million units in 2024 with INR 10,900 crore under PM E-DRIVE.',
    '', // empty/scanned page
    'Electric three-wheelers accounted for 38% of registrations and 50 GWh ACC battery capacity target.',
  ]);

  const extracted = await extractPdfFromBuffer(pdfBuf, 'sample-ev-report.pdf');
  assert.equal(extracted.document.pageCount, 3);
  assert.equal(extracted.document.usablePages, 2);
  assert.equal(extracted.document.emptyPages, 1);
  assert.equal(extracted.document.extractionStatus, 'partial');
  assert.equal(extracted.pages[1].isUsable, false);
  assert.ok(extracted.pages[1].warnings.includes('empty_or_scanned_page'));

  // Ensure chunks never merge text from page 1 and page 3
  const p1Chunks = extracted.chunks.filter((c) => c.pageNumber === 1);
  const p3Chunks = extracted.chunks.filter((c) => c.pageNumber === 3);
  assert.equal(p1Chunks.length, 1);
  assert.equal(p3Chunks.length, 1);
  assert.match(p1Chunks[0].originalPassage, /2\.08 million/);
  assert.match(p1Chunks[0].originalPassage, /INR 10,900 crore/);
  assert.match(p3Chunks[0].originalPassage, /38%/);
  assert.match(p3Chunks[0].originalPassage, /50 GWh/);
  assert.equal(p1Chunks[0].originalPassage.includes('50 GWh'), false);
});

test('chunkSinglePageText chunks long pages with overlap strictly within one page', () => {
  const longText = Array.from({ length: 40 }, (_, i) => `Sentence ${i + 1} discusses Indian EV adoption at ${i + 10}% growth.`).join(' ');
  const chunks = chunkSinglePageText(longText, 500, 100);
  assert.ok(chunks.length >= 3);
  for (const ch of chunks) {
    assert.ok(ch.length <= 520);
  }
});

test('extractPdfFromBuffer handles invalid and corrupt PDF buffers gracefully', async () => {
  const notPdf = Buffer.from('This is plain text, not a PDF document.', 'utf-8');
  const res1 = await extractPdfFromBuffer(notPdf, 'fake.pdf');
  assert.equal(res1.document.extractionStatus, 'failed');
  assert.equal(res1.chunks.length, 0);

  const corruptPdf = Buffer.from('%PDF-1.7\n%corrupt-stream-without-xref-or-pages', 'utf-8');
  const res2 = await extractPdfFromBuffer(corruptPdf, 'corrupt.pdf');
  assert.equal(res2.document.extractionStatus, 'failed');
  assert.equal(res2.chunks.length, 0);
});

test('knowledgeBase ingestion is idempotent and updates cleanly when PDF content changes', async () => {
  const memDb = new DatabaseSync(':memory:');
  const kb = createKnowledgeBaseStore(memDb);

  const pdfV1 = await buildTestPdfBuffer([
    'India EV market valuation reached USD 8.4 billion in 2025 under NITI Aayog estimates.',
  ]);
  const first = await kb.ingestBuffer(pdfV1, 'india-ev.pdf');
  assert.equal(first.action, 'indexed');
  assert.equal(kb.listDocuments().length, 1);
  const initialChunkCount = kb.listDocuments()[0].chunkCount;

  // Re-ingest exact same bytes -> unchanged, zero duplicates
  const second = await kb.ingestBuffer(pdfV1, 'india-ev.pdf');
  assert.equal(second.action, 'unchanged');
  assert.equal(kb.listDocuments().length, 1);
  assert.equal(kb.listDocuments()[0].chunkCount, initialChunkCount);

  // Modified content under same filename -> updated cleanly
  const pdfV2 = await buildTestPdfBuffer([
    'Updated 2026 report: India EV market valuation reached USD 10.2 billion with 25% growth.',
  ]);
  const third = await kb.ingestBuffer(pdfV2, 'india-ev.pdf');
  assert.equal(third.action, 'updated');
  assert.equal(kb.listDocuments().length, 1);
  assert.match(kb.listChunks(third.document.docId)[0].originalPassage, /10\.2 billion/);

  memDb.close();
});

test('evidenceRetriever supports BM25 ranking, synonym expansion, filters, and no-evidence responses', async () => {
  const memDb = new DatabaseSync(':memory:');
  const kb = createKnowledgeBaseStore(memDb);
  const retriever = createEvidenceRetriever(memDb);

  const pdfA = await buildTestPdfBuffer([
    'Electric three-wheelers in India crossed 600,000 sales in 2024 supported by PM E-DRIVE.',
    'Ministry of Power mandates public charging stations every 25km along Indian highways.',
  ]);
  await kb.ingestBuffer(pdfA, 'report-a.pdf');

  // Synonym expansion: e-3w -> electric three-wheelers
  const synRes = retriever.retrieve({ query: 'e-3w sales India', topK: 5 });
  assert.equal(synRes.noEvidence, false);
  assert.ok(synRes.results.length >= 1);
  assert.equal(synRes.results[0].pageNumber, 1);

  // Numeric-only + geography filter
  const chargingRes = retriever.retrieve({
    query: 'highway charging station 25km',
    geography: 'India',
    numericOnly: true,
    topK: 5,
  });
  assert.equal(chargingRes.noEvidence, false);
  assert.equal(chargingRes.results[0].pageNumber, 2);

  // Unrelated out-of-corpus query -> explicit noEvidence
  const noneRes = retriever.retrieve({
    query: 'quantum computing superconducting qubit error rate',
    topK: 5,
  });
  assert.equal(noneRes.noEvidence, true);
  assert.equal(noneRes.results.length, 0);

  memDb.close();
});

test('resolveSafePdfPath blocks path traversal and unknown docIds while resolving valid PDFs', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'verifica-kb-test-'));
  try {
    const memDb = new DatabaseSync(':memory:');
    const kb = createKnowledgeBaseStore(memDb);

    const pdfBuf = await buildTestPdfBuffer(['Valid local EV policy document content for testing.']);
    const pdfPath = path.join(tmpDir, 'valid-report.pdf');
    fs.writeFileSync(pdfPath, pdfBuf);

    const ingested = await kb.ingestBuffer(pdfBuf, 'valid-report.pdf');

    // Valid docId resolves strictly inside tmpDir
    const ok = kb.resolveSafePdfPath(ingested.document.docId, tmpDir);
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.filePath, path.resolve(tmpDir, 'valid-report.pdf'));
    }

    // Traversal / invalid IDs rejected
    assert.equal(kb.resolveSafePdfPath('../etc/passwd', tmpDir).ok, false);
    assert.equal(kb.resolveSafePdfPath('..\\server.ts', tmpDir).ok, false);
    assert.equal(kb.resolveSafePdfPath('KB-NONEXISTENT-999', tmpDir).ok, false);

    // Tampered DB filename with traversal rejected
    memDb
      .prepare(`UPDATE kb_documents SET filename = '../package.json' WHERE doc_id = ?`)
      .run(ingested.document.docId);
    const blocked = kb.resolveSafePdfPath(ingested.document.docId, tmpDir);
    assert.equal(blocked.ok, false);

    memDb.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 4 evidenceRetriever separates editionYear, publicationYear, reportingPeriodYear and blocks bare states false positive', async () => {
  const memDb = new DatabaseSync(':memory:');
  const kb = createKnowledgeBaseStore(memDb);
  const retriever = createEvidenceRetriever(memDb);

  const iemiPdf = await buildTestPdfBuffer([
    'India public EV charging stations reached 25,000 by October 2024 across Karnataka and Maharashtra.',
  ]);
  await kb.ingestBuffer(iemiPdf, 'iemi-edition-sample.pdf');
  memDb
    .prepare(
      `UPDATE kb_documents SET report_edition_year = 2024, publication_year = 2025 WHERE filename = 'iemi-edition-sample.pdf'`
    )
    .run();

  const usPdf = await buildTestPdfBuffer([
    'In the United States, states reported over 500 heavy-duty fast charging ports in 2024.',
  ]);
  await kb.ingestBuffer(usPdf, 'us-charging-sample.pdf');

  // 1. Generic year=2024 finds reportEditionYear=2024 even though publicationYear=2025 (RET-16 regression fix)
  const genericYear = retriever.retrieve({
    query: 'India public charging stations 25,000 Karnataka Maharashtra',
    year: 2024,
    geography: 'India',
    numericOnly: true,
    topK: 5,
  });
  assert.equal(genericYear.noEvidence, false);
  assert.equal(genericYear.results[0].reportEditionYear, 2024);
  assert.equal(genericYear.results[0].publicationYear, 2025);

  // 2. Strict publicationYear=2024 returns noEvidence because actual launch year is 2025
  const strictPub = retriever.retrieve({
    query: 'India public charging stations 25,000',
    publicationYear: 2024,
    topK: 5,
  });
  assert.equal(strictPub.noEvidence, true);

  // 3. Strict editionYear=2024 matches cleanly
  const strictEd = retriever.retrieve({
    query: 'India public charging stations 25,000',
    editionYear: 2024,
    topK: 5,
  });
  assert.equal(strictEd.noEvidence, false);

  // 4. India geography filter must NOT falsely match "the United States" via "states"
  const indiaFilter = retriever.retrieve({
    query: 'heavy-duty fast charging ports 500',
    geography: 'India',
    topK: 5,
  });
  assert.equal(indiaFilter.noEvidence, true);

  memDb.close();
});
