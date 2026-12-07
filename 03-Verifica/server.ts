import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { DEMO_BRIEF_ID, DEMO_INDIA_EV_BRIEF } from './src/data/demoBrief';
import { formatBriefAsMarkdown, validateResearchInput } from './src/lib/citationEngine';
import {
  addNotification,
  deleteBriefById,
  getBriefById,
  getLatestEvaluationRun,
  getSettings,
  listEvaluationRuns,
  listLiveBriefs,
  listNotifications,
  markAllNotificationsRead,
  saveBrief,
  saveEvaluationRun,
  updateSettings,
} from './server/db';
import { runLiveSubsetEvaluationSuite, runOfflineEvaluationSuite } from './server/evaluator';
import { evidenceRetriever } from './server/evidenceRetriever';
import { getGeminiModelName, runLiveResearchPipeline } from './server/geminiPipeline';
import { knowledgeBase } from './server/knowledgeBase';
import { runLocalKbResearchPipeline } from './server/localResearchPipeline';
import { generateOnePageBriefPdf } from './server/pdfExporter';
import {
  AppSettingsPatchSchema,
  EvaluationRunRequestSchema,
  KbReindexRequestSchema,
  KbSearchQuerySchema,
  type ResearchSSEEvent,
} from './src/types/verifica';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST?.trim() || '127.0.0.1';
let activeResearchLock = false;

function hasConfiguredGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== '' && key !== 'MY_GEMINI_API_KEY');
}

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'verifica',
    hasGeminiKey: hasConfiguredGeminiKey(),
    geminiModel: getGeminiModelName(),
  });
});

// Demo brief (explicitly labelled demonstration fixture, kept separate from live DB)
app.get('/api/demo-brief', (_req, res) => {
  res.json({ brief: DEMO_INDIA_EV_BRIEF });
});

// Live SQLite briefs
app.get('/api/briefs', (_req, res) => {
  const briefs = listLiveBriefs();
  res.json({ briefs });
});

app.get('/api/briefs/:id', (req, res) => {
  const id = req.params.id;
  if (id === DEMO_BRIEF_ID) {
    return res.json({ brief: DEMO_INDIA_EV_BRIEF });
  }
  const brief = getBriefById(id);
  if (!brief) {
    return res.status(404).json({ error: 'Brief not found' });
  }
  return res.json({ brief });
});

app.delete('/api/briefs/:id', (req, res) => {
  const id = req.params.id;
  if (id === DEMO_BRIEF_ID) {
    return res.status(400).json({ error: 'Built-in demonstration fixture cannot be deleted.' });
  }
  const deleted = deleteBriefById(id);
  if (!deleted) {
    return res.status(404).json({ error: 'Brief not found' });
  }
  return res.json({ deleted: true });
});

// Export One-Page PDF
app.get('/api/briefs/:id/export/pdf', async (req, res) => {
  try {
    const id = req.params.id;
    const brief = id === DEMO_BRIEF_ID ? DEMO_INDIA_EV_BRIEF : getBriefById(id);
    if (!brief) {
      return res.status(404).json({ error: 'Brief not found' });
    }
    const settings = getSettings();
    const pdfBuffer = await generateOnePageBriefPdf(
      brief,
      settings.exportIncludeLimitations
    );
    const safeSlug = brief.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="verifica-${safeSlug || 'brief'}.pdf"`
    );
    return res.send(pdfBuffer);
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'PDF export failed',
    });
  }
});

// Export Markdown
app.get('/api/briefs/:id/export/markdown', (req, res) => {
  const id = req.params.id;
  const brief = id === DEMO_BRIEF_ID ? DEMO_INDIA_EV_BRIEF : getBriefById(id);
  if (!brief) {
    return res.status(404).json({ error: 'Brief not found' });
  }
  const md = formatBriefAsMarkdown(brief);
  const safeSlug = brief.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="verifica-${safeSlug || 'brief'}.md"`
  );
  return res.send(md);
});

