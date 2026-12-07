import type {
  DocumentFileType,
  EvaluationCategory,
  EvaluationSummary,
  EvaluationTestCase,
} from '../types';

export const ALLOWED_EXTENSIONS: Record<string, DocumentFileType> = {
  '.pdf': 'PDF',
  '.txt': 'TXT',
  '.docx': 'DOCX',
};

export const MAX_DOCUMENT_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export function formatDocumentDisplayName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'Untitled Document';
  return trimmed.replace(/\+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}

export function validateDocumentFile(file: {
  name: string;
  size: number;
}): { valid: true; fileType: DocumentFileType } | { valid: false; error: string } {
  const lowerName = file.name.trim().toLowerCase();
  const dotIdx = lowerName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : '';
  const fileType = ALLOWED_EXTENSIONS[ext];

  if (!fileType) {
    return {
      valid: false,
      error: `Unsupported file type "${ext || 'unknown'}". Only PDF, TXT, and DOCX documents are accepted.`,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: `"${file.name}" appears to be empty (0 B).`,
    };
  }

  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    return {
      valid: false,
      error: `"${file.name}" exceeds the 25 MB document limit (${formatFileSize(file.size)}).`,
    };
  }

  return { valid: true, fileType };
}

export function formatRelativeTimestamp(isoString: string, now: Date = new Date()): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';

  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  const timeStr = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  if (sameDay) return `Today, ${timeStr}`;
  if (isYesterday) return `Yesterday, ${timeStr}`;

  const dateStr = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
  return `${dateStr}, ${timeStr}`;
}

export function formatShortDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function computeEvaluationSummary(cases: EvaluationTestCase[]): EvaluationSummary {
  const total = cases.length;
  let passed = 0;
  let failed = 0;
  let pending = 0;
  let apiErrors = 0;
  let notRun = 0;

  for (const tc of cases) {
    if (tc.status === 'passed') {
      passed += 1;
    } else if (tc.status === 'failed') {
      failed += 1;
    } else {
      pending += 1;
      if (tc.executionState === 'api_error') {
        apiErrors += 1;
      } else {
        notRun += 1;
      }
    }
  }

  const evaluatedCount = passed + failed;
  const accuracyPercent =
    evaluatedCount > 0 ? Math.round((passed / evaluatedCount) * 1000) / 10 : null;

  return {
    total,
    evaluatedCount,
    passed,
    failed,
    pending,
    apiErrors,
    notRun,
    accuracyPercent,
  };
}

export const EVALUATION_CATEGORY_LABELS: Record<EvaluationCategory, string> = {
  answer_correctness: 'Answer Correctness',
  document_grounding: 'Document Grounding',
  citation_validity: 'Citation Validity',
  refusal_behaviour: 'Refusal Behaviour',
  out_of_scope: 'Out-of-Scope Questions',
};

export function createConversationTitle(prompt: string): string {
  const clean = prompt.trim().replace(/\s+/g, ' ');
  if (!clean) return 'Untitled Conversation';
  if (clean.length <= 54) return clean;
  return `${clean.slice(0, 51).trimEnd()}...`;
}

export function serializeEvaluationsToCsv(cases: EvaluationTestCase[]): string {
  const headers = [
    'Test ID',
    'Question',
    'Category',
    'Expected Answer',
    'Actual Answer',
    'Expected Sources',
    'Actual Sources',
    'Status',
    'Execution State',
    'Failure Reason',
    'Reviewer Notes',
  ];

  const escapeCell = (val: string) => {
    const safe = val.replace(/"/g, '""');
    return /[",\n\r]/.test(safe) ? `"${safe}"` : safe;
  };

  const rows = cases.map((tc) => [
    tc.testCode,
    tc.question,
    EVALUATION_CATEGORY_LABELS[tc.category],
    tc.expectedAnswer,
    tc.actualAnswer ?? '',
    tc.expectedSources.join('; '),
    tc.actualSources.join('; '),
    tc.status,
    tc.executionState ?? (tc.status === 'pending' ? 'not_run' : 'completed'),
    tc.failureReason ?? '',
    tc.reviewerNotes ?? '',
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}
