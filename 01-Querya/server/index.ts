import express from 'express';
import { pathToFileURL } from 'node:url';
import { loadConfig, type ServerConfig } from './config';
import { ConversationStore } from './rag/chatPipeline';
import {
  type EmbeddingClient,
  GeminiEmbeddingClient,
} from './rag/embeddings';
import { EvaluationService } from './rag/evaluationService';
import { FeedbackStore } from './rag/feedbackStore';
import {
  GeminiGenerationClient,
  type GenerationClient,
} from './rag/geminiService';
import { DocumentStore } from './rag/ingestion';
import { createApiRouter } from './routes/api';
import { errorMiddleware } from './utils/errors';

export interface AppOptions {
  config?: ServerConfig;
  embeddingClient?: EmbeddingClient;
  generationClient?: GenerationClient;
}

export function createApp(options: AppOptions = {}) {
  const config = options.config ?? loadConfig();
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Strict origin-restricted CORS
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && origin.replace(/\/+$/, '') === config.frontendOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET,POST,PATCH,DELETE,OPTIONS'
      );
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, X-Admin-Approval'
      );
    }
    if (req.method === 'OPTIONS') {
      res.status(204).send();
      return;
    }
    next();
  });

  const documentStore = new DocumentStore(config);
  const conversationStore = new ConversationStore(config);
  const feedbackStore = new FeedbackStore(config);
  const evaluationService = new EvaluationService(config, documentStore);

  let cachedEmbeddingClient: EmbeddingClient | undefined = options.embeddingClient;
  let cachedGenerationClient: GenerationClient | undefined =
    options.generationClient;

  const getEmbeddingClient = (): EmbeddingClient => {
    if (!cachedEmbeddingClient) {
      cachedEmbeddingClient = new GeminiEmbeddingClient(config);
    }
    return cachedEmbeddingClient;
  };

  const getGenerationClient = (): GenerationClient => {
    if (!cachedGenerationClient) {
      cachedGenerationClient = new GeminiGenerationClient(config);
    }
    return cachedGenerationClient;
  };

  app.use(
    '/api',
    createApiRouter({
      config,
      documentStore,
      conversationStore,
      feedbackStore,
      evaluationService,
      getEmbeddingClient,
      getGenerationClient,
    })
  );

  app.use((_req, res) => {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: 'API route not found.',
    });
  });

  app.use(errorMiddleware);

  return { app, config, documentStore, evaluationService };
}

const isEntryPoint =
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  const { app, config, documentStore, evaluationService } = createApp();
  // Ensure evaluation dataset and local ingestion state are initialized offline on boot (zero Gemini calls)
  evaluationService.ensureSeeded();
  documentStore
    .ingestKnowledgeBase(false)
    .then((report) => {
      console.log(
        `[Querya Backend] Knowledge base ready: ${report.documents.length} documents, ${report.totalPages} pages, ${report.totalChunks} chunks.`
      );
    })
    .catch((err) => {
      console.warn(
        '[Querya Backend] Initial offline knowledge base scan warning:',
        err instanceof Error ? err.message : err
      );
    })
    .finally(() => {
      const server = app.listen(config.port, config.host, () => {
        console.log(
          `[Querya Backend] Listening on http://${config.host}:${config.port} (CORS origin: ${config.frontendOrigin})`
        );
      });

      server.on('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE') {
          console.error(
            `[Querya Backend] Port ${config.port} on ${config.host} is already in use. Stop the existing process occupying port ${config.port} before restarting.`
          );
        } else {
          console.error('[Querya Backend] HTTP server error:', err.message);
        }
        process.exit(1);
      });

      let shuttingDown = false;
      const gracefulShutdown = (_signal: string) => {
        if (shuttingDown) return;
        shuttingDown = true;
        const timer = setTimeout(() => process.exit(0), 1500);
        timer.unref();
        server.close(() => {
          clearTimeout(timer);
          process.exit(0);
        });
        if (typeof server.closeAllConnections === 'function') {
          server.closeAllConnections();
        }
      };

      process.on('SIGINT', () => gracefulShutdown('SIGINT'));
      process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    });
}
