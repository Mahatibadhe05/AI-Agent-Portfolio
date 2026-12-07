import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  ChatMessage,
  Conversation,
  EvaluationCategory,
  EvaluationStatus,
  EvaluationTestCase,
  FeedbackRating,
  FeedbackRecord,
  KnowledgeDocument,
  NavPage,
} from './types';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import {
  computeEvaluationSummary,
  createConversationTitle,
  generateId,
  validateDocumentFile,
} from './utils/formatters';
import {
  ApiRequestError,
  BackendNotConfiguredError,
  isBackendConfigured,
} from './services/apiClient';
import {
  chatService,
  conversationService,
  documentService,
  evaluationService,
  feedbackService,
} from './services/queryaApi';
import { AppLayout } from './layouts/AppLayout';
import { ConfirmationModal } from './components/ConfirmationModal';
import { ToastContainer } from './components/ToastContainer';
import { ChatPage } from './pages/ChatPage';
import { KnowledgeBasePage } from './pages/KnowledgeBasePage';
import { EvaluationsPage } from './pages/EvaluationsPage';
import { ConversationsPage } from './pages/ConversationsPage';
import { FeedbackPage } from './pages/FeedbackPage';
import { AboutProjectPage } from './pages/AboutProjectPage';

export default function App() {
  const { theme, setTheme } = useTheme();
  const { toasts, showToast, dismissToast } = useToast();

  const [activePage, setActivePage] = useState<NavPage>('chat');

  // Real session state — starts cleanly empty (zero fabricated data)
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [testCases, setTestCases] = useState<EvaluationTestCase[]>([]);
  const [feedbackRecords, setFeedbackRecords] = useState<FeedbackRecord[]>([]);

  // Chat composer state
  const [composerValue, setComposerValue] = useState('');
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  // Evaluation runner state
  const [isRunningEval, setIsRunningEval] = useState(false);
  const [evalRunError, setEvalRunError] = useState<string | null>(null);

  // Shared conversation delete modal state
  const [deletingConversation, setDeletingConversation] =
    useState<Conversation | null>(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  const evaluationSummary = useMemo(
    () => computeEvaluationSummary(testCases),
    [testCases]
  );

  // Hydrate persisted backend state on mount when VITE_API_BASE_URL is configured
  useEffect(() => {
    if (!isBackendConfigured()) return;
    let cancelled = false;

    void Promise.allSettled([
      documentService.listDocuments(),
      conversationService.listConversations(),
      evaluationService.listTestCases(),
      feedbackService.listFeedback(),
    ]).then(([docsRes, convsRes, evalsRes, fbRes]) => {
      if (cancelled) return;
      if (docsRes.status === 'fulfilled') setDocuments(docsRes.value);
      if (convsRes.status === 'fulfilled') setConversations(convsRes.value);
      if (evalsRes.status === 'fulfilled') setTestCases(evalsRes.value);
      if (fbRes.status === 'fulfilled') setFeedbackRecords(fbRes.value);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleNewChat = useCallback(() => {
    setActiveConversationId(null);
    setActivePage('chat');
    setComposerError(null);
  }, []);

  const handleSelectConversation = useCallback((conversationId: string) => {
    setActiveConversationId(conversationId);
    setActivePage('chat');
  }, []);

  const handleRenameConversation = useCallback(
    async (conversationId: string, newTitle: string) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? { ...c, title: newTitle, updatedAt: new Date().toISOString() }
            : c
        )
      );
      if (isBackendConfigured()) {
        try {
          await conversationService.renameConversation(conversationId, newTitle);
        } catch {
          // Local title remains updated even if conversation was not yet persisted
        }
      }
      showToast('Conversation renamed', { type: 'success' });
    },
    [showToast]
  );

  const handleConfirmDeleteConversation = useCallback(async () => {
    if (!deletingConversation) return;
    const idToRemove = deletingConversation.id;
    setConversations((prev) => prev.filter((c) => c.id !== idToRemove));
    if (activeConversationId === idToRemove) {
      setActiveConversationId(null);
    }
    setDeletingConversation(null);
    if (isBackendConfigured()) {
      try {
        await conversationService.deleteConversation(idToRemove);
      } catch {
        // Ignore if not persisted yet
      }
    }
    showToast('Conversation deleted', { type: 'info' });
  }, [deletingConversation, activeConversationId, showToast]);

  const executeQuestion = useCallback(
    async (
      conversationId: string,
      questionText: string,
      assistantMsgId: string,
      docIds: string[]
    ) => {
      setIsSending(true);
      try {
        const res = await chatService.sendQuestion({
          conversationId,
          question: questionText,
          documentIds: docIds,
        });

        setConversations((prev) =>
          prev.map((conv) => {
            if (conv.id !== conversationId) return conv;
            return {
              ...conv,
              updatedAt: new Date().toISOString(),
              messages: conv.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: res.answer,
                      status: res.status,
                      citations: res.citations,
                      errorDetail: undefined,
                    }
                  : m
              ),
            };
          })
        );
      } catch (err) {
        const isNotConfigured = err instanceof BackendNotConfiguredError;
        let errorTitle = 'Unable to reach Querya backend';
        let errorCode: 'BACKEND_NOT_CONNECTED' | 'NETWORK_ERROR' | 'SERVER_ERROR' =
          'NETWORK_ERROR';

        if (isNotConfigured) {
          errorTitle = 'RAG backend not connected';
          errorCode = 'BACKEND_NOT_CONNECTED';
        } else if (err instanceof ApiRequestError) {
          errorCode = 'SERVER_ERROR';
          const lowerMsg = err.message.toLowerCase();
          if (err.status === 429) {
            errorTitle = 'Gemini API rate limit or quota reached';
          } else if (err.status === 502 || err.status === 503) {
            if (lowerMsg.includes('model')) {
              errorTitle = 'Configured AI model unavailable';
            } else if (lowerMsg.includes('auth') || lowerMsg.includes('api key')) {
              errorTitle = 'AI authentication error';
            } else {
              errorTitle = 'AI service temporarily unavailable';
            }
          } else if (err.status === 504) {
            errorTitle = 'AI request timed out';
          } else {
            errorTitle = `Backend request error (HTTP ${err.status})`;
          }
        }

        const errorDetail = {
          title: errorTitle,
          message: isNotConfigured
            ? 'Querya cannot generate a grounded answer yet because the RAG & Gemini backend service is not connected. No answer or citations were fabricated.'
            : err instanceof Error
              ? err.message
              : 'An unexpected network error occurred while requesting an answer.',
          code: errorCode,
          endpoint: 'POST /api/chat',
        };

        setConversations((prev) =>
          prev.map((conv) => {
            if (conv.id !== conversationId) return conv;
            return {
              ...conv,
              updatedAt: new Date().toISOString(),
              messages: conv.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      status: 'error',
                      content: '',
                      errorDetail,
                    }
                  : m
              ),
            };
          })
        );
      } finally {
        setIsSending(false);
      }
    },
    []
  );

  const handleSendMessage = useCallback(
    (docIds: string[]) => {
      const trimmed = composerValue.trim();
      if (!trimmed) {
        setComposerError('Please enter a campus question before sending.');
        return;
      }

      setComposerError(null);
      const now = new Date().toISOString();
      const attachedNames = documents
        .filter((d) => docIds.includes(d.id))
        .map((d) => d.name);

      const userMsg: ChatMessage = {
        id: generateId('msg_u'),
        role: 'user',
        content: trimmed,
        timestamp: now,
        status: 'complete',
        attachedDocumentNames: attachedNames.length > 0 ? attachedNames : undefined,
      };

      const assistantMsgId = generateId('msg_a');
      const loadingAssistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        timestamp: now,
        status: 'loading',
      };

      let targetConvId = activeConversationId;

      if (!targetConvId) {
        targetConvId = generateId('conv');
        const newConv: Conversation = {
          id: targetConvId,
          title: createConversationTitle(trimmed),
          createdAt: now,
          updatedAt: now,
          messages: [userMsg, loadingAssistantMsg],
        };
        setConversations((prev) => [newConv, ...prev]);
        setActiveConversationId(targetConvId);
      } else {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId
              ? {
                  ...c,
                  updatedAt: now,
                  messages: [...c.messages, userMsg, loadingAssistantMsg],
                }
              : c
          )
        );
      }

      setComposerValue('');
      void executeQuestion(targetConvId, trimmed, assistantMsgId, docIds);
    },
    [composerValue, activeConversationId, documents, executeQuestion]
  );

  const handleRetryOrRegenerate = useCallback(
    (conversationId: string, assistantMessageId: string) => {
      const conv = conversations.find((c) => c.id === conversationId);
      if (!conv) return;
      const msgIndex = conv.messages.findIndex((m) => m.id === assistantMessageId);
      if (msgIndex <= 0) return;

      // Find preceding user question
      let userPrompt = '';
      for (let i = msgIndex - 1; i >= 0; i -= 1) {
        if (conv.messages[i].role === 'user') {
          userPrompt = conv.messages[i].content;
          break;
        }
      }
      if (!userPrompt) return;

      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === assistantMessageId
                    ? { ...m, status: 'loading', errorDetail: undefined }
                    : m
                ),
              }
            : c
        )
      );

      void executeQuestion(conversationId, userPrompt, assistantMessageId, selectedDocIds);
    },
    [conversations, executeQuestion, selectedDocIds]
  );

  const handleRateMessage = useCallback(
    (
      conversationId: string,
      messageId: string,
      rating: FeedbackRating,
      comment: string
    ) => {
      const conv = conversations.find((c) => c.id === conversationId);
      if (!conv) return;
      const idx = conv.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;
      const assistantMsg = conv.messages[idx];
      let question = conv.title;
      for (let i = idx - 1; i >= 0; i -= 1) {
        if (conv.messages[i].role === 'user') {
          question = conv.messages[i].content;
          break;
        }
      }

      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === messageId ? { ...m, feedback: { rating, comment } } : m
                ),
              }
            : c
        )
      );

      const newRecord: FeedbackRecord = {
        id: generateId('fb'),
        conversationId,
        messageId,
        question,
        answer: assistantMsg.content,
        rating,
        comment,
        createdAt: new Date().toISOString(),
      };

      setFeedbackRecords((prev) => {
        const filtered = prev.filter((r) => r.messageId !== messageId);
        return [newRecord, ...filtered];
      });

      // Fire-and-forget sync to backend when configured
      void feedbackService
        .submitFeedback({
          conversationId,
          messageId,
          question,
          answer: assistantMsg.content,
          rating,
          comment,
        })
        .catch(() => {
          // Local feedback capture still persists in session
        });

      showToast('Feedback saved', {
        description: 'Recorded in the Feedback dashboard.',
        type: 'success',
      });
    },
    [conversations, showToast]
  );

  // Knowledge Base handlers
  const handleAddDocuments = useCallback(
    (files: File[]) => {
      files.forEach((file) => {
        const check = validateDocumentFile(file);
        if (!check.valid) return;

        const docId = generateId('doc');
        const newDoc: KnowledgeDocument = {
          id: docId,
          name: file.name,
          fileType: check.fileType,
          sizeBytes: file.size,
          uploadedAt: new Date().toISOString(),
          status: 'selected',
          uploadProgress: 0,
          statusMessage:
            'Selected locally. Click Upload once the RAG backend is connected to parse and index.',
          fileRef: file,
        };

        setDocuments((prev) => [newDoc, ...prev]);

        // Read plain-text preview locally without transmitting anywhere
        if (check.fileType === 'TXT') {
          const reader = new FileReader();
          reader.onload = () => {
            const text = typeof reader.result === 'string' ? reader.result.slice(0, 6000) : '';
            setDocuments((prev) =>
              prev.map((d) => (d.id === docId ? { ...d, localPreviewText: text } : d))
            );
          };
          reader.readAsText(file);
        }
      });

      showToast(`${files.length} ${files.length === 1 ? 'file' : 'files'} selected locally`, {
        description: 'Not indexed yet — awaiting backend upload.',
        type: 'info',
      });
    },
    [showToast]
  );

  const handleUploadDocument = useCallback(
    async (doc: KnowledgeDocument) => {
      if (!doc.fileRef) return;

      setDocuments((prev) =>
        prev.map((d) =>
          d.id === doc.id
            ? {
                ...d,
                status: 'uploading',
                uploadProgress: 35,
                statusMessage: 'Contacting document ingestion endpoint...',
              }
            : d
        )
      );

      try {
        const indexed = await documentService.uploadDocument(doc.fileRef);
        setDocuments((prev) =>
          prev.map((d) =>
            d.id === doc.id
              ? {
                  ...d,
                  ...indexed,
                  uploadProgress: 100,
                }
              : d
          )
        );
        showToast('Document uploaded', {
          description: `${doc.name} confirmed by backend.`,
          type: 'success',
        });
      } catch (err) {
        const isNotConfigured = err instanceof BackendNotConfiguredError;
        const msg = isNotConfigured
          ? 'Backend ingestion API (POST /api/documents/upload) is not connected. File was not transmitted or indexed.'
          : err instanceof Error
            ? err.message
            : 'Upload failed.';

        setDocuments((prev) =>
          prev.map((d) =>
            d.id === doc.id
              ? {
                  ...d,
                  status: 'failed',
                  uploadProgress: 0,
                  statusMessage: msg,
                }
              : d
          )
        );
        showToast('Upload requires backend', {
          description: 'Configure VITE_API_BASE_URL to index documents.',
          type: 'warning',
        });
      }
    },
    [showToast]
  );

  const handleDeleteDocument = useCallback(
    async (docId: string) => {
      if (isBackendConfigured()) {
        try {
          await documentService.deleteDocument(docId);
        } catch (err) {
          if (!(err instanceof BackendNotConfiguredError)) {
            showToast('Failed to delete document from backend', {
              description: err instanceof Error ? err.message : undefined,
              type: 'warning',
            });
          }
        }
      }
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      setSelectedDocIds((prev) => prev.filter((id) => id !== docId));
      showToast('Document removed', { type: 'info' });
    },
    [showToast]
  );

  const handleToggleDocumentSelection = useCallback((docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  }, []);

  // Evaluation handlers
  const handleAddTestCase = useCallback(
    async (input: {
      question: string;
      category: EvaluationCategory;
      expectedAnswer: string;
      expectedSources: string[];
    }) => {
      if (isBackendConfigured()) {
        try {
          const created = await evaluationService.createTestCase(input);
          setTestCases((prev) => [created, ...prev]);
          showToast('Test case added', {
            description: 'Saved to backend evaluation suite (Not Run).',
            type: 'success',
          });
          return;
        } catch (err) {
          showToast('Saved locally only', {
            description: err instanceof Error ? err.message : 'Backend unavailable',
            type: 'warning',
          });
        }
      }

      setTestCases((prev) => {
        const nextNum = prev.length + 1;
        const testCode = `TC-${String(nextNum).padStart(3, '0')}`;
        const newCase: EvaluationTestCase = {
          id: generateId('tc'),
          testCode,
          question: input.question,
          category: input.category,
          expectedAnswer: input.expectedAnswer,
          actualAnswer: null,
          expectedSources: input.expectedSources,
          actualSources: [],
          status: 'pending',
          executionState: 'not_run',
          failureReason: null,
          reviewerNotes: null,
          createdAt: new Date().toISOString(),
          evaluatedAt: null,
        };
        return [newCase, ...prev];
      });
      showToast('Test case added', {
        description: 'Status set to Not Run until evaluated by the backend engine.',
        type: 'success',
      });
    },
    [showToast]
  );

  const handleDeleteTestCase = useCallback(
    async (id: string) => {
      if (isBackendConfigured()) {
        try {
          await evaluationService.deleteTestCase(id);
        } catch {
          // Proceed with local removal if not persisted
        }
      }
      setTestCases((prev) => prev.filter((tc) => tc.id !== id));
      showToast('Test case deleted', { type: 'info' });
    },
    [showToast]
  );

  const handleReviewTestCase = useCallback(
    async (
      id: string,
      patch: {
        status?: EvaluationStatus;
        reviewerNotes?: string | null;
        failureReason?: string | null;
      }
    ) => {
      if (isBackendConfigured()) {
        try {
          const updated = await evaluationService.reviewTestCase(id, patch);
          setTestCases((prev) => prev.map((tc) => (tc.id === id ? updated : tc)));
          showToast('Reviewer judgment saved', { type: 'success' });
          return;
        } catch (err) {
          showToast('Failed to save review to backend', {
            description: err instanceof Error ? err.message : undefined,
            type: 'warning',
          });
        }
      }
      setTestCases((prev) =>
        prev.map((tc) =>
          tc.id === id
            ? {
                ...tc,
                status: patch.status ?? tc.status,
                reviewerNotes:
                  patch.reviewerNotes !== undefined
                    ? patch.reviewerNotes
                    : tc.reviewerNotes,
                manualOverride: patch.status !== undefined ? true : tc.manualOverride,
              }
            : tc
        )
      );
      showToast('Reviewer judgment updated locally', { type: 'info' });
    },
    [showToast]
  );

  const handleRunEvaluation = useCallback(async () => {
    if (testCases.length === 0) {
      setEvalRunError(
        'Add at least one evaluation test case before running an evaluation suite.'
      );
      return;
    }

    setIsRunningEval(true);
    setEvalRunError(null);
    try {
      const results = await evaluationService.runEvaluation(
        testCases.map((t) => t.id)
      );
      setTestCases(results);
      showToast('Evaluation run complete', { type: 'success' });
    } catch (err) {
      const isNotConfigured = err instanceof BackendNotConfiguredError;
      setEvalRunError(
        isNotConfigured
          ? 'The automated RAG evaluation engine is not connected in this frontend phase. No pass/fail statuses or accuracy percentages were invented.'
          : err instanceof Error
            ? err.message
            : 'Unable to run evaluation suite.'
      );
    } finally {
      setIsRunningEval(false);
    }
  }, [testCases, showToast]);

  return (
    <>
      <AppLayout
        activePage={activePage}
        onNavigate={setActivePage}
        onNewChat={handleNewChat}
        theme={theme}
        onThemeChange={setTheme}
        documents={documents}
        evaluationSummary={evaluationSummary}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={handleSelectConversation}
        onRenameConversation={handleRenameConversation}
        onRequestDeleteConversation={setDeletingConversation}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={activePage}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="h-full min-h-0 w-full"
          >
            {activePage === 'chat' && (
              <ChatPage
                activeConversation={activeConversation}
                documents={documents}
                composerValue={composerValue}
                onComposerChange={setComposerValue}
                selectedDocIds={selectedDocIds}
                onToggleDocument={handleToggleDocumentSelection}
                isSending={isSending}
                composerError={composerError}
                onClearComposerError={() => setComposerError(null)}
                onSendMessage={handleSendMessage}
                onRetryMessage={handleRetryOrRegenerate}
                onRegenerateMessage={handleRetryOrRegenerate}
                onRateMessage={handleRateMessage}
                onNewChat={handleNewChat}
                onManageDocuments={() => setActivePage('knowledge-base')}
              />
            )}

            {activePage === 'knowledge-base' && (
              <KnowledgeBasePage
                documents={documents}
                onAddDocuments={handleAddDocuments}
                onUploadDocument={handleUploadDocument}
                onDeleteDocument={handleDeleteDocument}
              />
            )}

            {activePage === 'evaluations' && (
              <EvaluationsPage
                testCases={testCases}
                summary={evaluationSummary}
                isRunning={isRunningEval}
                runError={evalRunError}
                onClearRunError={() => setEvalRunError(null)}
                onAddTestCase={handleAddTestCase}
                onDeleteTestCase={handleDeleteTestCase}
                onReviewTestCase={handleReviewTestCase}
                onRunEvaluation={handleRunEvaluation}
              />
            )}

            {activePage === 'conversations' && (
              <ConversationsPage
                conversations={conversations}
                onContinueConversation={handleSelectConversation}
                onRenameConversation={handleRenameConversation}
                onRequestDeleteConversation={setDeletingConversation}
                onNewChat={handleNewChat}
              />
            )}

            {activePage === 'feedback' && (
              <FeedbackPage
                feedbackRecords={feedbackRecords}
                onGoToChat={() => setActivePage('chat')}
              />
            )}

            {activePage === 'about' && <AboutProjectPage />}
          </motion.div>
        </AnimatePresence>
      </AppLayout>

      <ConfirmationModal
        open={deletingConversation !== null}
        title="Delete conversation?"
        description={
          deletingConversation
            ? `Permanently delete "${deletingConversation.title}" from your session history?`
            : ''
        }
        confirmLabel="Delete Conversation"
        onConfirm={handleConfirmDeleteConversation}
        onCancel={() => setDeletingConversation(null)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
