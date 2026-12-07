import { ValidationError } from './errors';
import type { EvaluationCategory, EvaluationStatus, FeedbackRating } from '../types';

const VALID_CATEGORIES = new Set<EvaluationCategory>([
  'answer_correctness',
  'document_grounding',
  'citation_validity',
  'refusal_behaviour',
  'out_of_scope',
]);

const VALID_RATINGS = new Set<FeedbackRating>(['helpful', 'unhelpful']);
const VALID_EVAL_STATUSES = new Set<EvaluationStatus>(['pending', 'passed', 'failed']);

export function requireNonEmptyString(
  val: unknown,
  fieldName: string,
  maxLength = 4000
): string {
  if (typeof val !== 'string') {
    throw new ValidationError(`Field "${fieldName}" must be a string.`);
  }
  const trimmed = val.trim();
  if (!trimmed) {
    throw new ValidationError(`Field "${fieldName}" cannot be empty.`);
  }
  if (trimmed.length > maxLength) {
    throw new ValidationError(
      `Field "${fieldName}" exceeds maximum length of ${maxLength} characters.`
    );
  }
  return trimmed;
}

export function optionalString(
  val: unknown,
  fieldName: string,
  maxLength = 4000
): string | undefined {
  if (val === undefined || val === null) return undefined;
  if (typeof val !== 'string') {
    throw new ValidationError(`Field "${fieldName}" must be a string.`);
  }
  const trimmed = val.trim();
  if (trimmed.length > maxLength) {
    throw new ValidationError(
      `Field "${fieldName}" exceeds maximum length of ${maxLength} characters.`
    );
  }
  return trimmed;
}

export function validateIdParam(val: unknown, fieldName = 'id'): string {
  const str = requireNonEmptyString(val, fieldName, 160);
  if (!/^[a-zA-Z0-9._-]+$/.test(str)) {
    throw new ValidationError(`Invalid "${fieldName}" identifier format.`);
  }
  return str;
}

export function validateChatRequest(body: unknown): {
  conversationId: string;
  question: string;
  documentIds?: string[];
} {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('Request body must be a JSON object.');
  }
  const raw = body as Record<string, unknown>;
  const conversationId = validateIdParam(raw.conversationId, 'conversationId');
  const question = requireNonEmptyString(raw.question, 'question', 2000);

  let documentIds: string[] | undefined;
  if (raw.documentIds !== undefined) {
    if (!Array.isArray(raw.documentIds)) {
      throw new ValidationError('Field "documentIds" must be an array of document IDs.');
    }
    if (raw.documentIds.length > 50) {
      throw new ValidationError('Too many document IDs specified.');
    }
    documentIds = raw.documentIds.map((id, idx) =>
      validateIdParam(id, `documentIds[${idx}]`)
    );
  }

  return { conversationId, question, documentIds };
}

export function validateRenameConversationRequest(body: unknown): { title: string } {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('Request body must be a JSON object.');
  }
  const raw = body as Record<string, unknown>;
  const title = requireNonEmptyString(raw.title, 'title', 160);
  return { title };
}

export function validateCreateEvaluationRequest(body: unknown): {
  question: string;
  category: EvaluationCategory;
  expectedAnswer: string;
  expectedSources: string[];
  expectedSourcePages?: string[];
  requiredFacts?: string[];
} {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('Request body must be a JSON object.');
  }
  const raw = body as Record<string, unknown>;
  const question = requireNonEmptyString(raw.question, 'question', 1500);
  const expectedAnswer = requireNonEmptyString(raw.expectedAnswer, 'expectedAnswer', 3000);

  if (typeof raw.category !== 'string' || !VALID_CATEGORIES.has(raw.category as EvaluationCategory)) {
    throw new ValidationError(
      `Invalid "category". Allowed values: ${Array.from(VALID_CATEGORIES).join(', ')}.`
    );
  }

  if (!Array.isArray(raw.expectedSources)) {
    throw new ValidationError('Field "expectedSources" must be an array of strings.');
  }
  const expectedSources = raw.expectedSources
    .map((s) => (typeof s === 'string' ? s.trim() : ''))
    .filter(Boolean)
    .slice(0, 20);

  const expectedSourcePages = Array.isArray(raw.expectedSourcePages)
    ? raw.expectedSourcePages
        .map((s) => (typeof s === 'string' ? s.trim() : ''))
        .filter(Boolean)
        .slice(0, 20)
    : undefined;

  const requiredFacts = Array.isArray(raw.requiredFacts)
    ? raw.requiredFacts
        .map((s) => (typeof s === 'string' ? s.trim() : ''))
        .filter(Boolean)
        .slice(0, 20)
    : undefined;

  return {
    question,
    category: raw.category as EvaluationCategory,
    expectedAnswer,
    expectedSources,
    expectedSourcePages,
    requiredFacts,
  };
}

