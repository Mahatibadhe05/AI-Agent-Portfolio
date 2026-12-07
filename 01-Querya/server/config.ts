import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config();

export interface ServerConfig {
  port: number;
  host: string;
  frontendOrigin: string;
  geminiApiKey: string;
  geminiGenerationModel: string;
  geminiEmbeddingModel: string;
  geminiEmbeddingDimensions: number;
  knowledgeBaseDir: string;
  dataDir: string;
  minSemanticScore: number;
  minCombinedScore: number;
  retrievalTopK: number;
  requestTimeoutMs: number;
  maxRetries: number;
  baseRetryDelayMs: number;
  evalDelayMs: number;
  adminUploadSecret: string;
}

function parseNumberEnv(
  raw: string | undefined,
  fallback: number,
  min?: number,
  max?: number
): number {
  if (!raw || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  if (min !== undefined && parsed < min) return min;
  if (max !== undefined && parsed > max) return max;
  return parsed;
}

export function loadConfig(rootDir: string = process.cwd()): ServerConfig {
  const frontendOrigin =
    (process.env.APP_URL || process.env.FRONTEND_ORIGIN || 'http://localhost:3000')
      .trim()
      .replace(/\/+$/, '');

  return {
    port: parseNumberEnv(process.env.PORT || process.env.BACKEND_PORT, 8000, 1, 65535),
    host: (process.env.BACKEND_HOST || '127.0.0.1').trim(),
    frontendOrigin,
    geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
    geminiGenerationModel: (
      process.env.GEMINI_GENERATION_MODEL || 'gemini-2.5-flash'
    ).trim(),
    geminiEmbeddingModel: (
      process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001'
    ).trim(),
    geminiEmbeddingDimensions: parseNumberEnv(
      process.env.GEMINI_EMBEDDING_DIMENSIONS,
      768,
      64,
      3072
    ),
    knowledgeBaseDir: path.resolve(
      rootDir,
      process.env.KNOWLEDGE_BASE_DIR || 'knowledge_base'
    ),
    dataDir: path.resolve(rootDir, process.env.QUERYA_DATA_DIR || 'data'),
    minSemanticScore: parseNumberEnv(process.env.RAG_MIN_SEMANTIC_SCORE, 0.35, 0, 1),
    minCombinedScore: parseNumberEnv(process.env.RAG_MIN_COMBINED_SCORE, 0.30, 0, 1),
    retrievalTopK: parseNumberEnv(process.env.RAG_TOP_K, 10, 1, 20),
    requestTimeoutMs: parseNumberEnv(process.env.GEMINI_TIMEOUT_MS, 25000, 1000, 120000),
    maxRetries: parseNumberEnv(process.env.GEMINI_MAX_RETRIES, 3, 0, 5),
    baseRetryDelayMs: parseNumberEnv(process.env.GEMINI_RETRY_BASE_MS, 1000, 100, 10000),
    evalDelayMs: parseNumberEnv(process.env.EVAL_DELAY_MS, 1200, 0, 30000),
    adminUploadSecret: (process.env.ADMIN_UPLOAD_SECRET || '').trim(),
  };
}
