import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  EyeOff,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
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
  EvaluationMode,
  HospitalityTheme,
  LiveEvalAnnotation,
  LiveEvalManualAssessment,
  ManualCheckValue,
  PersistedLiveEvaluationState,
  ReviewItem,
  Sentiment,
} from '../../types/review';
import { ALL_THEMES } from '../../utils/analytics';
import {
  buildLiveEvaluationCsv,
  computeHumanApprovalStats,
  createEmptyManualAssessment,
  runEvaluationSuite,
  runLiveEvaluationComparison,
  selectReproducibleLiveEvalSample,
} from '../../utils/evaluation';
import { StarRating } from '../StarRating';

const LIVE_EVAL_STORAGE_KEY = 'verdicta_live_eval_v1';
const SENTIMENTS: Sentiment[] = ['Positive', 'Neutral', 'Negative'];

interface EvaluationScreenProps {
  reviews: ReviewItem[];
  onNotify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

function loadLiveEvalState(): {
  state: PersistedLiveEvaluationState | null;
  error: string | null;
} {
  try {
    const raw = localStorage.getItem(LIVE_EVAL_STORAGE_KEY);
    if (!raw) return { state: null, error: null };
    const parsed = JSON.parse(raw) as PersistedLiveEvaluationState;
    if (
      parsed &&
      Array.isArray(parsed.sampleReviewIds) &&
      parsed.annotations &&
      typeof parsed.annotations === 'object'
    ) {
      return { state: parsed, error: null };
    }
    return { state: null, error: null };
  } catch (err) {
    return {
      state: null,
      error: `Unable to load saved evaluation annotations (${
        err instanceof Error ? err.message : 'storage error'
      }).`,
    };
  }
}

export const EvaluationScreen: React.FC<EvaluationScreenProps> = ({
  reviews,
  onNotify,
}) => {
  const [mode, setMode] = useState<EvaluationMode>(() =>
    reviews.some((r) => r.aiStatus === 'live_ai')
      ? 'live_ai_evaluation'
      : 'rule_based_benchmark'
  );
  const [caseFilter, setCaseFilter] = useState<'all' | 'correct' | 'incorrect'>('all');
  const [liveFilter, setLiveFilter] = useState<
    'all' | 'unlocked' | 'locked' | 'mismatches'
  >('all');

  const initialEval = useMemo(() => loadLiveEvalState(), []);
  const [evalStorageError, setEvalStorageError] = useState<string | null>(
    initialEval.error
  );
  const [savedSampleIds, setSavedSampleIds] = useState<string[]>(
    () => initialEval.state?.sampleReviewIds ?? []
  );
  const [annotations, setAnnotations] = useState<Record<string, LiveEvalAnnotation>>(
    () => initialEval.state?.annotations ?? {}
  );

  // Saved live Gemini reviews (strictly read-only; zero API calls)
  const liveAiReviews = useMemo(
    () => reviews.filter((r) => r.aiStatus === 'live_ai'),
    [reviews]
  );

  // Reconcile persisted sample IDs with available live_ai reviews deterministically
  const sampledReviews = useMemo(() => {
    if (liveAiReviews.length === 0) return [];
    const byId = new Map(liveAiReviews.map((r) => [r.id, r]));
    const validPersisted = savedSampleIds
      .map((id) => byId.get(id))
      .filter((r): r is ReviewItem => Boolean(r));

    if (
      validPersisted.length === 25 ||
      (validPersisted.length > 0 && validPersisted.length === liveAiReviews.length)
    ) {
      return validPersisted;
    }

    return selectReproducibleLiveEvalSample(liveAiReviews, 25);
  }, [liveAiReviews, savedSampleIds]);

  // Persist sample IDs + annotations cleanly to localStorage
  useEffect(() => {
    if (sampledReviews.length === 0 && Object.keys(annotations).length === 0) {
      return;
    }
    const ids = sampledReviews.map((r) => r.id);
    if (
      ids.length > 0 &&
      (savedSampleIds.length !== ids.length ||
        ids.some((id, idx) => savedSampleIds[idx] !== id))
    ) {
      setSavedSampleIds(ids);
    }
    try {
      const payload: PersistedLiveEvaluationState = {
        sampleReviewIds: ids,
        annotations,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(LIVE_EVAL_STORAGE_KEY, JSON.stringify(payload));
      setEvalStorageError(null);
    } catch (err) {
      setEvalStorageError(
        `Failed to save evaluation annotations in localStorage: ${
          err instanceof Error ? err.message : 'storage quota exceeded'
        }.`
      );
    }
  }, [sampledReviews, annotations, savedSampleIds]);

  // Rule-Based Benchmark report (24 synthetic cases)
  const ruleReport = useMemo(() => runEvaluationSuite(reviews), [reviews]);

  // Separate Human Approval Workflow Statistics (never mixed into AI accuracy)
  const approvalStats = useMemo(() => computeHumanApprovalStats(reviews), [reviews]);

  // Live AI Retrospective Comparison (only locked human annotations)
  const liveReport = useMemo(
    () => runLiveEvaluationComparison(sampledReviews, annotations),
    [sampledReviews, annotations]
  );

  const filteredRuleCases = useMemo(() => {
    if (caseFilter === 'correct') {
      return ruleReport.results.filter((r) => r.sentimentCorrect && r.themeExactMatch);
    }
    if (caseFilter === 'incorrect') {
      return ruleReport.results.filter((r) => !r.sentimentCorrect || !r.themeExactMatch);
    }
    return ruleReport.results;
  }, [ruleReport.results, caseFilter]);

  const filteredSampleReviews = useMemo(() => {
    const lockedMap = new Map(liveReport.results.map((r) => [r.reviewId, r]));
    return sampledReviews.filter((r) => {
      const ann = annotations[r.id];
      const isLocked = Boolean(ann?.locked);
      if (liveFilter === 'unlocked') return !isLocked;
      if (liveFilter === 'locked') return isLocked;
      if (liveFilter === 'mismatches') {
        const res = lockedMap.get(r.id);
        return Boolean(
          res &&
            (!res.sentimentCorrect ||
              !res.themeExactMatch ||
              !res.responsePassesGuardrails ||
              res.hasManualFailure)
        );
      }
      return true;
    });
  }, [sampledReviews, annotations, liveFilter, liveReport.results]);

  const getOrInitAnnotation = (reviewId: string): LiveEvalAnnotation => {
    return (
      annotations[reviewId] ?? {
        reviewId,
        expectedSentiment: null,
        expectedThemes: [],
        locked: false,
        manualAssessment: createEmptyManualAssessment(),
      }
    );
  };

  const handleSetExpectedSentiment = (reviewId: string, sentiment: Sentiment) => {
    const current = getOrInitAnnotation(reviewId);
    if (current.locked) return;
    setAnnotations((prev) => ({
      ...prev,
      [reviewId]: { ...current, expectedSentiment: sentiment },
    }));
  };

  const handleToggleExpectedTheme = (reviewId: string, theme: HospitalityTheme) => {
    const current = getOrInitAnnotation(reviewId);
    if (current.locked) return;
    const exists = current.expectedThemes.includes(theme);
    const nextThemes = exists
      ? current.expectedThemes.filter((t) => t !== theme)
      : [...current.expectedThemes, theme];
    setAnnotations((prev) => ({
      ...prev,
      [reviewId]: { ...current, expectedThemes: nextThemes },
    }));
  };

  const handleLockAnnotation = (reviewId: string) => {
    const current = getOrInitAnnotation(reviewId);
    if (current.locked) return;
    if (!current.expectedSentiment || current.expectedThemes.length === 0) {
      onNotify?.(
        'error',
        'Select both expected sentiment and at least one expected theme before locking.'
      );
      return;
    }
    setAnnotations((prev) => ({
      ...prev,
      [reviewId]: {
        ...current,
        locked: true,
        lockedAt: new Date().toISOString(),
      },
    }));
    onNotify?.('success', 'Ground truth locked. Saved Gemini prediction revealed for comparison.');
  };

  const handleLockAllReady = () => {
    const nowIso = new Date().toISOString();
    let newlyLocked = 0;
    setAnnotations((prev) => {
      const next = { ...prev };
      for (const r of sampledReviews) {
        const cur = next[r.id];
        if (
          cur &&
          !cur.locked &&
          cur.expectedSentiment &&
          cur.expectedThemes.length > 0
        ) {
          next[r.id] = { ...cur, locked: true, lockedAt: nowIso };
          newlyLocked++;
        }
      }
      return next;
    });
    if (newlyLocked > 0) {
      onNotify?.('success', `Locked ${newlyLocked} completed human annotation(s).`);
    } else {
      onNotify?.(
        'info',
        'No unlocked reviews have both expected sentiment and themes selected yet.'
      );
    }
  };

  const handleSetManualCheck = (
    reviewId: string,
    field: keyof Omit<LiveEvalManualAssessment, 'notes'>,
    value: ManualCheckValue
  ) => {
    const current = getOrInitAnnotation(reviewId);
    if (!current.locked) return;
    setAnnotations((prev) => ({
      ...prev,
      [reviewId]: {
        ...current,
        manualAssessment: {
          ...current.manualAssessment,
          [field]: value,
        },
      },
    }));
  };

  const handleSetManualNotes = (reviewId: string, notes: string) => {
    const current = getOrInitAnnotation(reviewId);
    if (!current.locked) return;
    setAnnotations((prev) => ({
      ...prev,
      [reviewId]: {
        ...current,
        manualAssessment: {
          ...current.manualAssessment,
          notes,
        },
      },
    }));
  };

  const handleExportLiveCsv = () => {
    if (sampledReviews.length === 0) {
      onNotify?.('error', 'No Live AI evaluation sample available to export.');
      return;
    }
    const csv = buildLiveEvaluationCsv(sampledReviews, annotations);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'verdicta_live_ai_evaluation.csv';
    link.click();
    URL.revokeObjectURL(url);
    onNotify?.(
      'success',
      `Exported Live AI evaluation (${liveReport.lockedCount}/${liveReport.totalSampled} locked cases).`
    );
  };

  const handleResetLiveAnnotations = () => {
    const freshIds = selectReproducibleLiveEvalSample(liveAiReviews, 25).map(
      (r) => r.id
    );
    setAnnotations({});
    setSavedSampleIds(freshIds);
    try {
      localStorage.removeItem(LIVE_EVAL_STORAGE_KEY);
    } catch {
      // Ignore removal error
    }
    onNotify?.(
      'info',
      'Reset Live AI evaluation annotations. Existing saved Gemini outputs and approval states were not altered.'
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#184D38]">Evaluation</h1>
          <p className="text-sm text-[#52695E] mt-1">
            Compare deterministic rule-based benchmark performance separately from blind human evaluation of saved Live Gemini AI outputs.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Evaluation mode"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-[#DCE8E0] shadow-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'live_ai_evaluation'}
            onClick={() => setMode('live_ai_evaluation')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              mode === 'live_ai_evaluation'
                ? 'bg-[#237A43] text-white'
                : 'text-[#42574D] hover:bg-[#F4F8F5]'
            }`}
          >
            Live AI Evaluation ({liveReport.lockedCount}/{liveReport.totalSampled})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'rule_based_benchmark'}
            onClick={() => setMode('rule_based_benchmark')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              mode === 'rule_based_benchmark'
                ? 'bg-[#237A43] text-white'
                : 'text-[#42574D] hover:bg-[#F4F8F5]'
            }`}
          >
            Rule-Based Benchmark (24 Synthetic)
          </button>
        </div>
      </div>

      {/* ================================================================== */}
      {/* MODE 1: LIVE AI EVALUATION (SAVED GEMINI OUTPUTS, ZERO API CALLS)  */}
      {/* ================================================================== */}
      {mode === 'live_ai_evaluation' && (
        <div className="space-y-6">
          {evalStorageError && (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] border border-[#F5C6C6] p-3.5 text-xs text-[#9B2C2C] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{evalStorageError}</span>
            </div>
          )}

          {/* Methodology & Completeness Notice */}
          <section className="rounded-2xl bg-[#FFFDF7] border border-[#F0E3B8] p-4 space-y-2 text-xs text-[#7C4A0E]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-[#B7791F]" />
                <div className="space-y-1">
                  <p className="font-bold">
                    Retrospective Evaluation of Saved Gemini AI Outputs ·{' '}
                    {liveReport.isComplete
                      ? `Completed Evaluation (${liveReport.lockedCount}/${liveReport.totalSampled} locked)`
                      : `Incomplete Evaluation (${liveReport.lockedCount}/${liveReport.totalSampled} annotated & locked)`}
                  </p>
                  <p>
                    This mode evaluates saved Gemini AI predictions from your imported dataset (available Live AI pool: <strong>{liveAiReviews.length}</strong> reviews; reproducible stratified sample: <strong>{sampledReviews.length}</strong> unique reviews across ratings and complexities). It is a <strong>retrospective evaluation of saved AI outputs, not an independent unseen holdout test dataset</strong>. Zero Gemini API calls are made here.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportLiveCsv}
                  disabled={sampledReviews.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#237A43] hover:bg-[#184D38] disabled:bg-[#B8CEC0] text-white font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Evaluation CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetLiveAnnotations}
                  disabled={sampledReviews.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D8C58E] bg-white hover:bg-[#FFF9E6] text-[#7C4A0E] font-semibold transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Annotations</span>
                </button>
              </div>
            </div>
          </section>

          {sampledReviews.length === 0 ? (
            <section className="rounded-2xl bg-white border border-[#E2ECE5] p-10 text-center space-y-2">
              <p className="text-base font-bold text-[#184D38]">
                No Saved Live Gemini AI Reviews Available Yet
              </p>
              <p className="text-sm text-[#52695E] max-w-xl mx-auto">
                Import a CSV and run Live Gemini AI analysis first. Once saved <code>live_ai</code> predictions exist in storage, up to 25 unique reviews will be reproducibly sampled here for blind human annotation.
              </p>
            </section>
          ) : (
            <>
              {/* Live AI Accuracy KPI Cards (Strictly from Locked Human Annotations) */}
              <section
                aria-label="Live AI retrospective accuracy metrics"
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
              >
                <div className="rounded-2xl bg-white border border-[#E2ECE5] p-5 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#EAF4ED] text-[#237A43] flex items-center justify-center shrink-0">
                      <Target className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#52695E]">
                        Gemini Sentiment Accuracy
                      </p>
                      <p className="text-2xl font-extrabold text-[#184D38] tabular-nums">
                        {liveReport.lockedCount === 0
                          ? '—'
                          : `${liveReport.sentimentAccuracy}%`}
                      </p>
                      <p className="text-xs text-[#5E756A] tabular-nums">
                        {liveReport.sentimentCorrectCount} / {liveReport.lockedCount} locked
                        {!liveReport.isComplete && ' (incomplete)'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white border border-[#E2ECE5] p-5 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#EAF4ED] text-[#237A43] flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#52695E]">
                        Gemini Theme Macro F1
                      </p>
                      <p className="text-2xl font-extrabold text-[#184D38] tabular-nums">
                        {liveReport.lockedCount === 0 ? '—' : `${liveReport.macroThemeF1}%`}
                      </p>
                      <p className="text-xs text-[#5E756A] tabular-nums">
                        {liveReport.lockedCount === 0
                          ? 'Lock annotations to score'
                          : `${liveReport.themeExactAccuracy}% exact theme match (${liveReport.avgCaseThemeF1}% case F1)`}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white border border-[#E2ECE5] p-5 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#EAF4ED] text-[#237A43] flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#52695E]">
                        Saved AI Guardrail Pass
                      </p>
                      <p className="text-2xl font-extrabold text-[#184D38] tabular-nums">
                        {liveReport.guardrailCheckedCount === 0
                          ? '—'
                          : `${liveReport.responseGuardrailPassRate}%`}
                      </p>
                      <p className="text-xs text-[#5E756A] tabular-nums">
                        {liveReport.guardrailPassCount} / {liveReport.guardrailCheckedCount} original AI replies
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white border border-[#E2ECE5] p-5 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#EAF4ED] text-[#237A43] flex items-center justify-center shrink-0">
                      <Lock className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#52695E]">
                        Evaluation Progress
                      </p>
                      <p className="text-2xl font-extrabold text-[#184D38] tabular-nums">
                        {liveReport.lockedCount} / {liveReport.totalSampled}
                      </p>
                      <p className="text-xs text-[#5E756A]">
                        {liveReport.isComplete
                          ? 'Complete sample locked'
                          : `${liveReport.unlockedCount} remaining blind review(s)`}
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Manual Response Quality Summary (when >= 1 locked) */}
              {liveReport.lockedCount > 0 && (
                <section className="rounded-2xl bg-white border border-[#E2ECE5] p-5 space-y-3">
                  <h2 className="text-sm font-bold text-[#184D38]">
                    Manual Response Quality Assessment Summary (Saved Original AI Replies)
                  </h2>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    {(
                      [
                        { key: 'relevance', label: 'Relevance' },
                        { key: 'politeness', label: 'Politeness' },
                        { key: 'factualGrounding', label: 'Factual Grounding' },
                        { key: 'noUnauthorisedPromises', label: 'No Unauthorised Promises' },
                      ] as const
                    ).map((item) => {
                      const s = liveReport.manualStats[item.key];
                      const assessed = s.pass + s.fail;
                      return (
                        <div
                          key={item.key}
                          className="rounded-xl bg-[#F8FBF9] border border-[#E2ECE5] p-3 space-y-1 tabular-nums"
                        >
                          <p className="font-bold text-[#184D38]">{item.label}</p>
                          <p className="text-[#237A43] font-semibold">
                            Pass: {s.pass} · Fail: {s.fail}
                          </p>
                          <p className="text-[11px] text-[#5E756A]">
                            Assessed: {assessed}/{liveReport.lockedCount} ({s.unset} pending)
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Per-Theme Chart & Error Analysis (Revealed ONLY for Locked Annotations) */}
              {liveReport.lockedCount > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <section className="lg:col-span-7 rounded-2xl bg-white border border-[#E2ECE5] p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
                    <h2 className="text-base font-bold text-[#184D38] mb-4">
                      Gemini Theme Classification Performance ({liveReport.lockedCount} Locked Cases)
                    </h2>
                    <div className="h-[290px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={liveReport.perThemeMetrics}
                          margin={{ top: 8, right: 16, left: 0, bottom: 28 }}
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
                          <YAxis
                            domain={[0, 100]}
                            tick={{ fill: '#52695E', fontSize: 12 }}
                            unit="%"
                          />
                          <Tooltip
                            contentStyle={{
                              borderRadius: '12px',
                              border: '1px solid #DCE8E0',
                              fontSize: '12px',
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '12px' }} />
                          <Bar
                            dataKey="precision"
                            name="Precision %"
                            fill="#237A43"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="recall"
                            name="Recall %"
                            fill="#64A87E"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="f1"
                            name="F1 %"
                            fill="#184D38"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </section>

                  <section className="lg:col-span-5 rounded-2xl bg-white border border-[#E2ECE5] p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)] space-y-4">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-[#B7791F]" />
                      <h2 className="text-base font-bold text-[#184D38]">
                        Live AI Error Analysis ({liveReport.errorBreakdown.length} Cases)
                      </h2>
                    </div>
                    <p className="text-xs text-[#52695E] leading-relaxed">
                      Locked evaluation cases where saved Gemini predictions or responses diverged from human ground truth or response checks:
                    </p>

                    {liveReport.errorBreakdown.length === 0 ? (
                      <div className="rounded-xl bg-[#EFF7F1] border border-[#CFE3D5] p-4 text-xs font-semibold text-[#184D38]">
                        No mismatches or response failures among the {liveReport.lockedCount} locked cases so far.
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[245px] overflow-y-auto verdicta-scroll pr-1">
                        {liveReport.errorBreakdown.map((err) => (
                          <div
                            key={err.reviewId}
                            className="rounded-xl bg-[#FFFDF7] border border-[#F0E3B8] p-3 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs font-bold">
                              <span className="text-[#184D38] shrink-0">
                                {err.originalReviewId ?? err.reviewId}
                              </span>
                              <span className="text-[#975A16] text-right">
                                {err.errorSummary}
                              </span>
                            </div>
                            <p className="text-xs text-[#25332D] italic line-clamp-2">
                              “{err.text}”
                            </p>
                            <p className="text-[11px] text-[#52695E]">
                              Sentiment: Expected <strong>{err.expectedSentiment}</strong> vs
                              Gemini <strong>{err.actualSentiment}</strong> · Theme F1:{' '}
                              {err.themeF1}%
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* Blind Human Annotation & Side-by-Side Comparison List */}
              <section className="rounded-2xl bg-white border border-[#E2ECE5] p-5 sm:p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#184D38]">
                      Blind Human Annotation &amp; Saved Output Comparison ({sampledReviews.length}{' '}
                      Sampled Reviews)
                    </h2>
                    <p className="text-xs text-[#52695E] mt-0.5">
                      Annotate expected sentiment and themes from the sanitised review text, rating, and ID only. Gemini predictions stay hidden until you lock ground truth.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className="inline-flex items-center gap-1 p-1 bg-[#F4F8F5] border border-[#DCE8E0] rounded-xl"
                      role="group"
                      aria-label="Filter sampled reviews"
                    >
                      {(
                        [
                          { id: 'all', label: `All (${sampledReviews.length})` },
                          {
                            id: 'unlocked',
                            label: `Needs Annotation (${liveReport.unlockedCount})`,
                          },
                          { id: 'locked', label: `Locked (${liveReport.lockedCount})` },
                          {
                            id: 'mismatches',
                            label: `Mismatches (${liveReport.errorBreakdown.length})`,
                          },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setLiveFilter(opt.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                            liveFilter === opt.id
                              ? 'bg-[#237A43] text-white'
                              : 'text-[#42574D] hover:text-[#184D38]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleLockAllReady}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CFE0D5] bg-white hover:bg-[#F4F8F5] text-xs font-semibold text-[#184D38] transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5 text-[#237A43]" />
                      <span>Lock All Completed</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  {filteredSampleReviews.map((review, idx) => {
                    const ann = getOrInitAnnotation(review.id);
                    const lockedResult = liveReport.results.find(
                      (r) => r.reviewId === review.id
                    );
                    const canLock =
                      !ann.locked &&
                      ann.expectedSentiment !== null &&
                      ann.expectedThemes.length > 0;

                    return (
                      <article
                        key={review.id}
                        className="rounded-2xl border border-[#E2ECE5] bg-[#FAFDFB] p-4 sm:p-5 space-y-4"
                      >
                        {/* Blind Metadata Header (ONLY ID, Rating, and Status) */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2ECE5]">
                          <div className="flex items-center gap-3">
                            <span className="font-mono-tabular text-xs font-bold text-[#184D38]">
                              #{idx + 1} · ID: {review.originalReviewId ?? review.id}
                            </span>
                            <StarRating rating={review.rating} />
                            <span className="text-xs font-semibold text-[#52695E] tabular-nums">
                              {review.rating}/5
                            </span>
                          </div>

                          {ann.locked ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E6F4EC] border border-[#B8DEC5] text-[11px] font-bold text-[#184D38]">
                              <Lock className="w-3 h-3" />
                              <span>Ground Truth Locked</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F8F5] border border-[#DCE8E0] text-[11px] font-bold text-[#52695E]">
                              <EyeOff className="w-3 h-3" />
                              <span>Gemini Predictions Hidden</span>
                            </span>
                          )}
                        </div>

                        {/* Sanitised Review Text */}
                        <blockquote className="rounded-xl bg-white border border-[#E2ECE5] p-3.5 text-sm text-[#25332D] leading-relaxed">
                          {review.text}
                        </blockquote>

                        {/* Human Annotation Controls */}
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                          <div className="lg:col-span-4 space-y-2">
                            <p className="text-xs font-bold text-[#184D38]">
                              Expected Sentiment (Human Label)
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {SENTIMENTS.map((sent) => {
                                const active = ann.expectedSentiment === sent;
                                return (
                                  <button
                                    key={sent}
                                    type="button"
                                    disabled={ann.locked}
                                    onClick={() =>
                                      handleSetExpectedSentiment(review.id, sent)
                                    }
                                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                                      active
                                        ? 'bg-[#237A43] border-[#237A43] text-white'
                                        : 'bg-white border-[#CFE0D5] text-[#42574D] hover:bg-[#F4F8F5]'
                                    } disabled:opacity-75`}
                                  >
                                    {sent}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="lg:col-span-8 space-y-2">
                            <p className="text-xs font-bold text-[#184D38]">
                              Expected Themes (Select 1 or more from taxonomy)
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {ALL_THEMES.map((theme) => {
                                const checked = ann.expectedThemes.includes(theme);
                                return (
                                  <label
                                    key={theme}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer select-none ${
                                      checked
                                        ? 'bg-[#EFF7F1] border-[#237A43] text-[#184D38] font-semibold'
                                        : 'bg-white border-[#DCE8E0] text-[#42574D]'
                                    } ${ann.locked ? 'opacity-80 cursor-default' : ''}`}
                                  >
                                    <input
                                      type="checkbox"
                                      disabled={ann.locked}
                                      checked={checked}
                                      onChange={() =>
                                        handleToggleExpectedTheme(review.id, theme)
                                      }
                                      className="accent-[#237A43]"
                                    />
                                    <span>{theme}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {!ann.locked ? (
                          <div className="flex items-center justify-end pt-2 border-t border-[#EEF4F0]">
                            <button
                              type="button"
                              disabled={!canLock}
                              onClick={() => handleLockAnnotation(review.id)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#237A43] hover:bg-[#184D38] disabled:bg-[#B8CEC0] disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              <span>Lock Ground Truth &amp; Reveal Saved Gemini Output</span>
                            </button>
                          </div>
                        ) : (
                          lockedResult && (
                            <div className="rounded-xl bg-white border border-[#CFE3D5] p-4 space-y-4">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                                <div className="space-y-1">
                                  <p className="font-bold text-[#184D38]">
                                    Sentiment Comparison
                                  </p>
                                  <p>
                                    Expected: <strong>{lockedResult.expectedSentiment}</strong>{' '}
                                    → Saved Gemini:{' '}
                                    <strong
                                      className={
                                        lockedResult.sentimentCorrect
                                          ? 'text-[#237A43]'
                                          : 'text-[#C83E3E]'
                                      }
                                    >
                                      {lockedResult.actualSentiment}
                                    </strong>{' '}
                                    ({lockedResult.sentimentCorrect ? 'Match' : 'Mismatch'})
                                  </p>
                                </div>

                                <div className="space-y-1">
                                  <p className="font-bold text-[#184D38]">
                                    Theme Comparison (F1: {lockedResult.themeF1}% ·{' '}
                                    {lockedResult.themeExactMatch
                                      ? 'Exact Set Match'
                                      : 'Partial / Divergent'}
                                    )
                                  </p>
                                  <p className="text-[#42574D]">
                                    <strong>Expected:</strong>{' '}
                                    {lockedResult.expectedThemes.join(', ')}
                                  </p>
                                  <p className="text-[#42574D]">
                                    <strong>Saved Gemini:</strong>{' '}
                                    {lockedResult.actualThemes.join(', ')}
                                  </p>
                                </div>
                              </div>

                              {/* Saved Original AI-Generated Response & Guardrail Check */}
                              <div className="rounded-xl bg-[#F4F9F5] border border-[#D8E9DD] p-3.5 space-y-2 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="font-bold text-[#184D38]">
                                    Saved Original Gemini Draft Response
                                  </p>
                                  <span
                                    className={`font-bold ${
                                      lockedResult.responsePassesGuardrails
                                        ? 'text-[#237A43]'
                                        : 'text-[#C83E3E]'
                                    }`}
                                  >
                                    Automated Guardrail:{' '}
                                    {lockedResult.responsePassesGuardrails ? 'Pass' : 'Fail'} (
                                    {lockedResult.guardrailNote})
                                  </span>
                                </div>
                                <p className="text-[#25332D] leading-relaxed">
                                  {lockedResult.hasOriginalAiResponse
                                    ? lockedResult.originalAiResponse
                                    : 'Original saved AI response unavailable for this record.'}
                                </p>
                              </div>

                              {/* Manual Response Quality Assessment */}
                              <div className="space-y-2.5 text-xs">
                                <p className="font-bold text-[#184D38]">
                                  Manual Response Quality Assessment
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                  {(
                                    [
                                      { key: 'relevance', label: 'Relevance' },
                                      { key: 'politeness', label: 'Politeness' },
                                      {
                                        key: 'factualGrounding',
                                        label: 'Factual Grounding',
                                      },
                                      {
                                        key: 'noUnauthorisedPromises',
                                        label: 'No Unauthorised Promises',
                                      },
                                    ] as const
                                  ).map((check) => {
                                    const val = ann.manualAssessment[check.key];
                                    return (
                                      <div
                                        key={check.key}
                                        className="rounded-lg bg-[#F8FBF9] border border-[#E2ECE5] p-2.5 space-y-1.5"
                                      >
                                        <p className="font-semibold text-[#25332D]">
                                          {check.label}
                                        </p>
                                        <div className="flex gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleSetManualCheck(
                                                review.id,
                                                check.key,
                                                'pass'
                                              )
                                            }
                                            className={`flex-1 py-1 rounded border text-[11px] font-bold ${
                                              val === 'pass'
                                                ? 'bg-[#237A43] border-[#237A43] text-white'
                                                : 'bg-white border-[#CFE0D5] text-[#42574D]'
                                            }`}
                                          >
                                            Pass
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleSetManualCheck(
                                                review.id,
                                                check.key,
                                                'fail'
                                              )
                                            }
                                            className={`flex-1 py-1 rounded border text-[11px] font-bold ${
                                              val === 'fail'
                                                ? 'bg-[#C83E3E] border-[#C83E3E] text-white'
                                                : 'bg-white border-[#F2CACA] text-[#9B2C2C]'
                                            }`}
                                          >
                                            Fail
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>

                                <input
                                  type="text"
                                  value={ann.manualAssessment.notes ?? ''}
                                  onChange={(e) =>
                                    handleSetManualNotes(review.id, e.target.value)
                                  }
                                  placeholder="Optional evaluator note on AI response or error cause..."
                                  className="w-full rounded-lg border border-[#CFE0D5] bg-white px-3 py-1.5 text-xs text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
                                />
                              </div>
                            </div>
                          )
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>

              {/* Locked Cases Expected vs Actual Table */}
              {liveReport.lockedCount > 0 && (
                <section className="rounded-2xl bg-white border border-[#E2ECE5] p-5 sm:p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)] space-y-3">
                  <h2 className="text-base font-bold text-[#184D38]">
                    Locked Results Summary Table ({liveReport.lockedCount} /{' '}
                    {liveReport.totalSampled})
                  </h2>
                  <div className="overflow-x-auto rounded-xl border border-[#E2ECE5]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F4F8F5] text-[#42574D] font-bold border-b border-[#E2ECE5]">
                          <th className="py-2.5 px-3">Review ID</th>
                          <th className="py-2.5 px-3">Rating</th>
                          <th className="py-2.5 px-3">Expected vs Saved Gemini Sentiment</th>
                          <th className="py-2.5 px-3">Expected vs Saved Gemini Themes</th>
                          <th className="py-2.5 px-3">Theme F1</th>
                          <th className="py-2.5 px-3">Guardrail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF4F0]">
                        {liveReport.results.map((tc) => (
                          <tr key={tc.reviewId} className="hover:bg-[#F9FCFA] align-top">
                            <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#184D38] whitespace-nowrap">
                              {tc.originalReviewId ?? tc.reviewId}
                            </td>
                            <td className="py-2.5 px-3 tabular-nums">{tc.rating}/5</td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {tc.expectedSentiment} →{' '}
                              <strong
                                className={
                                  tc.sentimentCorrect
                                    ? 'text-[#237A43]'
                                    : 'text-[#C83E3E]'
                                }
                              >
                                {tc.actualSentiment}
                              </strong>
                            </td>
                            <td className="py-2.5 px-3 max-w-xs">
                              <div>
                                <span className="font-semibold text-[#184D38]">Exp:</span>{' '}
                                {tc.expectedThemes.join(', ')}
                              </div>
                              <div>
                                <span className="font-semibold text-[#52695E]">Act:</span>{' '}
                                {tc.actualThemes.join(', ')}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#184D38]">
                              {tc.themeF1}%
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`font-semibold ${
                                  tc.responsePassesGuardrails
                                    ? 'text-[#237A43]'
                                    : 'text-[#C83E3E]'
                                }`}
                              >
                                {tc.responsePassesGuardrails ? 'Pass' : 'Fail'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* MODE 2: RULE-BASED BENCHMARK (24 SYNTHETIC CASES)                  */}
      {/* ================================================================== */}
      {mode === 'rule_based_benchmark' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-[#F4F8F5] border border-[#DCE8E0] p-4 text-xs text-[#25332D] flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#237A43] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#184D38]">
                Rule-Based Benchmark (24 Synthetic Cases) — Local Deterministic Classifiers Only
              </p>
              <p className="mt-0.5 text-[#42574D]">
                Prediction Source: <code>{ruleReport.predictionSource}</code>. These metrics verify local heuristic/template logic and do <strong>not</strong> measure Live Gemini AI accuracy. Switch to <strong>Live AI Evaluation</strong> above to evaluate saved Gemini outputs.
              </p>
            </div>
          </section>

          {/* Four Rule-Based Benchmark KPI Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white border border-[#E2ECE5] p-5 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EAF4ED] text-[#237A43] flex items-center justify-center shrink-0">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#52695E]">
                    Rule-Based Sentiment Accuracy
                  </p>
                  <p className="text-2xl font-extrabold text-[#184D38] tabular-nums">
                    {ruleReport.sentimentAccuracy}%
                  </p>
                  <p className="text-xs text-[#5E756A] tabular-nums">
                    {ruleReport.sentimentCorrectCount} / {ruleReport.totalCases} synthetic cases
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E2ECE5] p-5 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EAF4ED] text-[#237A43] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#52695E]">
                    Rule-Based Theme F1
                  </p>
                  <p className="text-2xl font-extrabold text-[#184D38] tabular-nums">
                    {ruleReport.avgThemeF1}%
                  </p>
                  <p className="text-xs text-[#5E756A] tabular-nums">
                    {ruleReport.themeExactAccuracy}% exact theme set match
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E2ECE5] p-5 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EAF4ED] text-[#237A43] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#52695E]">
                    Template Guardrail Pass
                  </p>
                  <p className="text-2xl font-extrabold text-[#184D38] tabular-nums">
                    {ruleReport.responseQualityScore}%
                  </p>
                  <p className="text-xs text-[#5E756A]">Local template responses</p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E2ECE5] p-5 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EAF4ED] text-[#237A43] flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#52695E]">
                    Synthetic Benchmark Scope
                  </p>
                  <p className="text-2xl font-extrabold text-[#184D38] tabular-nums">
                    {ruleReport.totalCases} Cases
                  </p>
                  <p className="text-xs text-[#5E756A]">Local heuristic verification</p>
                </div>
              </div>
            </div>
          </section>

          {/* Theme Classification Performance Chart + Error Analysis */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 rounded-2xl bg-white border border-[#E2ECE5] p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
              <h2 className="text-base font-bold text-[#184D38] mb-4">
                Rule-Based Theme Classification Performance (Precision, Recall &amp; F1)
              </h2>
              <div className="h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={ruleReport.perThemeMetrics}
                    margin={{ top: 8, right: 16, left: 0, bottom: 28 }}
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
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fill: '#52695E', fontSize: 12 }}
                      unit="%"
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #DCE8E0',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="precision"
                      name="Precision %"
                      fill="#237A43"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="recall"
                      name="Recall %"
                      fill="#64A87E"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar dataKey="f1" name="F1 %" fill="#184D38" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Error Analysis */}
            <section className="lg:col-span-5 rounded-2xl bg-white border border-[#E2ECE5] p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)] space-y-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-[#B7791F]" />
                <h2 className="text-base font-bold text-[#184D38]">
                  Rule-Based Error Analysis ({ruleReport.errorBreakdown.length} Cases)
                </h2>
              </div>
              <p className="text-xs text-[#52695E] leading-relaxed">
                Inspection of synthetic benchmark test cases where rule-based sentiment or theme set diverged from ground truth:
              </p>

              <div className="space-y-2.5 max-h-[245px] overflow-y-auto verdicta-scroll pr-1">
                {ruleReport.errorBreakdown.map((err) => (
                  <div
                    key={err.id}
                    className="rounded-xl bg-[#FFFDF7] border border-[#F0E3B8] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                      <span className="text-[#184D38] shrink-0">{err.id}</span>
                      <span className="text-[#975A16] text-right">{err.errorCategory}</span>
                    </div>
                    <p className="text-xs text-[#25332D] italic">“{err.text}”</p>
                    <p className="text-[11px] text-[#52695E]">
                      Sentiment: Expected <strong>{err.expectedSentiment}</strong> vs Actual{' '}
                      <strong>{err.actualSentiment}</strong> · Theme F1: {err.themeF1}%
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Benchmark Test Cases Table (Desktop) & Cards (Mobile) */}
          <section className="rounded-2xl bg-white border border-[#E2ECE5] p-5 sm:p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#184D38]">
                Rule-Based Benchmark Test Cases ({filteredRuleCases.length})
              </h2>

              <div
                className="inline-flex items-center gap-1 p-1 bg-[#F4F8F5] border border-[#DCE8E0] rounded-xl"
                role="group"
                aria-label="Filter test cases"
              >
                {(
                  [
                    { id: 'all', label: 'All Cases' },
                    { id: 'correct', label: 'Exact Match' },
                    { id: 'incorrect', label: 'Mismatches' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCaseFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      caseFilter === opt.id
                        ? 'bg-[#237A43] text-white'
                        : 'text-[#42574D] hover:text-[#184D38]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="md:hidden space-y-3">
              {filteredRuleCases.map((tc) => (
                <div
                  key={tc.id}
                  className="rounded-xl border border-[#E2ECE5] bg-[#F8FBF9] p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular font-bold text-[#184D38]">
                      {tc.id} ({tc.rating}/5)
                    </span>
                    <span className="font-bold text-[#237A43]">Theme F1: {tc.themeF1}%</span>
                  </div>
                  <p className="text-[#25332D] leading-relaxed">{tc.text}</p>
                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#E2ECE5]">
                    <span>
                      {tc.expectedSentiment} →{' '}
                      <strong
                        className={tc.sentimentCorrect ? 'text-[#237A43]' : 'text-[#C83E3E]'}
                      >
                        {tc.actualSentiment}
                      </strong>
                    </span>
                    <span
                      className={
                        tc.responsePassesGuardrails
                          ? 'font-semibold text-[#237A43]'
                          : 'font-semibold text-[#C83E3E]'
                      }
                    >
                      Guardrail: {tc.responsePassesGuardrails ? 'Pass' : 'Fail'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto rounded-xl border border-[#E2ECE5]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F4F8F5] text-[#42574D] font-bold border-b border-[#E2ECE5]">
                    <th className="py-2.5 px-3">Case</th>
                    <th className="py-2.5 px-3">Review Input</th>
                    <th className="py-2.5 px-3">Expected vs Actual Sentiment</th>
                    <th className="py-2.5 px-3">Expected vs Actual Themes</th>
                    <th className="py-2.5 px-3">Theme F1</th>
                    <th className="py-2.5 px-3">Guardrail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF4F0]">
                  {filteredRuleCases.map((tc) => (
                    <tr key={tc.id} className="hover:bg-[#F9FCFA] align-top">
                      <td className="py-3 px-3 font-mono-tabular font-bold text-[#184D38] whitespace-nowrap">
                        {tc.id} ({tc.rating}/5)
                      </td>
                      <td className="py-3 px-3 text-[#25332D] max-w-xs">{tc.text}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {tc.sentimentCorrect ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#237A43] shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-[#C83E3E] shrink-0" />
                          )}
                          <span>
                            {tc.expectedSentiment} →{' '}
                            <strong
                              className={
                                tc.sentimentCorrect ? 'text-[#237A43]' : 'text-[#C83E3E]'
                              }
                            >
                              {tc.actualSentiment}
                            </strong>
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[#42574D] max-w-xs">
                        <div>
                          <span className="font-semibold text-[#184D38]">Exp:</span>{' '}
                          {tc.expectedThemes.join(', ')}
                        </div>
                        <div>
                          <span className="font-semibold text-[#52695E]">Act:</span>{' '}
                          {tc.actualThemes.join(', ')}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono-tabular font-bold text-[#184D38]">
                        {tc.themeF1}%
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {tc.responsePassesGuardrails ? (
                          <span className="font-semibold text-[#237A43]">Pass</span>
                        ) : (
                          <span className="font-semibold text-[#C83E3E]">Fail</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================== */}
      {/* SEPARATE HUMAN APPROVAL WORKFLOW STATISTICS                        */}
      {/* ================================================================== */}
      <section className="rounded-2xl bg-white border border-[#E2ECE5] p-5 shadow-[0_2px_10px_rgba(24,77,56,0.03)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#237A43]" />
            <h2 className="text-sm font-bold text-[#184D38]">
              Human Approval Workflow Operations (Separate from AI Accuracy)
            </h2>
          </div>
          <span className="text-xs text-[#52695E]">
            Queue decisions across all {reviews.length} active reviews
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs tabular-nums">
          <div className="rounded-xl bg-[#F8FBF9] border border-[#E2ECE5] p-3">
            <p className="text-[#52695E] font-medium">Approval Rate</p>
            <p className="text-lg font-extrabold text-[#184D38]">
              {approvalStats.humanApprovalRate}%
            </p>
          </div>
          <div className="rounded-xl bg-[#EFF7F1] border border-[#CFE3D5] p-3">
            <p className="text-[#184D38] font-medium">Approved</p>
            <p className="text-lg font-extrabold text-[#237A43]">{approvalStats.approved}</p>
          </div>
          <div className="rounded-xl bg-[#FDECEC] border border-[#F5C6C6] p-3">
            <p className="text-[#9B2C2C] font-medium">Rejected</p>
            <p className="text-lg font-extrabold text-[#C83E3E]">{approvalStats.rejected}</p>
          </div>
          <div className="rounded-xl bg-[#FEF6DF] border border-[#F3E2B3] p-3">
            <p className="text-[#975A16] font-medium">Pending Review</p>
            <p className="text-lg font-extrabold text-[#975A16]">{approvalStats.pending}</p>
          </div>
          <div className="rounded-xl bg-[#F8FBF9] border border-[#E2ECE5] p-3">
            <p className="text-[#52695E] font-medium">Edited Before Approval</p>
            <p className="text-lg font-extrabold text-[#184D38]">
              {approvalStats.editedBeforeApproval}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
