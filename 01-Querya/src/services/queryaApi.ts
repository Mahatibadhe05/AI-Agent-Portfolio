import { apiRequest } from './apiClient';
import type {
  Citation,
  Conversation,
  EvaluationCategory,
  EvaluationStatus,
  EvaluationTestCase,
  FeedbackRating,
  FeedbackRecord,
  KnowledgeDocument,
} from '../types';

export interface SendChatQuestionRequest {
  conversationId: string;
  question: string;
  documentIds?: string[];
}

export interface SendChatQuestionResponse {
  messageId: string;
  answer: string;
  status: 'complete' | 'refusal';
  citations: Citation[];
}

export interface CreateEvaluationTestCaseRequest {
  question: string;
  category: EvaluationCategory;
  expectedAnswer: string;
  expectedSources: string[];
}

export interface SubmitFeedbackRequest {
  conversationId: string;
  messageId: string;
  question: string;
  answer: string;
  rating: FeedbackRating;
  comment?: string;
}

export interface ReviewEvaluationTestCaseRequest {
  status?: EvaluationStatus;
  reviewerNotes?: string | null;
  failureReason?: string | null;
}

export interface HealthResponse {
  status: string;
  timestamp: string;
  port: number;
  geminiConfigured: boolean;
  models: {
    generation: string;
    embedding: string;
    embeddingDimensions: number;
  };
  knowledgeBase: {
    documentsCount: number;
    pagesCount: number;
    chunksCount: number;
    embeddedChunksCount: number;
  };
}

export const healthService = {
  check(): Promise<HealthResponse> {
    return apiRequest<HealthResponse>('/api/health', {
      method: 'GET',
      timeoutMs: 5000,
    });
  },
};

export const chatService = {
  sendQuestion(payload: SendChatQuestionRequest): Promise<SendChatQuestionResponse> {
    return apiRequest<SendChatQuestionResponse>('/api/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 45000,
    });
  },
};

export const documentService = {
  listDocuments(): Promise<KnowledgeDocument[]> {
    return apiRequest<KnowledgeDocument[]>('/api/documents', {
      method: 'GET',
    });
  },

  uploadDocument(file: File): Promise<KnowledgeDocument> {
    const formData = new FormData();
    formData.append('file', file);
    return apiRequest<KnowledgeDocument>('/api/documents/upload', {
      method: 'POST',
      body: formData,
      timeoutMs: 120000,
    });
  },

  deleteDocument(documentId: string): Promise<void> {
    return apiRequest<void>(`/api/documents/${encodeURIComponent(documentId)}`, {
      method: 'DELETE',
    });
  },
};

export const conversationService = {
  listConversations(): Promise<Conversation[]> {
    return apiRequest<Conversation[]>('/api/conversations', {
      method: 'GET',
    });
  },

  renameConversation(conversationId: string, title: string): Promise<Conversation> {
    return apiRequest<Conversation>(
      `/api/conversations/${encodeURIComponent(conversationId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ title }),
      }
    );
  },

  deleteConversation(conversationId: string): Promise<void> {
    return apiRequest<void>(
      `/api/conversations/${encodeURIComponent(conversationId)}`,
      {
        method: 'DELETE',
      }
    );
  },
};

export const evaluationService = {
  listTestCases(): Promise<EvaluationTestCase[]> {
    return apiRequest<EvaluationTestCase[]>('/api/evaluations', {
      method: 'GET',
    });
  },

  createTestCase(payload: CreateEvaluationTestCaseRequest): Promise<EvaluationTestCase> {
    return apiRequest<EvaluationTestCase>('/api/evaluations/test-cases', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  reviewTestCase(
    id: string,
    payload: ReviewEvaluationTestCaseRequest
  ): Promise<EvaluationTestCase> {
    return apiRequest<EvaluationTestCase>(
      `/api/evaluations/test-cases/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  deleteTestCase(id: string): Promise<void> {
    return apiRequest<void>(
      `/api/evaluations/test-cases/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      }
    );
  },

  runEvaluation(testCaseIds?: string[]): Promise<EvaluationTestCase[]> {
    return apiRequest<EvaluationTestCase[]>('/api/evaluations/run', {
      method: 'POST',
      body: JSON.stringify({ testCaseIds }),
      timeoutMs: 300000,
    });
  },
};

export const feedbackService = {
  listFeedback(): Promise<FeedbackRecord[]> {
    return apiRequest<FeedbackRecord[]>('/api/feedback', {
      method: 'GET',
    });
  },

  submitFeedback(payload: SubmitFeedbackRequest): Promise<FeedbackRecord> {
    return apiRequest<FeedbackRecord>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
