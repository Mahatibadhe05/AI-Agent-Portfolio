export type NavPage =
  | 'chat'
  | 'knowledge-base'
  | 'evaluations'
  | 'conversations'
  | 'feedback'
  | 'about';

export type ThemeMode = 'light' | 'dark';

export interface Citation {
  id: string;
  index: number;
  documentId: string;
  documentName: string;
  pageNumber?: number;
  printedPageNumber?: string;
  excerpt: string;
}

export type MessageStatus = 'complete' | 'loading' | 'refusal' | 'error';

export type FeedbackRating = 'helpful' | 'unhelpful';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  status: MessageStatus;
  citations?: Citation[];
  attachedDocumentNames?: string[];
  errorDetail?: {
    title: string;
    message: string;
    code: 'BACKEND_NOT_CONNECTED' | 'NETWORK_ERROR' | 'SERVER_ERROR';
    endpoint?: string;
  };
  feedback?: {
    rating: FeedbackRating;
    comment?: string;
  };
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export type DocumentFileType = 'PDF' | 'TXT' | 'DOCX';

export type DocumentStatus =
  | 'selected'
  | 'uploading'
  | 'processing'
  | 'ready'
  | 'failed';

export interface KnowledgeDocument {
  id: string;
  name: string;
  fileType: DocumentFileType;
  sizeBytes: number;
  uploadedAt: string;
  status: DocumentStatus;
  uploadProgress: number;
  statusMessage?: string;
  localPreviewText?: string;
  fileRef?: File;
}

export type EvaluationCategory =
  | 'answer_correctness'
  | 'document_grounding'
  | 'citation_validity'
  | 'refusal_behaviour'
  | 'out_of_scope';

export type EvaluationStatus = 'pending' | 'passed' | 'failed';

export type EvaluationExecutionState = 'not_run' | 'completed' | 'api_error';

export interface EvaluationTestCase {
  id: string;
  testCode: string;
  question: string;
  category: EvaluationCategory;
  expectedAnswer: string;
  actualAnswer: string | null;
  expectedSources: string[];
  expectedSourcePages?: string[];
  requiredFacts?: string[];
  actualSources: string[];
  actualCitations?: Citation[];
  status: EvaluationStatus;
  executionState?: EvaluationExecutionState;
  failureReason: string | null;
  reviewerNotes?: string | null;
  manualOverride?: boolean;
  createdAt: string;
  evaluatedAt: string | null;
}

export interface EvaluationSummary {
  total: number;
  evaluatedCount: number;
  passed: number;
  failed: number;
  pending: number;
  apiErrors?: number;
  notRun?: number;
  accuracyPercent: number | null;
}

export interface FeedbackRecord {
  id: string;
  conversationId: string;
  messageId: string;
  question: string;
  answer: string;
  rating: FeedbackRating;
  comment: string;
  createdAt: string;
}

export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  type: ToastType;
}
