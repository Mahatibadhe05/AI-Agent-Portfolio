import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEvaluationSummary,
  createConversationTitle,
  formatDocumentDisplayName,
  formatFileSize,
  serializeEvaluationsToCsv,
  validateDocumentFile,
} from './formatters';
import { parseInlineMarkdown, parseMarkdownBlocks } from './markdown';
import type { EvaluationTestCase } from '../types';

test('formatFileSize formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatFileSize(0), '0 B');
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(1536), '1.5 KB');
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.0 MB');
});

test('validateDocumentFile accepts PDF, TXT, DOCX and rejects unsupported files', () => {
  const pdf = validateDocumentFile({ name: 'KJSIT_Handbook.pdf', size: 102400 });
  assert.equal(pdf.valid, true);
  if (pdf.valid) assert.equal(pdf.fileType, 'PDF');

  const docx = validateDocumentFile({ name: 'Exam_Rules.DOCX', size: 45000 });
  assert.equal(docx.valid, true);
  if (docx.valid) assert.equal(docx.fileType, 'DOCX');

  const badExt = validateDocumentFile({ name: 'photo.png', size: 2048 });
  assert.equal(badExt.valid, false);

  const emptyFile = validateDocumentFile({ name: 'notes.txt', size: 0 });
  assert.equal(emptyFile.valid, false);
});

test('computeEvaluationSummary never invents accuracy when no evaluated tests exist', () => {
  const emptySummary = computeEvaluationSummary([]);
  assert.equal(emptySummary.total, 0);
  assert.equal(emptySummary.passed, 0);
  assert.equal(emptySummary.failed, 0);
  assert.equal(emptySummary.accuracyPercent, null);

  const pendingOnly: EvaluationTestCase[] = [
    {
      id: '1',
      testCode: 'TC-001',
      question: 'What is the attendance rule?',
      category: 'answer_correctness',
      expectedAnswer: 'Minimum 75% attendance required.',
      actualAnswer: null,
      expectedSources: ['Academic_Rules.pdf'],
      actualSources: [],
      status: 'pending',
      failureReason: null,
      createdAt: new Date().toISOString(),
      evaluatedAt: null,
    },
  ];
  const pendingSummary = computeEvaluationSummary(pendingOnly);
  assert.equal(pendingSummary.total, 1);
  assert.equal(pendingSummary.pending, 1);
  assert.equal(pendingSummary.accuracyPercent, null);

  const mixed: EvaluationTestCase[] = [
    ...pendingOnly,
    {
      ...pendingOnly[0],
      id: '2',
      testCode: 'TC-002',
      status: 'passed',
    },
    {
      ...pendingOnly[0],
      id: '3',
      testCode: 'TC-003',
      status: 'failed',
      failureReason: 'Missing citation',
    },
  ];
  const mixedSummary = computeEvaluationSummary(mixed);
  assert.equal(mixedSummary.total, 3);
  assert.equal(mixedSummary.evaluatedCount, 2);
  assert.equal(mixedSummary.passed, 1);
  assert.equal(mixedSummary.failed, 1);
  assert.equal(mixedSummary.accuracyPercent, 50);
});

test('parseMarkdownBlocks parses headings, lists, code blocks, and tables', () => {
  const md = [
    '## Exam Guidelines',
    'Students must maintain **75%** attendance [1].',
    '- Bring student ID card',
    '- Arrive 15 minutes early',
    '| Criteria | Requirement |',
    '| --- | --- |',
    '| Attendance | 75% |',
    '```json',
    '{"status": "ok"}',
    '```',
  ].join('\n');

  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks.length, 5);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'ul');
  assert.equal(blocks[3].type, 'table');
  assert.equal(blocks[4].type, 'code');
});

test('parseInlineMarkdown tokenizes bold, code, and numbered citations', () => {
  const tokens = parseInlineMarkdown('See **Section 4** using `portal` [1] and [2].');
  assert.deepEqual(
    tokens.filter((t) => t.type === 'citation'),
    [
      { type: 'citation', index: 1 },
      { type: 'citation', index: 2 },
    ]
  );
  assert.equal(
    tokens.some((t) => t.type === 'bold' && t.value === 'Section 4'),
    true
  );
  assert.equal(
    tokens.some((t) => t.type === 'code' && t.value === 'portal'),
    true
  );
});

test('createConversationTitle trims long questions cleanly and CSV export escapes values', () => {
  const title = createConversationTitle(
    'What are the detailed eligibility criteria for summer internships at KJSIT?'
  );
  assert.equal(title.endsWith('...'), true);
  assert.equal(title.length <= 54, true);

  const csv = serializeEvaluationsToCsv([
    {
      id: '1',
      testCode: 'TC-001',
      question: 'How do I apply, step by step?',
      category: 'document_grounding',
      expectedAnswer: 'Submit via "Exam Portal"',
      actualAnswer: null,
      expectedSources: ['Guide.pdf'],
      actualSources: [],
      status: 'pending',
      failureReason: null,
      createdAt: new Date().toISOString(),
      evaluatedAt: null,
    },
  ]);
  assert.equal(csv.includes('"How do I apply, step by step?"'), true);
  assert.equal(csv.includes('"Submit via ""Exam Portal"""'), true);
});

test('formatDocumentDisplayName normalizes plus signs while parseInlineMarkdown supports grouped citations', () => {
  assert.equal(
    formatDocumentDisplayName('07+Handbook+Library+Manual+April+2022.pdf'),
    '07 Handbook Library Manual April 2022.pdf'
  );
  assert.equal(
    formatDocumentDisplayName('10++Infrastructure+Policy.pdf'),
    '10 Infrastructure Policy.pdf'
  );

  const grouped = parseInlineMarkdown('Minimum 75% attendance is required [1, 2].');
  assert.deepEqual(
    grouped.filter((t) => t.type === 'citation'),
    [
      { type: 'citation', index: 1 },
      { type: 'citation', index: 2 },
    ]
  );
});