// SSE Research Pipeline Endpoint
app.post('/api/research/stream', async (req, res) => {
  const validation = validateResearchInput(req.body);
  if (!validation.ok) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: validation.message,
        retryable: false,
      },
    });
  }

  if (activeResearchLock) {
    return res.status(409).json({
      error: {
        code: 'PIPELINE_ERROR',
        message: 'A research run is already in progress. Please wait for it to finish.',
        retryable: true,
      },
    });
  }

  activeResearchLock = true;
  const abortController = new AbortController();

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort(new Error('SSE client disconnected'));
    }
  });

  const sendEvent = (event: ResearchSSEEvent) => {
    if (!res.writableEnded && !abortController.signal.aborted) {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }
  };

  try {
    const settings = getSettings();
    const requestedMode = validation.data.researchMode || 'auto';
    const progressCb = (
      stages: Parameters<Parameters<typeof runLiveResearchPipeline>[1]['onProgress']>[0],
      elapsedSeconds: number,
      sourcesCount: number
    ) => {
      sendEvent({
        type: 'stage',
        stages,
        elapsedSeconds,
        sourcesCount,
      });
    };

    let result: Awaited<ReturnType<typeof runLiveResearchPipeline>>;

    if (requestedMode === 'local_kb') {
      result = await runLocalKbResearchPipeline(validation.data, settings, {
        signal: abortController.signal,
        onProgress: progressCb,
      });
    } else if (requestedMode === 'live_gemini') {
      result = await runLiveResearchPipeline(
        validation.data,
        {
          signal: abortController.signal,
          onProgress: progressCb,
        },
        { settings }
      );
    } else if (!hasConfiguredGeminiKey()) {
      result = await runLocalKbResearchPipeline(
        validation.data,
        settings,
        {
          signal: abortController.signal,
          onProgress: progressCb,
        },
        {
          fallbackNotice:
            'GEMINI_API_KEY is not configured; executed offline using the Local PDF Knowledge Base (₹0).',
        }
      );
    } else {
      result = await runLiveResearchPipeline(
        validation.data,
        {
          signal: abortController.signal,
          onProgress: progressCb,
        },
        { settings }
      );
      if (
        !abortController.signal.aborted &&
        result.error &&
        (result.error.code === 'RATE_LIMITED' ||
          result.error.code === 'NETWORK_ERROR' ||
          result.error.code === 'MISSING_API_KEY')
      ) {
        result = await runLocalKbResearchPipeline(
          validation.data,
          settings,
          {
            signal: abortController.signal,
            onProgress: progressCb,
          },
          {
            fallbackNotice: `Live Gemini retrieval unavailable (${result.error.code}); fell back to Local PDF Knowledge Base.`,
          }
        );
      }
    }

    if (abortController.signal.aborted) {
      return;
    }

    if (result.brief) {
      saveBrief(result.brief);
      addNotification({
        title: 'Research brief generated',
        message: `"${result.brief.title}" completed with ${result.brief.metrics.claimsVerified}/${result.brief.metrics.claimsAnalysed} claims verified.`,
        type:
          result.brief.completionStatus === 'completed' ? 'success' : 'warning',
        briefId: result.brief.id,
      });
      sendEvent({
        type: 'complete',
        brief: result.brief,
        stages: result.stages,
        elapsedSeconds: result.elapsedSeconds,
      });
    } else if (result.error) {
      addNotification({
        title: 'Research run interrupted',
        message: result.error.message,
        type: 'error',
      });
      sendEvent({
        type: 'error',
        error: result.error,
        stages: result.stages,
        elapsedSeconds: result.elapsedSeconds,
      });
    }
  } catch (err) {
    if (!abortController.signal.aborted) {
      sendEvent({
        type: 'error',
        error: {
          code: 'PIPELINE_ERROR',
          message: err instanceof Error ? err.message : 'Unexpected server error',
          retryable: true,
        },
        stages: [],
        elapsedSeconds: 0,
      });
    }
  } finally {
    activeResearchLock = false;
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// Evaluations API
app.get('/api/evaluations/latest', (_req, res) => {
  const latest = getLatestEvaluationRun();
  const history = listEvaluationRuns();
  res.json({ latest, history });
});

app.post('/api/evaluations/run', async (req, res) => {
  const parsed = EvaluationRunRequestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid evaluation mode.',
    });
  }
  const mode = parsed.data.mode;
  try {
    const summary =
      mode === 'live_gemini'
        ? await runLiveSubsetEvaluationSuite(6)
        : runOfflineEvaluationSuite();

    saveEvaluationRun(summary);
    addNotification({
      title:
        mode === 'live_gemini'
          ? 'Live Gemini evaluation completed'
          : 'Offline evaluation suite completed',
      message: `${summary.passedCases}/${summary.totalCases} test cases passed.`,
      type: summary.passedCases === summary.totalCases ? 'success' : 'warning',
    });
    return res.json({ summary });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to execute evaluation suite.',
    });
  }
});

