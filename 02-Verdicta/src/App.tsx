import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Menu,
  RotateCcw,
  X,
} from 'lucide-react';
import { BrandLogo } from './components/BrandLogo';
import { Sidebar } from './components/Sidebar';
import { ToastContainer, ToastMessage } from './components/Toast';
import { AIAnalysisScreen } from './components/screens/AIAnalysisScreen';
import { ApprovalQueueScreen } from './components/screens/ApprovalQueueScreen';
import { DashboardScreen } from './components/screens/DashboardScreen';
import { EvaluationScreen } from './components/screens/EvaluationScreen';
import { ImportReviewsScreen } from './components/screens/ImportReviewsScreen';
import { ResponseStudioScreen } from './components/screens/ResponseStudioScreen';
import { ThemesScreen } from './components/screens/ThemesScreen';
import { createInitialDemoReviews } from './data/demoReviews';
import {
  AIAnalysisSummary,
  BatchCompletionSummary,
  BatchSummaryRecord,
  PageId,
  ResponseTone,
  ReviewItem,
} from './types/review';
import {
  applyLocalRuleFallback,
  BatchProgressUpdate,
  buildLocalFallbackAnalysisSummary,
  reconcileBatchCompletionBanner,
  resolveDatasetScope,
  runBatchReviewAnalysis,
  synthesizeDatasetSummary,
} from './utils/aiPipeline';
import { computeAnalysisCoverage, deriveVenuesFromReviews } from './utils/analytics';

const STORAGE_KEY = 'verdicta_reviews_v1';
const ANALYSIS_STORAGE_KEY = 'verdicta_analysis_v1';
const BANNER_STORAGE_KEY = 'verdicta_batch_banner_v1';

function loadInitialReviews(): { reviews: ReviewItem[]; error: string | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return {
          reviews: (parsed as ReviewItem[]).map((r) => ({
            ...r,
            aiStatus: r.aiStatus ?? 'local_rules',
          })),
          error: null,
        };
      }
    }
  } catch (err) {
    return {
      reviews: createInitialDemoReviews(),
      error: `Unable to read saved reviews from browser storage (${
        err instanceof Error ? err.message : 'storage error'
      }). Loaded demonstration dataset.`,
    };
  }
  return { reviews: createInitialDemoReviews(), error: null };
}

