export type DocumentFileType = 'PDF' | 'TXT' | 'DOCX';
export type DocumentStatus = 'selected' | 'uploading' | 'processing' | 'ready' | 'failed';
export type MessageStatus = 'complete' | 'loading' | 'refusal' | 'error';
export type FeedbackRating = 'helpful' | 'unhelpful';
export type EvaluationCategory =
  | 'answer_correctness'
  | 'document_grounding'
  | 'citation_validity'
  | 'refusal_behaviour'
  | 'out_of_scope';
export type EvaluationStatus = 'pending' | 'passed' | 'failed';
export type EvaluationExecutionState = 'not_run' | 'completed' | 'api_error';

export interface Citation {
  id: string;
  index: number;
  documentId: string;
  documentName: string;
  pageNumber?: number;
  printedPageNumber?: string;
  excerpt: string;
}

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

export interface ApprovedDocumentSpec {
  id: string;
  filename: string;
  displayTitle: string;
  category: string;
}

export interface ExtractedPage {
  documentId: string;
  documentName: string;
  pdfPageNumber: number;
  printedPageNumber: string | null;
  text: string;
  charCount: number;
  isEmptyOrUnreadable: boolean;
  warning?: string;
}

export interface TextChunk {
  chunkId: string;
  documentId: string;
  documentName: string;
  pdfPageNumber: number;
  printedPageNumber: string | null;
  chunkIndex: number;
  sectionHeading: string | null;
  text: string;
  tokenEstimate: number;
  textHash: string;
}

export interface BackendDocumentRecord {
  id: string;
  name: string;
  displayTitle: string;
  fileType: DocumentFileType;
  sizeBytes: number;
  contentHash: string;
  uploadedAt: string;
  ingestedAt: string;
  status: DocumentStatus;
  uploadProgress: number;
  statusMessage?: string;
  pageCount: number;
  emptyPageCount: number;
  emptyPages: number[];
  chunkCount: number;
  embeddedChunkCount: number;
  approvedOfficial: boolean;
  warnings: string[];
  localPreviewText?: string;
}

export interface VectorRecord {
  chunkId: string;
  documentId: string;
  textHash: string;
  model: string;
  dimensions: number;
  vector: number[];
  updatedAt: string;
}

export interface VectorIndexFile {
  model: string;
  dimensions: number;
  updatedAt: string;
  vectors: Record<string, VectorRecord>;
}

export interface RetrievedChunk {
  chunk: TextChunk;
  semanticScore: number;
  lexicalScore: number;
  combinedScore: number;
}

export interface StructuredModelCitation {
  citationKey?: string;
  sourceId: string;
  excerpt: string;
}

export interface StructuredModelOutput {
  status: 'complete' | 'refusal';
  answer: string;
  citations: StructuredModelCitation[];
}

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