// Settings & Notifications
app.get('/api/settings', (_req, res) => {
  res.json({ settings: getSettings() });
});

app.put('/api/settings', (req, res) => {
  const parsed = AppSettingsPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid settings payload.',
    });
  }
  const settings = updateSettings(parsed.data);
  return res.json({ settings });
});

app.get('/api/notifications', (_req, res) => {
  res.json({ notifications: listNotifications() });
});

app.post('/api/notifications/read-all', (_req, res) => {
  markAllNotificationsRead();
  res.json({ ok: true });
});

// Local PDF Knowledge Base & Evidence Retrieval API (₹0, offline)
app.get('/api/kb/documents', (_req, res) => {
  const documents = knowledgeBase.listDocuments();
  res.json({
    documents,
    stats: {
      fts5Enabled: knowledgeBase.isFts5Enabled(),
      totalDocuments: documents.length,
      totalPages: documents.reduce((sum, d) => sum + d.pageCount, 0),
      usablePages: documents.reduce((sum, d) => sum + d.usablePages, 0),
      emptyPages: documents.reduce((sum, d) => sum + d.emptyPages, 0),
      totalChunks: documents.reduce((sum, d) => sum + d.chunkCount, 0),
    },
  });
});

app.post('/api/kb/reindex', async (req, res) => {
  const parsed = KbReindexRequestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid reindex request.',
    });
  }

  try {
    const summary = await knowledgeBase.ingestDirectory(undefined, {
      force: Boolean(parsed.data.force),
      pruneMissing: true,
    });
    knowledgeBase.writeSanitizedManifest();
    addNotification({
      title: 'Local Knowledge Base synced',
      message: `${summary.totalDocuments} PDF(s) indexed (${summary.totalChunks} evidence chunks).`,
      type: summary.failed > 0 ? 'warning' : 'success',
    });
    return res.json({ summary });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Knowledge base indexing failed.',
    });
  }
});

app.get('/api/kb/search', (req, res) => {
  const parsed = KbSearchQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid search parameters.',
    });
  }

  const response = evidenceRetriever.retrieve({
    query: parsed.data.q,
    topK: parsed.data.topK,
    publisher: parsed.data.publisher,
    year: parsed.data.year,
    publicationYear: parsed.data.publicationYear,
    editionYear: parsed.data.editionYear,
    reportingPeriodYear: parsed.data.reportingPeriodYear,
    geography: parsed.data.geography,
    numericOnly: parsed.data.numericOnly,
    docId: parsed.data.docId,
  });
  return res.json(response);
});

app.get('/api/kb/documents/:docId/passages', (req, res) => {
  const docId = req.params.docId;
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(docId)) {
    return res.status(400).json({ error: 'Invalid document identifier.' });
  }
  const doc = knowledgeBase.getDocumentById(docId);
  if (!doc) {
    return res.status(404).json({ error: 'Document not found.' });
  }
  const pages = knowledgeBase.listPages(docId);
  const chunks = knowledgeBase.listChunks(docId, 200);
  return res.json({ document: doc, pages, chunks });
});

app.get('/api/kb/documents/:docId/pdf', (req, res) => {
  const resolved = knowledgeBase.resolveSafePdfPath(req.params.docId);
  if (!resolved.ok) {
    return res.status(resolved.status).json({ error: resolved.error });
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${resolved.filename.replace(/"/g, '')}"`
  );
  return res.sendFile(resolved.filePath);
});

async function startServer() {
  try {
    await knowledgeBase.ingestDirectory();
  } catch (err) {
    console.warn('Initial KB sync warning:', err instanceof Error ? err.message : err);
  }

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Verifica server listening on http://${HOST}:${PORT}`);
  });
}

startServer();
