import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AIAnalysisSummary,
  BatchCompletionSummary,
  BatchSummaryRecord,
  ReviewItem,
  Sentiment,
  VenueOption,
} from '../../types/review';
import {
  BatchProgressUpdate,
  resolveDatasetScope,
  synthesizeDatasetSummary,
} from '../../utils/aiPipeline';
import {
  buildDeterministicAnalysis,
  computeAnalysisCoverage,
  computeKpis,
  computeThemeBreakdowns,
} from '../../utils/analytics';

interface AIAnalysisScreenProps {
  reviews: ReviewItem[];
  venues: VenueOption[];
  selectedVenueId: string;
  onSelectVenue: (venueId: string) => void;
  aiConfigured: boolean;
  persistedAnalysis: AIAnalysisSummary | null;
  batchBanner?: BatchCompletionSummary | null;
  batchRecords: BatchSummaryRecord[];
  isBatchRunning: boolean;
  batchProgress: BatchProgressUpdate | null;
  onRunPendingOrRetry: () => void;
  onResynthesizeSummary: () => void;
  onReanalyzeAll: () => void;
  onCancelBatch: () => void;
  onApplyLocalFallback: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const AIAnalysisScreen: React.FC<AIAnalysisScreenProps> = ({
  reviews,
  venues,
  selectedVenueId,
  onSelectVenue,
  aiConfigured,
  persistedAnalysis,
  batchBanner = null,
  batchRecords,
  isBatchRunning,
  batchProgress,
  onRunPendingOrRetry,
  onResynthesizeSummary,
  onReanalyzeAll,
  onCancelBatch,
  onApplyLocalFallback,
  onNotify,
}) => {
  const [sentimentFilter, setSentimentFilter] = useState<'All' | Sentiment>('All');
  const [metricScope, setMetricScope] = useState<'live_only' | 'full_dataset'>('live_only');
  const [filteredSummaryOverride, setFilteredSummaryOverride] =
    useState<AIAnalysisSummary | null>(null);
  const [isSynthesizingFilter, setIsSynthesizingFilter] = useState(false);

  const isFilteredView = selectedVenueId !== 'all' || sentimentFilter !== 'All';

  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      if (selectedVenueId !== 'all' && r.venueId !== selectedVenueId) return false;
      if (sentimentFilter !== 'All' && r.sentiment !== sentimentFilter) return false;
      return true;
    });
  }, [reviews, selectedVenueId, sentimentFilter]);

  const liveFilteredReviews = useMemo(
    () => filteredReviews.filter((r) => r.aiStatus === 'live_ai'),
    [filteredReviews]
  );

  const hasMixedCoverageInFilter =
    liveFilteredReviews.length > 0 && liveFilteredReviews.length < filteredReviews.length;

  const chartReviews = useMemo(() => {
    if (hasMixedCoverageInFilter && metricScope === 'live_only') {
      return liveFilteredReviews;
    }
    return filteredReviews;
  }, [hasMixedCoverageInFilter, metricScope, liveFilteredReviews, filteredReviews]);

  const fullKpis = useMemo(() => computeKpis(filteredReviews), [filteredReviews]);
  const liveKpis = useMemo(() => computeKpis(liveFilteredReviews), [liveFilteredReviews]);

  const themeBreakdowns = useMemo(
    () => computeThemeBreakdowns(chartReviews).filter((t) => t.count > 0),
    [chartReviews]
  );

  const globalCoverage = useMemo(
    () => computeAnalysisCoverage(reviews, batchRecords),
    [reviews, batchRecords]
  );
  const filteredCoverage = useMemo(
    () => computeAnalysisCoverage(filteredReviews, []),
    [filteredReviews]
  );

  const deterministicAnalysis = useMemo(
    () => buildDeterministicAnalysis(chartReviews),
    [chartReviews]
  );

  const datasetScope = useMemo(
    () => resolveDatasetScope(filteredReviews),
    [filteredReviews]
  );

  const activeAnalysis: AIAnalysisSummary = useMemo(() => {
    if (isFilteredView) {
      return filteredSummaryOverride ?? deterministicAnalysis;
    }
    if (persistedAnalysis) {
      return {
        ...persistedAnalysis,
        complaints: deterministicAnalysis.complaints,
        strengths: deterministicAnalysis.strengths,
        coverage: globalCoverage,
      };
    }
    return {
      ...deterministicAnalysis,
      coverage: globalCoverage,
    };
  }, [
    isFilteredView,
    filteredSummaryOverride,
    deterministicAnalysis,
    persistedAnalysis,
    globalCoverage,
  ]);

  const failedBatchesList = useMemo(
    () => batchRecords.filter((b) => b.status === 'failed' || b.status === 'partial'),
    [batchRecords]
  );

  const pendingOrFailedCount = globalCoverage.pendingCount + globalCoverage.failedCount;
  const hasAnyImported = reviews.some((r) => !r.isDemoData);
  const totalProcessedGlobal =
    globalCoverage.liveProcessedCount + globalCoverage.localRulesCount;

  const effectiveCompletedBatches =
    batchRecords.length > 0
      ? globalCoverage.completedBatches + (globalCoverage.partialBatches ?? 0)
      : batchBanner?.completedBatches ?? 0;
  const effectiveTotalBatches =
    batchRecords.length > 0 ? globalCoverage.totalBatches : batchBanner?.totalBatches ?? 0;
  const effectiveHistoricalFailedBatches =
    failedBatchesList.length > 0
      ? failedBatchesList.length
      : batchBanner?.historicalFailedBatches ?? batchBanner?.failedBatches ?? 0;
  const effectiveHistoricalFailedReviews =
    batchRecords.length > 0
      ? batchRecords
          .filter((b) => b.status === 'failed')
          .reduce((sum, b) => sum + b.reviewIds.length, 0)
      : batchBanner?.historicalFailedReviews ?? 0;

  const isUsingLiveGeminiSynthesis = isFilteredView
    ? Boolean(
        filteredSummaryOverride &&
          !filteredSummaryOverride.lastError &&
          filteredSummaryOverride.synthesisStatus !== 'failed' &&
          (filteredSummaryOverride.sourceMode === 'live' ||
            filteredSummaryOverride.sourceMode === 'partial_live')
      )
    : Boolean(
        persistedAnalysis &&
          !persistedAnalysis.lastError &&
          persistedAnalysis.synthesisStatus !== 'failed' &&
          (persistedAnalysis.sourceMode === 'live' ||
            persistedAnalysis.sourceMode === 'partial_live')
      );

  const finalSynthesisFailed =
    !isFilteredView &&
    !isUsingLiveGeminiSynthesis &&
    (globalCoverage.liveProcessedCount > 0 ||
      Boolean(activeAnalysis.lastError) ||
      activeAnalysis.synthesisStatus === 'failed' ||
      Boolean(batchBanner?.synthesisFailed) ||
      effectiveHistoricalFailedBatches > 0);

  const handleSynthesizeFilteredView = async () => {
    if (!aiConfigured) {
      onNotify('error', 'Live Gemini API key is not configured on the server.');
      return;
    }
    if (filteredReviews.length === 0) {
      onNotify('error', 'No reviews match the current filter.');
      return;
    }
    if (filteredCoverage.liveProcessedCount === 0) {
      onNotify(
        'info',
        'No reviews in this filter have been analysed by Live Gemini AI yet. Run Live Gemini Analysis first.'
      );
      return;
    }

    setIsSynthesizingFilter(true);
    try {
      const venue = venues.find((v) => v.id === selectedVenueId);
      const relevantIds = new Set(filteredReviews.map((r) => r.id));
      const matchingBatches = batchRecords
        .filter(
          (b) =>
            (b.status === 'completed' || b.status === 'partial') &&
            b.reviewIds.some((id) => relevantIds.has(id))
        )
        .map((b, idx) => ({
          ...b,
          batchIndex: idx,
          batchNumber: idx + 1,
        }));

      const fallbackBatch: BatchSummaryRecord[] =
        matchingBatches.length > 0
          ? matchingBatches
          : [
              {
                batchIndex: 0,
                batchNumber: 1,
                reviewIds: liveFilteredReviews.map((r) => r.id),
                succeededCount: liveFilteredReviews.length,
                status: 'completed',
                executiveSummary: deterministicAnalysis.executiveSummary,
                positiveHighlights: deterministicAnalysis.positiveHighlights,
                negativeHighlights: deterministicAnalysis.negativeHighlights,
                recommendations: deterministicAnalysis.recommendations.map(
                  (r) => r.detail
                ),
                attempts: 1,
              },
            ];

      const scopeName = venue
        ? `${venue.name}${sentimentFilter !== 'All' ? ` (${sentimentFilter} filter)` : ''}`
        : `${datasetScope.scopeLabel}${sentimentFilter !== 'All' ? ` (${sentimentFilter} filter)` : ''}`;

      const summary = await synthesizeDatasetSummary(filteredReviews, fallbackBatch, {
        venueName: scopeName,
      });
      setFilteredSummaryOverride(summary);
      if (summary.lastError) {
        onNotify('error', `Synthesis fell back with error: ${summary.lastError}`);
      } else {
        onNotify('success', 'Generated Gemini synthesis for filtered selection.');
      }
    } finally {
      setIsSynthesizingFilter(false);
    }
  };

  const progressPct =
    batchProgress && batchProgress.totalTargetReviews > 0
      ? Math.round((batchProgress.processedReviews / batchProgress.totalTargetReviews) * 100)
      : 0;

  const statusBadge = (() => {
    const cov = isFilteredView ? filteredCoverage : globalCoverage;
    const covProcessed = cov.liveProcessedCount + cov.localRulesCount;
    if (isBatchRunning) {
      return {
        label: 'Live Gemini Analysis Running',
        classes: 'bg-[#EFF7F1] text-[#184D38] border-[#CFE3D5]',
      };
    }
    if (cov.isComplete && isUsingLiveGeminiSynthesis) {
      return {
        label: `Live Gemini AI · Complete (${cov.liveProcessedCount}/${cov.totalReviews})`,
        classes: 'bg-[#E6F4EC] text-[#184D38] border-[#B8DEC5]',
      };
    }
    if (
      cov.liveProcessedCount > 0 &&
      cov.failedCount === 0 &&
      cov.pendingCount === 0 &&
      cov.localRulesCount > 0
    ) {
      return {
        label: `Total Processed: ${covProcessed}/${cov.totalReviews} · Live Gemini: ${cov.liveProcessedCount}/${cov.totalReviews}`,
        classes: 'bg-[#FEF6DF] text-[#975A16] border-[#F3E2B3]',
      };
    }
    if (cov.liveProcessedCount > 0) {
      return {
        label: `Partial Live Gemini (${cov.liveProcessedCount}/${cov.totalReviews} Live · ${covProcessed}/${cov.totalReviews} Processed)`,
        classes: 'bg-[#FEF6DF] text-[#975A16] border-[#F3E2B3]',
      };
    }
    if (cov.failedCount > 0 && cov.liveProcessedCount === 0) {
      return {
        label: `Failed AI Analysis (${cov.failedCount} failed)`,
        classes: 'bg-[#FDECEC] text-[#9B2C2C] border-[#F5C6C6]',
      };
    }
    if (cov.pendingCount > 0 && cov.liveProcessedCount === 0) {
      return {
        label: `Pending AI Analysis (${cov.pendingCount} pending)`,
        classes: 'bg-[#F4F8F5] text-[#42574D] border-[#DCE8E0]',
      };
    }
    if (hasAnyImported) {
      return {
        label: 'Local Rule-Based Analysis (Offline Fallback)',
        classes: 'bg-[#F4F8F5] text-[#42574D] border-[#CFE0D5]',
      };
    }
    return {
      label: 'Demonstration Dataset (Local Rule-Based)',
      classes: 'bg-[#F4F8F5] text-[#52695E] border-[#E2ECE5]',
    };
  })();

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#184D38]">AI Analysis</h1>
          <p className="text-sm text-[#52695E] mt-1">
            Scope: <strong>{datasetScope.scopeLabel}</strong> · Full-dataset Gemini synthesis and differentiated coverage metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="analysis-venue-select" className="sr-only">
            Filter by property
          </label>
          <select
            id="analysis-venue-select"
            value={selectedVenueId}
            onChange={(e) => {
              onSelectVenue(e.target.value);
              setFilteredSummaryOverride(null);
            }}
            className="rounded-xl border border-[#CFE0D5] bg-white px-3.5 py-2 text-sm font-semibold text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
          >
            <option value="all">All Properties ({venues.length})</option>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>

          {isBatchRunning ? (
            <button
              type="button"
              onClick={onCancelBatch}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#E5B8B8] bg-white hover:bg-[#FDECEC] text-[#9B2C2C] text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Square className="w-4 h-4" />
              <span>Cancel Batch Run</span>
            </button>
          ) : (
            <>
              {pendingOrFailedCount > 0 && aiConfigured && (
                <button
                  type="button"
                  onClick={onRunPendingOrRetry}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#237A43] hover:bg-[#184D38] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>
                    {globalCoverage.failedCount > 0
                      ? `Retry Failed / Pending (${pendingOrFailedCount})`
                      : `Analyse Pending (${pendingOrFailedCount})`}
                  </span>
                </button>
              )}

              {!isFilteredView && globalCoverage.liveProcessedCount > 0 && aiConfigured && (
                <button
                  type="button"
                  onClick={onResynthesizeSummary}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#CFE0D5] bg-white hover:bg-[#F4F8F5] text-[#184D38] text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#237A43]" />
                  <span>Refresh Summary (1 Call)</span>
                </button>
              )}

              {isFilteredView ? (
                <button
                  type="button"
                  onClick={handleSynthesizeFilteredView}
                  disabled={isSynthesizingFilter || !aiConfigured}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#237A43] hover:bg-[#184D38] disabled:bg-[#B8CEC0] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${isSynthesizingFilter ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {isSynthesizingFilter
                      ? 'Synthesising...'
                      : 'Synthesise Filtered View'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onReanalyzeAll}
                  disabled={!aiConfigured || reviews.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#CFE0D5] bg-white hover:bg-[#F4F8F5] disabled:opacity-50 text-[#184D38] text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-4 h-4 text-[#237A43]" />
                  <span>Re-run All with Gemini</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Live Batch Progress Bar */}
      {isBatchRunning && batchProgress && (
        <section
          aria-live="polite"
          className="rounded-2xl bg-[#EFF7F1] border border-[#CFE3D5] p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#184D38]">
            <span>{batchProgress.statusText}</span>
            <span className="tabular-nums">
              {batchProgress.processedReviews} / {batchProgress.totalTargetReviews} reviews (
              {progressPct}%) · Completed batches: {batchProgress.completedBatches}/
              {batchProgress.totalBatches} · Requests: {batchProgress.requestsUsed}
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#DCECE1] overflow-hidden">
            <div
              className="h-full bg-[#237A43] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </section>
      )}

      {/* Transparent AI Coverage & Mode Strip */}
      <section className="rounded-2xl bg-white border border-[#E2ECE5] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${statusBadge.classes}`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{statusBadge.label}</span>
          </span>

          <span className="text-xs text-[#52695E] tabular-nums">
            Total Processed:{' '}
            <strong>
              {totalProcessedGlobal}/{globalCoverage.totalReviews}
            </strong>{' '}
            · Live Gemini:{' '}
            <strong>
              {globalCoverage.liveProcessedCount}/{globalCoverage.totalReviews}
            </strong>{' '}
            · Local Rules: <strong>{globalCoverage.localRulesCount}</strong> · Pending:{' '}
            <strong>{globalCoverage.pendingCount}</strong> · Failed:{' '}
            <strong>{globalCoverage.failedCount}</strong>
            {effectiveTotalBatches > 0 &&
              ` · Historical Gemini batches: ${effectiveCompletedBatches}/${effectiveTotalBatches} completed${
                effectiveHistoricalFailedBatches > 0
                  ? ` (${effectiveHistoricalFailedBatches} failed)`
                  : ''
              }`}
          </span>
        </div>

        {pendingOrFailedCount > 0 && !isBatchRunning && (
          <button
            type="button"
            onClick={onApplyLocalFallback}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#CFE0D5] bg-[#F8FBF9] hover:bg-[#EAF4ED] text-xs font-semibold text-[#184D38] transition-colors"
          >
            <span>Use Local Rule-Based Fallback ({pendingOrFailedCount})</span>
          </button>
        )}
      </section>

      {/* Differentiated Live Gemini Metrics vs Full Active Dataset Metrics */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#EFF7F1] border border-[#CFE3D5] p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wide text-[#184D38]">
              Live Gemini AI Analysed Metrics
            </h2>
            <span className="text-xs font-bold text-[#237A43] tabular-nums">
              {liveKpis.total} of {fullKpis.total} reviews
            </span>
          </div>
          {liveKpis.total === 0 ? (
            <p className="text-xs text-[#52695E]">
              No reviews in this filter have been analysed by Live Gemini AI yet.
            </p>
          ) : (
            <p className="text-sm font-semibold text-[#184D38] tabular-nums">
              Avg {liveKpis.avgRating}/5 · Positive: {liveKpis.positivePct}% ({liveKpis.positiveCount}) · Neutral: {liveKpis.neutralPct}% ({liveKpis.neutralCount}) · Negative: {liveKpis.negativePct}% ({liveKpis.negativeCount})
            </p>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-[#E2ECE5] p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wide text-[#52695E]">
              Full Active Dataset Metrics
            </h2>
            <span className="text-xs font-bold text-[#42574D] tabular-nums">
              {fullKpis.total} total reviews
            </span>
          </div>
          <p className="text-sm font-semibold text-[#25332D] tabular-nums">
            Avg {fullKpis.avgRating}/5 · Positive: {fullKpis.positivePct}% ({fullKpis.positiveCount}) · Neutral: {fullKpis.neutralPct}% ({fullKpis.neutralCount}) · Negative: {fullKpis.negativePct}% ({fullKpis.negativeCount})
          </p>
          {hasMixedCoverageInFilter && (
            <p className="text-[11px] text-[#7C4A0E]">
              {filteredCoverage.failedCount === 0 && filteredCoverage.pendingCount === 0
                ? `Total processed: ${
                    filteredCoverage.liveProcessedCount + filteredCoverage.localRulesCount
                  }/${fullKpis.total} (${liveKpis.total} Live Gemini AI + ${
                    filteredCoverage.localRulesCount
                  } local rule-based fallback; 0 failed, 0 pending).`
                : `Includes ${filteredCoverage.localRulesCount} local rule-based, ${filteredCoverage.failedCount} failed, and ${filteredCoverage.pendingCount} pending review(s) alongside ${liveKpis.total} Live Gemini AI review(s).`}
            </p>
          )}
        </div>
      </section>

      {/* Partial Live Gemini Coverage / Historical Batch Failure / Synthesis Disclosure */}
      {((!globalCoverage.isComplete && globalCoverage.liveProcessedCount > 0) ||
        failedBatchesList.length > 0 ||
        effectiveHistoricalFailedBatches > 0 ||
        finalSynthesisFailed ||
        activeAnalysis.lastError) && (
        <section
          role="status"
          className="rounded-2xl bg-[#FFFDF7] border border-[#F0E3B8] p-4 space-y-2 text-xs text-[#7C4A0E]"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B7791F]" />
            <div className="space-y-1.5">
              {!globalCoverage.isComplete && globalCoverage.liveProcessedCount > 0 && (
                <p className="font-bold">
                  {globalCoverage.failedCount === 0 &&
                  globalCoverage.pendingCount === 0 &&
                  globalCoverage.localRulesCount > 0
                    ? `Total Processing Coverage: ${totalProcessedGlobal}/${globalCoverage.totalReviews} processed — ${globalCoverage.liveProcessedCount}/${globalCoverage.totalReviews} Live Gemini AI and ${globalCoverage.localRulesCount}/${globalCoverage.totalReviews} local rule-based fallback (0 failed, 0 pending). Fallback reviews are never represented as Live AI.`
                    : `Partial Live Gemini Coverage: ${globalCoverage.liveProcessedCount} of ${globalCoverage.totalReviews} reviews analysed by Live Gemini AI (${totalProcessedGlobal}/${globalCoverage.totalReviews} total processed; ${globalCoverage.failedCount} failed, ${globalCoverage.pendingCount} pending). Unanalysed or failed reviews are never represented as Live AI.`}
                </p>
              )}
              {(finalSynthesisFailed || activeAnalysis.lastError) && (
                <p>
                  <strong>Final Gemini Summary Synthesis:</strong> Unsuccessful / not completed
                  {activeAnalysis.lastError
                    ? ` (${activeAnalysis.lastError})`
                    : batchBanner?.synthesisError
                    ? ` (${batchBanner.synthesisError})`
                    : ' due to API rate limits or incomplete Gemini batch coverage'}
                  . The Overall Customer Feedback Summary below is generated locally rather than by
                  live Gemini synthesis.
                </p>
              )}
              {failedBatchesList.length > 0 ? (
                <div className="space-y-1">
                  <p className="font-semibold">Historical Gemini Batch Failure(s):</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {failedBatchesList.slice(0, 5).map((b) => (
                      <li key={b.batchNumber}>
                        Batch {b.batchNumber} (
                        {b.status === 'partial'
                          ? `${b.succeededCount ?? 0} ok, ${b.failedReviewIds?.length ?? 0} failed`
                          : `${b.reviewIds.length} failed`}
                        ): <code>{b.errorCode ?? 'FAILED'}</code> — {b.error}
                      </li>
                    ))}
                    {failedBatchesList.length > 5 && (
                      <li>...and {failedBatchesList.length - 5} more batch issue(s).</li>
                    )}
                  </ul>
                </div>
              ) : (
                effectiveHistoricalFailedBatches > 0 && (
                  <p>
                    <strong>Historical Gemini Batch Failure:</strong>{' '}
                    {effectiveCompletedBatches}/{effectiveTotalBatches} Gemini batch(es) completed
                    and {effectiveHistoricalFailedBatches} batch (
                    {effectiveHistoricalFailedReviews > 0
                      ? effectiveHistoricalFailedReviews
                      : globalCoverage.localRulesCount}{' '}
                    reviews) previously failed before local rule-based fallback completed total
                    coverage.
                  </p>
                )
              )}
            </div>
          </div>
        </section>
      )}

      {/* Sentiment Filter & Chart Coverage Scope Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 bg-white border border-[#E2ECE5] rounded-xl"
          role="group"
          aria-label="Filter analysis by sentiment"
        >
          {(['All', 'Positive', 'Neutral', 'Negative'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                setSentimentFilter(opt);
                setFilteredSummaryOverride(null);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                sentimentFilter === opt
                  ? 'bg-[#237A43] text-white'
                  : 'text-[#42574D] hover:bg-[#F4F8F5]'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>

        {hasMixedCoverageInFilter && (
          <div
            className="inline-flex items-center gap-1 p-1 bg-white border border-[#E2ECE5] rounded-xl"
            role="group"
            aria-label="Choose chart and breakdown scope"
          >
            <button
              type="button"
              onClick={() => setMetricScope('live_only')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                metricScope === 'live_only'
                  ? 'bg-[#184D38] text-white'
                  : 'text-[#42574D] hover:bg-[#F4F8F5]'
              }`}
            >
              Live Gemini Only ({liveKpis.total})
            </button>
            <button
              type="button"
              onClick={() => setMetricScope('full_dataset')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                metricScope === 'full_dataset'
                  ? 'bg-[#184D38] text-white'
                  : 'text-[#42574D] hover:bg-[#F4F8F5]'
              }`}
            >
              All Active Reviews ({fullKpis.total})
            </button>
          </div>
        )}
      </div>

      {/* Executive Summary */}
      {isSynthesizingFilter ? (
        <div className="rounded-2xl bg-white border border-[#E2ECE5] p-6 space-y-3 animate-pulse">
          <div className="h-5 w-48 bg-[#DDECE2] rounded" />
          <div className="h-4 w-full bg-[#EDF4EF] rounded" />
          <div className="h-4 w-5/6 bg-[#EDF4EF] rounded" />
        </div>
      ) : (
        <section className="rounded-2xl bg-white border border-[#E2ECE5] p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#237A43]" />
              <h2 className="text-base font-bold text-[#184D38]">
                Overall Customer Feedback Summary
              </h2>
            </div>
            <span className="text-[11px] font-semibold text-[#5E756A]">
              {isUsingLiveGeminiSynthesis
                ? `Source: Live Gemini AI Synthesis (${
                    globalCoverage.isComplete && !isFilteredView
                      ? `Complete · ${datasetScope.scopeLabel}`
                      : `${filteredCoverage.liveProcessedCount}/${filteredReviews.length} live reviews`
                  })`
                : activeAnalysis.sourceMode === 'demo' && !hasAnyImported
                ? 'Source: Demonstration Intelligence Engine'
                : !isFilteredView &&
                  persistedAnalysis?.lastError &&
                  persistedAnalysis.sourceMode === 'partial_live'
                ? 'Source: Local Fallback Summary (Aggregated batch highlights + computed stats · Gemini synthesis unsuccessful)'
                : `Source: Local Deterministic Summary (${chartReviews.length}/${filteredReviews.length} ${
                    hasMixedCoverageInFilter && metricScope === 'live_only'
                      ? 'Live Gemini subset'
                      : 'active reviews'
                  }${finalSynthesisFailed ? ' · Gemini synthesis unsuccessful' : ''})`}
            </span>
          </div>
          {finalSynthesisFailed && (
            <p className="text-xs text-[#7C4A0E] bg-[#FFFDF7] border border-[#F0E3B8] rounded-xl px-3 py-2 mb-3">
              <strong>Locally Generated Summary:</strong> Final Gemini executive synthesis was
              unsuccessful; this summary is generated locally from computed review metrics.
            </p>
          )}
          <p className="text-[15px] text-[#25332D] leading-relaxed">
            {activeAnalysis.executiveSummary}
          </p>
        </section>
      )}

      {/* Theme Sentiment Breakdown Interactive Chart */}
      <section className="rounded-2xl bg-white border border-[#E2ECE5] p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-base font-bold text-[#184D38]">
            Sentiment Breakdown by Hospitality Theme
          </h2>
          <span className="text-xs text-[#52695E] tabular-nums">
            Computed from {chartReviews.length}{' '}
            {hasMixedCoverageInFilter && metricScope === 'live_only'
              ? 'Live Gemini AI reviews'
              : 'active reviews'}
          </span>
        </div>
        {themeBreakdowns.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#52695E]">
            No reviews match this filter.
          </div>
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={themeBreakdowns}
                margin={{ top: 10, right: 20, left: 0, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E7EFE9" />
                <XAxis
                  dataKey="theme"
                  tick={{ fill: '#31443B', fontSize: 11, fontWeight: 600 }}
                  tickFormatter={(val: string) =>
                    val === 'Cleanliness & Hygiene'
                      ? 'Cleanliness'
                      : val === 'Pricing & Value for Money'
                      ? 'Value'
                      : val === 'Room Quality & Amenities'
                      ? 'Rooms'
                      : val
                  }
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={62}
                />
                <YAxis tick={{ fill: '#52695E', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #DCE8E0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="positive"
                  name="Positive"
                  stackId="s"
                  fill="#237A43"
                  radius={[0, 0, 0, 0]}
                />
                <Bar dataKey="neutral" name="Neutral" stackId="s" fill="#EAB308" />
                <Bar
                  dataKey="negative"
                  name="Negative"
                  stackId="s"
                  fill="#E05252"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Positive & Negative Highlights */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-white border border-[#E2ECE5] p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#184D38]">
            <TrendingUp className="w-5 h-5 text-[#237A43]" />
            <h2 className="text-base font-bold">Positive Highlights &amp; Strengths</h2>
          </div>
          {activeAnalysis.positiveHighlights.length === 0 ? (
            <p className="text-sm text-[#52695E]">No positive highlights for the current filter.</p>
          ) : (
            <ul className="space-y-2.5">
              {activeAnalysis.positiveHighlights.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-sm text-[#25332D] leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#237A43] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}

          {activeAnalysis.strengths.length > 0 && (
            <div className="pt-3 border-t border-[#EEF4F0] space-y-2">
              <p className="text-xs font-bold text-[#52695E]">Frequently Mentioned Strengths</p>
              {activeAnalysis.strengths.map((s) => (
                <div key={s.label} className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#25332D]">{s.label}</span>
                  <span className="font-mono-tabular font-bold text-[#237A43]">
                    {s.count} mentions
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white border border-[#E2ECE5] p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#9B2C2C]">
            <TrendingDown className="w-5 h-5 text-[#C83E3E]" />
            <h2 className="text-base font-bold">Reported Issues &amp; Key Complaints</h2>
          </div>
          {activeAnalysis.negativeHighlights.length === 0 ? (
            <p className="text-sm text-[#52695E]">No negative complaints flagged in this selection.</p>
          ) : (
            <ul className="space-y-2.5">
              {activeAnalysis.negativeHighlights.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-sm text-[#25332D] leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 text-[#C83E3E] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}

          {activeAnalysis.complaints.length > 0 && (
            <div className="pt-3 border-t border-[#EEF4F0] space-y-2">
              <p className="text-xs font-bold text-[#52695E]">Top Reported Complaint Themes</p>
              {activeAnalysis.complaints.map((c) => (
                <div key={c.label} className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#25332D]">{c.label}</span>
                  <span className="font-mono-tabular font-bold text-[#C83E3E]">
                    {c.count} mentions
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Actionable Recommendations */}
      <section className="rounded-2xl bg-white border border-[#E2ECE5] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lightbulb className="w-5 h-5 text-[#237A43]" />
          <h2 className="text-base font-bold text-[#184D38]">Actionable Recommendations</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {activeAnalysis.recommendations.map((rec, idx) => (
            <div
              key={idx}
              className="rounded-xl bg-[#F4F8F5] border border-[#DCE8E0] p-4 flex flex-col justify-between gap-2"
            >
              <div>
                <p className="text-xs font-bold text-[#237A43]">
                  {rec.priority} Priority · {rec.theme}
                </p>
                <h3 className="mt-1 text-sm font-bold text-[#184D38]">{rec.title}</h3>
                <p className="mt-1.5 text-xs text-[#42574D] leading-relaxed">{rec.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Per-Batch Status Overview */}
      {batchRecords.length > 0 && (
        <section className="rounded-2xl bg-white border border-[#E2ECE5] p-6 space-y-3">
          <h2 className="text-base font-bold text-[#184D38]">
            Batch Execution Log ({batchRecords.length} batches)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {batchRecords.map((b) => (
              <div
                key={b.batchNumber}
                className={`rounded-xl border p-3 text-xs space-y-1 ${
                  b.status === 'completed'
                    ? 'bg-[#EFF7F1] border-[#CFE3D5] text-[#184D38]'
                    : b.status === 'partial'
                    ? 'bg-[#FFFDF7] border-[#F0E3B8] text-[#7C4A0E]'
                    : b.status === 'failed'
                    ? 'bg-[#FDECEC] border-[#F5C6C6] text-[#9B2C2C]'
                    : 'bg-[#F8FBF9] border-[#E2ECE5] text-[#52695E]'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span>Batch {b.batchNumber}</span>
                  {b.status === 'completed' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#237A43]" />
                  ) : b.status === 'partial' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-[#B7791F]" />
                  ) : b.status === 'failed' ? (
                    <XCircle className="w-3.5 h-3.5 text-[#C83E3E]" />
                  ) : (
                    <Clock className="w-3.5 h-3.5" />
                  )}
                </div>
                <p className="tabular-nums">
                  {b.status === 'partial'
                    ? `${b.succeededCount ?? 0} ok / ${b.failedReviewIds?.length ?? 0} failed`
                    : `${b.reviewIds.length} reviews`}{' '}
                  · {b.attempts} attempt(s)
                </p>
                {b.error && (
                  <p className="truncate" title={b.error}>
                    {b.error}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