export function validateUpdateEvaluationReviewRequest(body: unknown): {
  status?: EvaluationStatus;
  reviewerNotes?: string | null;
  failureReason?: string | null;
} {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('Request body must be a JSON object.');
  }
  const raw = body as Record<string, unknown>;

  let status: EvaluationStatus | undefined;
  if (raw.status !== undefined) {
    if (typeof raw.status !== 'string' || !VALID_EVAL_STATUSES.has(raw.status as EvaluationStatus)) {
      throw new ValidationError(
        `Invalid "status". Allowed values: ${Array.from(VALID_EVAL_STATUSES).join(', ')}.`
      );
    }
    status = raw.status as EvaluationStatus;
  }

  let reviewerNotes: string | null | undefined;
  if (raw.reviewerNotes !== undefined) {
    reviewerNotes =
      raw.reviewerNotes === null
        ? null
        : requireNonEmptyString(raw.reviewerNotes, 'reviewerNotes', 2000);
  }

  let failureReason: string | null | undefined;
  if (raw.failureReason !== undefined) {
    failureReason =
      raw.failureReason === null
        ? null
        : optionalString(raw.failureReason, 'failureReason', 1000) ?? null;
  }

  if (status === undefined && reviewerNotes === undefined && failureReason === undefined) {
    throw new ValidationError('At least one field (status, reviewerNotes, failureReason) is required.');
  }

  return { status, reviewerNotes, failureReason };
}

export function validateRunEvaluationRequest(body: unknown): {
  testCaseIds?: string[];
  limit?: number;
} {
  if (body === undefined || body === null) {
    return {};
  }
  if (typeof body !== 'object') {
    throw new ValidationError('Request body must be a JSON object.');
  }
  const raw = body as Record<string, unknown>;

  let testCaseIds: string[] | undefined;
  if (raw.testCaseIds !== undefined) {
    if (!Array.isArray(raw.testCaseIds)) {
      throw new ValidationError('Field "testCaseIds" must be an array of IDs.');
    }
    testCaseIds = raw.testCaseIds.map((id, idx) =>
      validateIdParam(id, `testCaseIds[${idx}]`)
    );
  }

  let limit: number | undefined;
  if (raw.limit !== undefined) {
    if (typeof raw.limit !== 'number' || !Number.isInteger(raw.limit) || raw.limit < 1 || raw.limit > 50) {
      throw new ValidationError('Field "limit" must be an integer between 1 and 50.');
    }
    limit = raw.limit;
  }

  return { testCaseIds, limit };
}

export function validateFeedbackRequest(body: unknown): {
  conversationId: string;
  messageId: string;
  question: string;
  answer: string;
  rating: FeedbackRating;
  comment: string;
} {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('Request body must be a JSON object.');
  }
  const raw = body as Record<string, unknown>;
  const conversationId = validateIdParam(raw.conversationId, 'conversationId');
  const messageId = validateIdParam(raw.messageId, 'messageId');
  const question = requireNonEmptyString(raw.question, 'question', 2000);
  const answer = optionalString(raw.answer, 'answer', 12000) ?? '';

  if (typeof raw.rating !== 'string' || !VALID_RATINGS.has(raw.rating as FeedbackRating)) {
    throw new ValidationError('Field "rating" must be "helpful" or "unhelpful".');
  }

  const comment = optionalString(raw.comment, 'comment', 2000) ?? '';

  return {
    conversationId,
    messageId,
    question,
    answer,
    rating: raw.rating as FeedbackRating,
    comment,
  };
}
