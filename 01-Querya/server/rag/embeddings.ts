import { GoogleGenAI } from '@google/genai';
import type { ServerConfig } from '../config';
import type { TextChunk, VectorIndexFile, VectorRecord } from '../types';
import { AppError, UpstreamApiError } from '../utils/errors';
import { retryWithBackoff, withTimeout } from '../utils/retry';
import type { DocumentStore } from './ingestion';

export interface EmbeddingClient {
  embedTexts(
    texts: string[],
    taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY',
    titles?: string[]
  ): Promise<number[][]>;
}

export class GeminiEmbeddingClient implements EmbeddingClient {
  private readonly ai: GoogleGenAI;
  private readonly config: ServerConfig;
  public retryCount = 0;

  constructor(config: ServerConfig, aiClient?: GoogleGenAI) {
    if (!config.geminiApiKey && !aiClient) {
      throw new AppError(
        'GEMINI_API_KEY is not configured on the server.',
        500,
        'CONFIG_ERROR'
      );
    }
    this.config = config;
    this.ai = aiClient ?? new GoogleGenAI({ apiKey: config.geminiApiKey });
  }

  public async embedTexts(
    texts: string[],
    taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY',
    _titles?: string[]
  ): Promise<number[][]> {
    if (texts.length === 0) return [];

    return retryWithBackoff(
      async () => {
        const response = await withTimeout(
          (signal) =>
            this.ai.models.embedContent({
              model: this.config.geminiEmbeddingModel,
              contents: texts,
              config: {
                taskType,
                outputDimensionality: this.config.geminiEmbeddingDimensions,
                abortSignal: signal,
              },
            }),
          this.config.requestTimeoutMs
        );

        const embeddings = response.embeddings ?? [];
        if (embeddings.length !== texts.length) {
          throw new UpstreamApiError(
            `Embedding count mismatch: expected ${texts.length}, received ${embeddings.length}.`,
            502,
            'UPSTREAM_ERROR',
            false
          );
        }

        return embeddings.map((entry, idx) => {
          const values = entry.values;
          if (!Array.isArray(values) || values.length === 0) {
            throw new UpstreamApiError(
              `Missing embedding vector at batch index ${idx}.`,
              502,
              'UPSTREAM_ERROR',
              false
            );
          }
          if (values.length !== this.config.geminiEmbeddingDimensions) {
            throw new UpstreamApiError(
              `Embedding dimension mismatch: expected ${this.config.geminiEmbeddingDimensions}, got ${values.length}.`,
              502,
              'UPSTREAM_ERROR',
              false
            );
          }
          return values;
        });
      },
      {
        maxRetries: this.config.maxRetries,
        baseDelayMs: this.config.baseRetryDelayMs,
        onRetry: () => {
          this.retryCount += 1;
        },
      }
    );
  }
}

export interface EmbeddingSyncSummary {
  totalChunks: number;
  cachedHits: number;
  newlyEmbedded: number;
  apiRequestsMade: number;
  retries: number;
  failures: number;
  model: string;
  dimensions: number;
}

export function getChunksNeedingEmbedding(
  chunks: TextChunk[],
  index: VectorIndexFile,
  model: string,
  dimensions: number
): TextChunk[] {
  const modelChanged = index.model !== model || index.dimensions !== dimensions;
  return chunks.filter((chunk) => {
    if (modelChanged) return true;
    const existing = index.vectors[chunk.chunkId];
    return (
      !existing ||
      existing.textHash !== chunk.textHash ||
      existing.model !== model ||
      existing.dimensions !== dimensions ||
      existing.vector.length !== dimensions
    );
  });
}

export async function syncDocumentEmbeddings(
  store: DocumentStore,
  config: ServerConfig,
  client?: EmbeddingClient,
  batchSize = 20
): Promise<EmbeddingSyncSummary> {
  const chunks = store.getChunks();
  let index = store.getVectorIndex();

  if (
    index.model !== config.geminiEmbeddingModel ||
    index.dimensions !== config.geminiEmbeddingDimensions
  ) {
    index = {
      model: config.geminiEmbeddingModel,
      dimensions: config.geminiEmbeddingDimensions,
      updatedAt: new Date().toISOString(),
      vectors: {},
    };
  }

  const missingChunks = getChunksNeedingEmbedding(
    chunks,
    index,
    config.geminiEmbeddingModel,
    config.geminiEmbeddingDimensions
  );

  const cachedHits = chunks.length - missingChunks.length;
  if (missingChunks.length === 0) {
    return {
      totalChunks: chunks.length,
      cachedHits,
      newlyEmbedded: 0,
      apiRequestsMade: 0,
      retries: 0,
      failures: 0,
      model: config.geminiEmbeddingModel,
      dimensions: config.geminiEmbeddingDimensions,
    };
  }

  const embClient = client ?? new GeminiEmbeddingClient(config);
  let apiRequestsMade = 0;
  let newlyEmbedded = 0;
  let failures = 0;

  for (let i = 0; i < missingChunks.length; i += batchSize) {
    const batch = missingChunks.slice(i, i + batchSize);
    try {
      const vectors = await embClient.embedTexts(
        batch.map((c) => c.text),
        'RETRIEVAL_DOCUMENT'
      );
      apiRequestsMade += 1;

      const now = new Date().toISOString();
      batch.forEach((chunk, idx) => {
        const record: VectorRecord = {
          chunkId: chunk.chunkId,
          documentId: chunk.documentId,
          textHash: chunk.textHash,
          model: config.geminiEmbeddingModel,
          dimensions: config.geminiEmbeddingDimensions,
          vector: vectors[idx],
          updatedAt: now,
        };
        index.vectors[chunk.chunkId] = record;
        newlyEmbedded += 1;
      });

      index.updatedAt = now;
      store.saveVectorIndex(index);
    } catch (err) {
      failures += 1;
      store.refreshDocumentEmbeddingCounts();
      throw err;
    }
  }

  store.refreshDocumentEmbeddingCounts();

  const retries = embClient instanceof GeminiEmbeddingClient ? embClient.retryCount : 0;

  return {
    totalChunks: chunks.length,
    cachedHits,
    newlyEmbedded,
    apiRequestsMade,
    retries,
    failures,
    model: config.geminiEmbeddingModel,
    dimensions: config.geminiEmbeddingDimensions,
  };
}
