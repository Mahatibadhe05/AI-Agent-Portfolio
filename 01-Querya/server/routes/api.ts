import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import type { ServerConfig } from '../config';
import type { ChatMessage } from '../types';
import { ValidationError } from '../utils/errors';
import {
  validateChatRequest,
  validateCreateEvaluationRequest,
  validateFeedbackRequest,
  validateIdParam,
  validateRenameConversationRequest,
  validateRunEvaluationRequest,
  validateUpdateEvaluationReviewRequest,
} from '../utils/validation';
import {
  ConversationStore,
  runGroundedQuery,
} from '../rag/chatPipeline';
import type { EmbeddingClient } from '../rag/embeddings';
import type { EvaluationService } from '../rag/evaluationService';
import type { FeedbackStore } from '../rag/feedbackStore';
import type { GenerationClient } from '../rag/geminiService';
import type { DocumentStore } from '../rag/ingestion';

export interface ApiRouterDeps {
  config: ServerConfig;
  documentStore: DocumentStore;
  conversationStore: ConversationStore;
  feedbackStore: FeedbackStore;
  evaluationService: EvaluationService;
  getEmbeddingClient: () => EmbeddingClient;
  getGenerationClient: () => GenerationClient;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB
    files: 1,
  },
});

export function createApiRouter(deps: ApiRouterDeps): Router {
  const router = Router();

  // Health check
  router.get('/health', (_req, res) => {
    const docs = deps.documentStore.getDocuments();
    const pages = deps.documentStore.getPages();
    const chunks = deps.documentStore.getChunks();
    const vectorIndex = deps.documentStore.getVectorIndex();
    const embeddedChunksCount = chunks.filter((c) => {
      const rec = vectorIndex.vectors[c.chunkId];
      return (
        rec &&
        rec.textHash === c.textHash &&
        rec.model === deps.config.geminiEmbeddingModel &&
        rec.dimensions === deps.config.geminiEmbeddingDimensions
      );
    }).length;

    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      port: deps.config.port,
      geminiConfigured: deps.config.geminiApiKey.length > 0,
      models: {
        generation: deps.config.geminiGenerationModel,
        embedding: deps.config.geminiEmbeddingModel,
        embeddingDimensions: deps.config.geminiEmbeddingDimensions,
      },
      knowledgeBase: {
        documentsCount: docs.length,
        pagesCount: pages.length,
        chunksCount: chunks.length,
        embeddedChunksCount,
      },
    });
  });

  // Documents
  router.get('/documents', (_req, res) => {
    res.json(deps.documentStore.getDocuments());
  });

  router.post('/documents/upload', upload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) {
        throw new ValidationError('No file provided in multipart field "file".');
      }
      const adminHeader = req.header('X-Admin-Approval');
      const doc = await deps.documentStore.handleApprovedUpload(
        {
          originalname: req.file.originalname,
          buffer: req.file.buffer,
          size: req.file.size,
        },
        adminHeader
      );
      res.status(201).json(doc);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/documents/:id', (req, res, next) => {
    try {
      const id = validateIdParam(req.params.id, 'id');
      deps.documentStore.deleteDocument(id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  // Chat
  router.post('/chat', async (req, res, next) => {
    try {
      const payload = validateChatRequest(req.body);
      const existingConv = deps.conversationStore.getById(payload.conversationId);
      const docs = deps.documentStore.getDocuments();
      const attachedNames = payload.documentIds
        ? docs
            .filter((d) => payload.documentIds?.includes(d.id))
            .map((d) => d.name)
        : undefined;

      const result = await runGroundedQuery({
        question: payload.question,
        documentIds: payload.documentIds,
        conversationHistory: existingConv?.messages,
        store: deps.documentStore,
        embeddingClient: deps.getEmbeddingClient(),
        generationClient: deps.getGenerationClient(),
        config: deps.config,
      });

      const assistantMsg: ChatMessage = {
        id: result.messageId || `msg_a_${crypto.randomUUID().slice(0, 8)}`,
        role: 'assistant',
        content: result.answer,
        timestamp: new Date().toISOString(),
        status: result.status,
        citations: result.citations,
      };

      deps.conversationStore.upsertTurn({
        conversationId: payload.conversationId,
        question: payload.question,
        attachedDocumentNames: attachedNames,
        assistantMessage: assistantMsg,
      });

      res.json({
        messageId: assistantMsg.id,
        answer: result.answer,
        status: result.status,
        citations: result.citations,
      });
    } catch (err) {
      next(err);
    }
  });

  // Conversations
  router.get('/conversations', (_req, res) => {
    res.json(deps.conversationStore.list());
  });

  router.patch('/conversations/:id', (req, res, next) => {
    try {
      const id = validateIdParam(req.params.id, 'id');
      const { title } = validateRenameConversationRequest(req.body);
      const updated = deps.conversationStore.rename(id, title);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/conversations/:id', (req, res, next) => {
    try {
      const id = validateIdParam(req.params.id, 'id');
      deps.conversationStore.delete(id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  // Evaluations
  router.get('/evaluations', (_req, res) => {
    res.json(deps.evaluationService.list());
  });

  router.post('/evaluations/test-cases', (req, res, next) => {
    try {
      const input = validateCreateEvaluationRequest(req.body);
      const created = deps.evaluationService.createTestCase(input);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/evaluations/test-cases/:id', (req, res, next) => {
    try {
      const id = validateIdParam(req.params.id, 'id');
      const input = validateUpdateEvaluationReviewRequest(req.body);
      const updated = deps.evaluationService.reviewTestCase(id, input);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/evaluations/test-cases/:id', (req, res, next) => {
    try {
      const id = validateIdParam(req.params.id, 'id');
      deps.evaluationService.deleteTestCase(id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.post('/evaluations/run', async (req, res, next) => {
    try {
      const { testCaseIds, limit } = validateRunEvaluationRequest(req.body);
      const results = await deps.evaluationService.runEvaluations({
        testCaseIds,
        limit,
        embeddingClient: deps.getEmbeddingClient(),
        generationClient: deps.getGenerationClient(),
      });
      res.json(results);
    } catch (err) {
      next(err);
    }
  });

  // Feedback
  router.get('/feedback', (_req, res) => {
    res.json(deps.feedbackStore.list());
  });

  router.post('/feedback', (req, res, next) => {
    try {
      const input = validateFeedbackRequest(req.body);
      const record = deps.feedbackStore.upsertFeedback(input);
      res.status(201).json(record);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
