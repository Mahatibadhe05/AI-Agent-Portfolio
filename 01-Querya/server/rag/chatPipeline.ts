import crypto from 'node:crypto';
import path from 'node:path';
import type { ServerConfig } from '../config';
import { readJsonSync, writeJsonAtomicSync } from '../storage/jsonStore';
import type { ChatMessage, Citation, Conversation } from '../types';
import { NotFoundError } from '../utils/errors';
import {
  REFUSAL_MESSAGE,
  validateModelResponse,
} from './citationValidator';
import type { EmbeddingClient } from './embeddings';
import type { GenerationClient } from './geminiService';
import type { DocumentStore } from './ingestion';
import { retrieveRelevantChunks } from './retrieval';

export interface ChatExecutionResult {
  messageId: string;
  answer: string;
  status: 'complete' | 'refusal';
  citations: Citation[];
  validationFailed?: boolean;
  validationFailureReason?: string;
}

export class ConversationStore {
  private readonly filePath: string;

  constructor(config: ServerConfig) {
    this.filePath = path.join(config.dataDir, 'conversations.json');
  }

  public list(): Conversation[] {
    return readJsonSync<Conversation[]>(this.filePath, []);
  }

  public getById(id: string): Conversation | undefined {
    return this.list().find((c) => c.id === id);
  }

  public upsertTurn(params: {
    conversationId: string;
    question: string;
    attachedDocumentNames?: string[];
    assistantMessage: ChatMessage;
  }): Conversation {
    const all = this.list();
    const now = new Date().toISOString();
    const existingIdx = all.findIndex((c) => c.id === params.conversationId);

    const userMsg: ChatMessage = {
      id: `msg_u_${crypto.randomUUID().slice(0, 8)}`,
      role: 'user',
      content: params.question,
      timestamp: now,
      status: 'complete',
      attachedDocumentNames:
        params.attachedDocumentNames && params.attachedDocumentNames.length > 0
          ? params.attachedDocumentNames
          : undefined,
    };

    if (existingIdx === -1) {
      const cleanTitle = params.question.trim().replace(/\s+/g, ' ');
      const title =
        cleanTitle.length <= 54
          ? cleanTitle
          : `${cleanTitle.slice(0, 51).trimEnd()}...`;
      const created: Conversation = {
        id: params.conversationId,
        title,
        createdAt: now,
        updatedAt: now,
        messages: [userMsg, params.assistantMessage],
      };
      all.unshift(created);
      writeJsonAtomicSync(this.filePath, all);
      return created;
    }

    const existing = all[existingIdx];
    const updated: Conversation = {
      ...existing,
      updatedAt: now,
      messages: [...existing.messages, userMsg, params.assistantMessage],
    };
    all[existingIdx] = updated;
    writeJsonAtomicSync(this.filePath, all);
    return updated;
  }

  public rename(id: string, title: string): Conversation {
    const all = this.list();
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) {
      throw new NotFoundError(`Conversation "${id}" not found.`);
    }
    const updated: Conversation = {
      ...all[idx],
      title,
      updatedAt: new Date().toISOString(),
    };
    all[idx] = updated;
    writeJsonAtomicSync(this.filePath, all);
    return updated;
  }

  public delete(id: string): void {
    const all = this.list();
    if (!all.some((c) => c.id === id)) {
      throw new NotFoundError(`Conversation "${id}" not found.`);
    }
    const next = all.filter((c) => c.id !== id);
    writeJsonAtomicSync(this.filePath, next);
  }
}

export async function runGroundedQuery(params: {
  question: string;
  documentIds?: string[];
  conversationHistory?: ChatMessage[];
  store: DocumentStore;
  embeddingClient: EmbeddingClient;
  generationClient: GenerationClient;
  config: ServerConfig;
}): Promise<ChatExecutionResult> {
  const chunks = params.store.getChunks();
  const vectorIndex = params.store.getVectorIndex();
  const messageId = `msg_a_${crypto.randomUUID().slice(0, 10)}`;

  if (chunks.length === 0 || Object.keys(vectorIndex.vectors).length === 0) {
    return {
      messageId,
      answer: REFUSAL_MESSAGE,
      status: 'refusal',
      citations: [],
    };
  }

  const retrieval = await retrieveRelevantChunks({
    query: params.question,
    chunks,
    vectorIndex,
    embeddingClient: params.embeddingClient,
    config: params.config,
    documentIds: params.documentIds,
  });
  if (process.env.QUERYA_RAG_DEBUG === '1') {
    console.log('[RAG DEBUG]', { retrievedChunks: retrieval.chunks.length,
      vectorsEvaluated: retrieval.vectorsEvaluated,
      scores: retrieval.chunks.map(r => ({ document: r.chunk.documentName,
        page: r.chunk.pdfPageNumber, semantic: r.semanticScore, combined: r.combinedScore })) });
  }
  if (retrieval.chunks.length === 0) {
    return {
      messageId,
      answer: REFUSAL_MESSAGE,
      status: 'refusal',
      citations: [],
    };
  }

  const modelOutput = await params.generationClient.generateGroundedAnswer({
    question: params.question,
    retrievedChunks: retrieval.chunks,
    conversationHistory: params.conversationHistory,
  });

  const validated = validateModelResponse(modelOutput, retrieval.chunks);
  if (process.env.QUERYA_RAG_DEBUG === '1') {
    console.log('[RAG VALIDATION]', { modelStatus: modelOutput.status,
      finalStatus: validated.status, validationFailed: validated.validationFailed,
      reason: validated.failureReason });
  }

  return {
    messageId,
    answer: validated.answer,
    status: validated.status,
    citations: validated.citations,
    validationFailed: validated.validationFailed,
    validationFailureReason: validated.failureReason,
  };
}