function loadInitialAnalysis(): AIAnalysisSummary | null {
  try {
    const raw = localStorage.getItem(ANALYSIS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AIAnalysisSummary;
      if (parsed && typeof parsed.executiveSummary === 'string') {
        return parsed;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function loadInitialBanner(): BatchCompletionSummary | null {
  try {
    const raw = localStorage.getItem(BANNER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BatchCompletionSummary;
      if (parsed && typeof parsed.message === 'string') {
        return parsed;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export default function App() {
  const initialData = useMemo(() => loadInitialReviews(), []);
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [reviews, setReviews] = useState<ReviewItem[]>(initialData.reviews);
  const [persistedAnalysis, setPersistedAnalysis] = useState<AIAnalysisSummary | null>(
    loadInitialAnalysis
  );
  const [batchRecords, setBatchRecords] = useState<BatchSummaryRecord[]>(
    () => persistedAnalysis?.batchSummaries ?? []
  );
  const [batchBanner, setBatchBanner] = useState<BatchCompletionSummary | null>(
    loadInitialBanner
  );
  const [storageError, setStorageError] = useState<string | null>(initialData.error);

  const [selectedVenueId, setSelectedVenueId] = useState<string>('all');
  const [studioReviewId, setStudioReviewId] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Batch AI pipeline state
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<BatchProgressUpdate | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const reviewsRef = useRef<ReviewItem[]>(reviews);
  reviewsRef.current = reviews;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(reviews));
      setStorageError((prev) => (prev?.includes('reviews') ? null : prev));
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Browser storage quota exceeded while saving reviews.';
      setStorageError(
        `Failed to persist reviews in localStorage: ${msg}. Export approved responses or reduce dataset size.`
      );
    }
  }, [reviews]);

  useEffect(() => {
    try {
      if (persistedAnalysis) {
        localStorage.setItem(ANALYSIS_STORAGE_KEY, JSON.stringify(persistedAnalysis));
      } else {
        localStorage.removeItem(ANALYSIS_STORAGE_KEY);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Storage quota exceeded while saving summary.';
      setStorageError(`Failed to persist AI analysis summary in localStorage: ${msg}`);
    }
  }, [persistedAnalysis]);

  const effectiveBanner = useMemo(
    () => reconcileBatchCompletionBanner(batchBanner, reviews, batchRecords, persistedAnalysis),
    [batchBanner, reviews, batchRecords, persistedAnalysis]
  );

  useEffect(() => {
    if (!batchBanner || !effectiveBanner) return;
    const isStale =
      batchBanner.outcome !== effectiveBanner.outcome ||
      batchBanner.message !== effectiveBanner.message ||
      batchBanner.succeededReviews !== effectiveBanner.succeededReviews ||
      batchBanner.localRulesReviews !== effectiveBanner.localRulesReviews ||
      batchBanner.totalProcessedReviews !== effectiveBanner.totalProcessedReviews ||
      batchBanner.failedReviews !== effectiveBanner.failedReviews ||
      batchBanner.pendingReviews !== effectiveBanner.pendingReviews ||
      batchBanner.failedBatches !== effectiveBanner.failedBatches ||
      batchBanner.historicalFailedBatches !== effectiveBanner.historicalFailedBatches ||
      batchBanner.historicalFailedReviews !== effectiveBanner.historicalFailedReviews ||
      batchBanner.synthesisFailed !== effectiveBanner.synthesisFailed;

    if (isStale) {
      setBatchBanner(effectiveBanner);
    }
  }, [batchBanner, effectiveBanner]);

  useEffect(() => {
    try {
      if (batchBanner) {
        localStorage.setItem(BANNER_STORAGE_KEY, JSON.stringify(batchBanner));
      } else {
        localStorage.removeItem(BANNER_STORAGE_KEY);
      }
    } catch {
      // Non-critical notification banner storage
    }
  }, [batchBanner]);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.aiConfigured === 'boolean') {
          setAiConfigured(data.aiConfigured);
        }
      })
      .catch(() => setAiConfigured(false));
  }, []);

  const notify = (type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const activeVenues = useMemo(() => deriveVenuesFromReviews(reviews), [reviews]);
  const hasDemoData = useMemo(() => reviews.some((r) => r.isDemoData), [reviews]);
  const hasImportedRealData = useMemo(() => reviews.some((r) => !r.isDemoData), [reviews]);

  const pendingCount = useMemo(
    () => reviews.filter((r) => r.approvalStatus === 'pending').length,
    [reviews]
  );

  const handleSaveDraftEdit = (id: string, newText: string) => {
    setReviews((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              editedResponse: newText,
              wasEditedBeforeApproval: true,
            }
          : r
      )
    );
    notify('info', 'Saved response draft edits.');
  };

  const handleApproveReview = (id: string, editedText?: string) => {
    const today = new Date().toISOString().slice(0, 10);
    setReviews((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              editedResponse: editedText ?? r.editedResponse,
              wasEditedBeforeApproval: Boolean(editedText) || r.wasEditedBeforeApproval,
              approvalStatus: 'approved',
              approvedAt: today,
              rejectionReason: undefined,
            }
          : r
      )
    );
    notify('success', 'Response approved by human reviewer.');
  };

  const handleRejectReview = (id: string, reason: string) => {
    setReviews((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              approvalStatus: 'rejected',
              rejectionReason: reason,
            }
          : r
      )
    );
    notify('info', 'Response marked as rejected and held from export.');
  };

  const handleSendForApproval = (id: string, responseText: string, tone: ResponseTone) => {
    setReviews((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              editedResponse: responseText,
              tone,
              wasEditedBeforeApproval: responseText !== r.aiResponse || r.wasEditedBeforeApproval,
              approvalStatus: 'pending',
              rejectionReason: undefined,
            }
          : r
      )
    );
    notify('success', 'Response sent to Human Approval Queue.');
    setActivePage('queue');
  };

  const handleApplyLiveReplyFromStudio = (id: string, responseText: string, tone: ResponseTone) => {
    setReviews((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              aiResponse: responseText,
              editedResponse: responseText,
              tone,
              aiStatus: 'live_ai',
              aiError: undefined,
              aiModel: 'gemini-4-hydrogen',
              aiProcessedAt: new Date().toISOString(),
            }
          : r
      )
    );
  };

  const handleRunLiveBatchPipeline = async (
    targetReviewsSnapshot: ReviewItem[],
    options: { forceReanalyze?: boolean; navigateOnFullSuccess?: boolean } = {}
  ) => {
    if (isBatchRunning) {
      notify('info', 'AI batch analysis is already running.');
      return;
    }

    if (!aiConfigured) {
      notify(
        'error',
        'Live Gemini API key is not configured on the server. Use the explicit Local Rule-Based option instead.'
      );
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsBatchRunning(true);

    const existingCompletedBatches = options.forceReanalyze
      ? []
      : batchRecords.filter((b) => b.status === 'completed' || b.status === 'partial');

    const { scopeLabel } = resolveDatasetScope(targetReviewsSnapshot);

    try {
      const result = await runBatchReviewAnalysis(targetReviewsSnapshot, {
        venueName: scopeLabel,
        forceReanalyze: options.forceReanalyze,
        includeDemoReviews: !targetReviewsSnapshot.some((r) => !r.isDemoData),
        signal: controller.signal,
        onProgress: (prog) => setBatchProgress(prog),
        onBatchComplete: (updatedReviews, _batchRecord, prog) => {
          setReviews(updatedReviews);
          setBatchProgress(prog);
        },
      });

      setReviews(result.reviews);

      const mergedBatches = options.forceReanalyze
        ? result.batchRecords
        : [...existingCompletedBatches, ...result.batchRecords].map((b, idx) => ({
            ...b,
            batchIndex: idx,
            batchNumber: idx + 1,
          }));
      setBatchRecords(mergedBatches);

      const totalCompletedBatches = mergedBatches.filter(
        (b) => b.status === 'completed' || b.status === 'partial'
      ).length;
      const failedBatchesCount = result.batchRecords.filter((b) => b.status === 'failed').length;

      const coverage = computeAnalysisCoverage(result.reviews, mergedBatches);
      let synthesisError: string | undefined;

      if (totalCompletedBatches > 0) {
        setBatchProgress({
          processedReviews: coverage.liveProcessedCount,
          totalTargetReviews: coverage.totalReviews,
          succeededReviews: coverage.liveProcessedCount,
          failedReviews: coverage.failedCount,
          completedBatches: totalCompletedBatches,
          failedBatches: failedBatchesCount,
          totalBatches: mergedBatches.length,
          currentBatchNumber: mergedBatches.length,
          requestsUsed: result.requestsUsed,
          statusText: 'Synthesising dataset summary with Gemini...',
        });

        const finalSummary = await synthesizeDatasetSummary(result.reviews, mergedBatches, {
          venueName: scopeLabel,
        });
        synthesisError = finalSummary.lastError;
        setPersistedAnalysis(finalSummary);
      } else {
        synthesisError = result.permanentError ?? result.batchRecords[0]?.error;
        setPersistedAnalysis((prev) =>
          prev
            ? {
                ...prev,
                coverage,
                batchSummaries: mergedBatches,
                synthesisStatus: 'failed',
                lastError: synthesisError,
              }
            : null
        );
      }

      const outcome: BatchCompletionSummary['outcome'] = result.cancelled
        ? 'cancelled'
        : coverage.failedCount > 0 || coverage.pendingCount > 0 || coverage.localRulesCount > 0
        ? coverage.liveProcessedCount > 0
          ? 'partial'
          : 'failed'
        : 'completed';

      const bannerMessage =
        outcome === 'completed'
          ? `Live Gemini AI analysis completed for all ${coverage.liveProcessedCount} of ${coverage.totalReviews} reviews.`
          : outcome === 'cancelled'
          ? `Analysis cancelled. Preserved ${coverage.liveProcessedCount} Live Gemini AI reviews; ${coverage.pendingCount} remain Pending AI.`
          : outcome === 'partial'
          ? `Partial Gemini AI completion: ${coverage.liveProcessedCount} of ${coverage.totalReviews} reviews succeeded, ${coverage.failedCount} failed${
              coverage.pendingCount > 0 ? `, ${coverage.pendingCount} pending` : ''
            }. Successful results are saved; only failed/pending reviews need retry.`
          : `Gemini AI analysis failed (${result.permanentError ?? result.batchRecords[0]?.error ?? 'API error'}).`;

      setBatchBanner({
        outcome,
        totalTargetReviews: coverage.totalReviews,
        succeededReviews: coverage.liveProcessedCount,
        localRulesReviews: coverage.localRulesCount,
        totalProcessedReviews: coverage.liveProcessedCount + coverage.localRulesCount,
        failedReviews: coverage.failedCount,
        pendingReviews: coverage.pendingCount,
        completedBatches: totalCompletedBatches,
        failedBatches: failedBatchesCount,
        historicalFailedReviews: coverage.failedCount,
        historicalFailedBatches: failedBatchesCount,
        synthesisFailed: Boolean(synthesisError),
        synthesisError,
        totalBatches: mergedBatches.length,
        requestsUsed: result.requestsUsed + (totalCompletedBatches > 0 ? 1 : 0),
        message: bannerMessage,
        timestamp: new Date().toISOString(),
      });

      if (result.permanentError) {
        notify('error', `Stopped Gemini analysis: ${result.permanentError}`);
      } else if (result.quotaBudgetReached) {
        notify('info', 'Paused at conservative per-run quota pacing limit. Remaining items stay Pending AI.');
      } else if (result.cancelled) {
        notify('info', bannerMessage);
      } else if (coverage.failedCount > 0) {
        notify('error', `${coverage.failedCount} review(s) failed; ${coverage.liveProcessedCount} saved.`);
      } else {
        notify('success', bannerMessage);
        if (options.navigateOnFullSuccess) {
          setActivePage('analysis');
        }
      }
    } finally {
      abortControllerRef.current = null;
      setIsBatchRunning(false);
      setBatchProgress(null);
    }
  };

  const handleResynthesizeSummary = async () => {
    if (isBatchRunning) return;
    if (!aiConfigured) {
      notify('error', 'Live Gemini API key is not configured on the server.');
      return;
    }

    const liveCount = reviews.filter((r) => r.aiStatus === 'live_ai').length;
    if (liveCount === 0) {
      notify('info', 'No Live Gemini AI reviews available to synthesise yet.');
      return;
    }

    const completedBatches = batchRecords.filter(
      (b) => b.status === 'completed' || b.status === 'partial'
    );
    const effectiveBatches: BatchSummaryRecord[] =
      completedBatches.length > 0
        ? completedBatches
        : [
            {
              batchIndex: 0,
              batchNumber: 1,
              reviewIds: reviews.filter((r) => r.aiStatus === 'live_ai').map((r) => r.id),
              succeededCount: liveCount,
              status: 'completed',
              executiveSummary: `Synthesising ${liveCount} Live Gemini AI analysed reviews.`,
              positiveHighlights: [],
              negativeHighlights: [],
              recommendations: [],
              attempts: 1,
            },
          ];

    const { scopeLabel } = resolveDatasetScope(reviews);
    setIsBatchRunning(true);
    setBatchProgress({
      processedReviews: liveCount,
      totalTargetReviews: reviews.length,
      succeededReviews: liveCount,
      failedReviews: reviews.filter((r) => r.aiStatus === 'failed_ai').length,
      completedBatches: effectiveBatches.length,
      failedBatches: batchRecords.filter((b) => b.status === 'failed').length,
      totalBatches: Math.max(batchRecords.length, effectiveBatches.length),
      currentBatchNumber: effectiveBatches.length,
      requestsUsed: 1,
      statusText: `Synthesising executive summary across ${scopeLabel} (1 API call)...`,
    });

    try {
      const summary = await synthesizeDatasetSummary(reviews, effectiveBatches, {
        venueName: scopeLabel,
      });
      setPersistedAnalysis(summary);
      setBatchBanner((prev) =>
        reconcileBatchCompletionBanner(prev, reviews, batchRecords, summary)
      );
      if (summary.lastError) {
        notify('error', `Summary synthesis error: ${summary.lastError}`);
      } else {
        notify('success', 'Refreshed executive summary from completed Live Gemini results.');
      }
    } finally {
      setIsBatchRunning(false);
      setBatchProgress(null);
    }
  };

  const handleCancelBatchAnalysis = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      notify('info', 'Cancelling after current operation — completed batches will be kept.');
    }
  };

  const handleImportReviews = (
    newItems: ReviewItem[],
    replaceDemoData = false,
    runLiveAiAfterImport = false
  ) => {
    const kept = replaceDemoData ? reviewsRef.current.filter((r) => !r.isDemoData) : reviewsRef.current;
    const combined = [...newItems, ...kept];
    setReviews(combined);
    if (replaceDemoData) {
      setSelectedVenueId('all');
      setBatchRecords([]);
      setPersistedAnalysis(null);
      setBatchBanner(null);
    }

    if (runLiveAiAfterImport) {
      void handleRunLiveBatchPipeline(combined, {
        forceReanalyze: false,
        navigateOnFullSuccess: true,
      });
    }
  };

  const handleApplyLocalFallback = (onlyUnprocessed = true) => {
    if (isBatchRunning) return;
    const targetIds = onlyUnprocessed
      ? new Set(
          reviews
            .filter((r) => r.aiStatus === 'failed_ai' || r.aiStatus === 'pending_ai')
            .map((r) => r.id)
        )
      : undefined;

    if (targetIds && targetIds.size === 0) {
      notify('info', 'No pending or failed reviews require local fallback.');
      return;
    }

    const updated = applyLocalRuleFallback(reviews, targetIds);
    const fallbackSummary = buildLocalFallbackAnalysisSummary(
      updated,
      persistedAnalysis,
      batchRecords,
      effectiveBanner
    );
    setReviews(updated);
    setPersistedAnalysis(fallbackSummary);
    setBatchBanner((prev) =>
      reconcileBatchCompletionBanner(prev, updated, batchRecords, fallbackSummary)
    );
    notify(
      'info',
      `Applied explicit Local Rule-Based fallback to ${
        targetIds ? targetIds.size : updated.length
      } review(s).`
    );
  };

  const handleOpenInStudio = (id: string) => {
    setStudioReviewId(id);
    setActivePage('studio');
  };

  const handleResetDemo = () => {
    if (isBatchRunning) {
      abortControllerRef.current?.abort();
    }
    const fresh = createInitialDemoReviews().map((r) => ({
      ...r,
      aiStatus: 'local_rules' as const,
    }));
    setReviews(fresh);
    setBatchRecords([]);
    setPersistedAnalysis(null);
    setBatchBanner(null);
    setSelectedVenueId('all');
    notify('info', 'Reset dataset to initial 100 demonstration reviews.');
  };

  return (
    <div className="min-h-screen flex bg-[#F4F8F5] text-[#25332D] relative overflow-x-clip">
      {/* Subtle organic background shapes */}
      <div
        className="pointer-events-none fixed -bottom-24 -right-24 w-[420px] h-[420px] rounded-full bg-[#E5F1E8] opacity-60 blur-2xl"
        aria-hidden="true"
      />

      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        pendingCount={pendingCount}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Top Navigation Bar */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-white/95 backdrop-blur border-b border-[#E2ECE5]">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 rounded-xl text-[#184D38] hover:bg-[#EAF4ED] focus-visible:outline-2 focus-visible:outline-[#237A43]"
          >
            <Menu className="w-5 h-5" />
          </button>
          <BrandLogo />
          <button
            type="button"
            onClick={() => setActivePage('queue')}
            className="px-2.5 py-1.5 rounded-lg bg-[#EAF4ED] text-xs font-bold text-[#184D38] tabular-nums"
          >
            Queue ({pendingCount})
          </button>
        </header>

        {/* Main Viewport */}
        <main className="relative z-10 flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 py-4 lg:py-5">
          {storageError && (
            <div
              role="alert"
              className="mb-4 rounded-xl bg-[#FDECEC] border border-[#F5C6C6] px-4 py-3 flex items-start justify-between gap-3 text-xs text-[#9B2C2C]"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#C83E3E]" />
                <span>
                  <strong>Browser Storage Warning:</strong> {storageError}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setStorageError(null)}
                aria-label="Dismiss storage warning"
                className="p-0.5 rounded hover:bg-[#F8D8D8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Persistent Batch Completion / Partial-Success Notification */}
          {effectiveBanner && !isBatchRunning && (
            <section
              role="status"
              className={`mb-4 rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs ${
                effectiveBanner.outcome === 'completed'
                  ? 'bg-[#EFF7F1] border-[#B8DEC5] text-[#184D38]'
                  : effectiveBanner.outcome === 'failed'
                  ? 'bg-[#FDECEC] border-[#F5C6C6] text-[#9B2C2C]'
                  : 'bg-[#FFFDF7] border-[#F0E3B8] text-[#7C4A0E]'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                {effectiveBanner.outcome === 'completed' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#237A43] shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <p className="font-bold">{effectiveBanner.message}</p>
                  <p className="tabular-nums opacity-90">
                    Total Processed:{' '}
                    <strong>
                      {effectiveBanner.totalProcessedReviews ??
                        effectiveBanner.succeededReviews + (effectiveBanner.localRulesReviews ?? 0)}
                      /{effectiveBanner.totalTargetReviews}
                    </strong>{' '}
                    · Live Gemini:{' '}
                    <strong>
                      {effectiveBanner.succeededReviews}/{effectiveBanner.totalTargetReviews}
                    </strong>{' '}
                    · Local Rule-Based:{' '}
                    <strong>{effectiveBanner.localRulesReviews ?? 0}</strong> · Failed:{' '}
                    <strong>{effectiveBanner.failedReviews}</strong> · Pending:{' '}
                    <strong>{effectiveBanner.pendingReviews}</strong>
                    {effectiveBanner.totalBatches > 0 && (
                      <>
                        {' '}
                        · Historical Gemini batches:{' '}
                        <strong>
                          {effectiveBanner.completedBatches}/{effectiveBanner.totalBatches} completed
                          {(effectiveBanner.historicalFailedBatches ?? effectiveBanner.failedBatches) >
                          0
                            ? ` (${
                                effectiveBanner.historicalFailedBatches ?? effectiveBanner.failedBatches
                              } failed)`
                            : ''}
                        </strong>
                      </>
                    )}
                    {effectiveBanner.synthesisFailed && (
                      <>
                        {' '}
                        · Final Gemini synthesis: <strong>Unsuccessful (local summary active)</strong>
                      </>
                    )}{' '}
                    · API requests used in run: <strong>{effectiveBanner.requestsUsed}</strong>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activePage !== 'analysis' && (
                  <button
                    type="button"
                    onClick={() => setActivePage('analysis')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#237A43] hover:bg-[#184D38] text-white font-semibold transition-colors"
                  >
                    <span>Go to AI Analysis</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {effectiveBanner.failedReviews + effectiveBanner.pendingReviews > 0 && aiConfigured && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleRunLiveBatchPipeline(reviews, { forceReanalyze: false })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#CFE0D5] bg-white hover:bg-[#F4F8F5] text-[#184D38] font-semibold transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#237A43]" />
                    <span>
                      Retry Remaining ({effectiveBanner.failedReviews + effectiveBanner.pendingReviews})
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setBatchBanner(null)}
                  aria-label="Dismiss batch notification"
                  className="p-1.5 rounded-lg hover:bg-black/5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </section>
          )}

          {activePage === 'dashboard' && (
            <DashboardScreen
              reviews={reviews}
              venues={activeVenues}
              selectedVenueId={selectedVenueId}
              onSelectVenue={setSelectedVenueId}
              onNavigate={setActivePage}
              onApproveReview={handleApproveReview}
              onSaveDraftEdit={handleSaveDraftEdit}
              onOpenInStudio={handleOpenInStudio}
              hasImportedRealData={hasImportedRealData}
              hasDemoData={hasDemoData}
            />
          )}

          {activePage === 'import' && (
            <ImportReviewsScreen
              existingReviews={reviews}
              hasDemoData={hasDemoData}
              aiConfigured={aiConfigured}
              isBatchRunning={isBatchRunning}
              batchProgress={batchProgress}
              onCancelBatch={handleCancelBatchAnalysis}
              onImportReviews={handleImportReviews}
              onNavigateToAnalysis={() => setActivePage('analysis')}
              onNotify={notify}
            />
          )}

          {activePage === 'analysis' && (
            <AIAnalysisScreen
              reviews={reviews}
              venues={activeVenues}
              selectedVenueId={selectedVenueId}
              onSelectVenue={setSelectedVenueId}
              aiConfigured={aiConfigured}
              persistedAnalysis={persistedAnalysis}
              batchBanner={effectiveBanner}
              batchRecords={batchRecords}
              isBatchRunning={isBatchRunning}
              batchProgress={batchProgress}
              onRunPendingOrRetry={() =>
                void handleRunLiveBatchPipeline(reviews, { forceReanalyze: false })
              }
              onResynthesizeSummary={() => void handleResynthesizeSummary()}
              onReanalyzeAll={() =>
                void handleRunLiveBatchPipeline(reviews, { forceReanalyze: true })
              }
              onCancelBatch={handleCancelBatchAnalysis}
              onApplyLocalFallback={() => handleApplyLocalFallback(true)}
              onNotify={notify}
            />
          )}

          {activePage === 'themes' && (
            <ThemesScreen
              reviews={reviews}
              venues={activeVenues}
              selectedVenueId={selectedVenueId}
              onSelectVenue={setSelectedVenueId}
              onOpenInStudio={handleOpenInStudio}
            />
          )}

          {activePage === 'studio' && (
            <ResponseStudioScreen
              reviews={reviews}
              selectedReviewId={studioReviewId}
              onSelectReview={setStudioReviewId}
              aiConfigured={aiConfigured}
              onApplyLiveReply={handleApplyLiveReplyFromStudio}
              onSendForApproval={handleSendForApproval}
              onNotify={notify}
            />
          )}

          {activePage === 'queue' && (
            <ApprovalQueueScreen
              reviews={reviews}
              venues={activeVenues}
              onApprove={handleApproveReview}
              onReject={handleRejectReview}
              onSaveEdit={handleSaveDraftEdit}
              onNotify={notify}
            />
          )}

          {activePage === 'evaluation' && (
            <EvaluationScreen reviews={reviews} onNotify={notify} />
          )}

          {/* Quiet Footer */}
          <footer className="mt-8 pt-4 border-t border-[#E2ECE5] flex flex-wrap items-center justify-between gap-3 text-xs text-[#5E756A]">
            <p>
              {hasImportedRealData && !hasDemoData
                ? `Verdicta · AI-Powered Hospitality Review Intelligence · Active imported dataset (${reviews.length} reviews)`
                : hasImportedRealData && hasDemoData
                ? 'Verdicta · AI-Powered Hospitality Review Intelligence · Active dataset includes imported and demonstration reviews'
                : 'Verdicta · AI-Powered Hospitality Review Intelligence · Demonstration data active until a real dataset is imported'}
            </p>
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 font-semibold text-[#237A43] hover:text-[#184D38]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo Dataset</span>
            </button>
          </footer>
        </main>
      </div>

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
