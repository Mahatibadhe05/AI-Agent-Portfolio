import { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Download,
  Play,
  Plus,
  Search,
  Target,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  EvaluationCategory,
  EvaluationStatus,
  EvaluationSummary,
  EvaluationTestCase,
} from '../types';
import {
  EVALUATION_CATEGORY_LABELS,
  formatDocumentDisplayName,
  serializeEvaluationsToCsv,
} from '../utils/formatters';
import { isBackendConfigured } from '../services/apiClient';
import { MetricCard } from '../components/MetricCard';
import { EvaluationCharts } from '../components/EvaluationCharts';
import { EvaluationTable } from '../components/EvaluationTable';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { ConfirmationModal } from '../components/ConfirmationModal';

interface EvaluationsPageProps {
  testCases: EvaluationTestCase[];
  summary: EvaluationSummary;
  isRunning: boolean;
  runError: string | null;
  onClearRunError: () => void;
  onAddTestCase: (input: {
    question: string;
    category: EvaluationCategory;
    expectedAnswer: string;
    expectedSources: string[];
  }) => void;
  onDeleteTestCase: (id: string) => void;
  onReviewTestCase: (
    id: string,
    patch: {
      status?: EvaluationStatus;
      reviewerNotes?: string | null;
      failureReason?: string | null;
    }
  ) => void;
  onRunEvaluation: () => void;
}

const CATEGORIES: EvaluationCategory[] = [
  'answer_correctness',
  'document_grounding',
  'citation_validity',
  'refusal_behaviour',
  'out_of_scope',
];

export function EvaluationsPage({
  testCases,
  summary,
  isRunning,
  runError,
  onClearRunError,
  onAddTestCase,
  onDeleteTestCase,
  onReviewTestCase,
  onRunEvaluation,
}: EvaluationsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | EvaluationCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EvaluationStatus>('ALL');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [selectedTestCase, setSelectedTestCase] = useState<EvaluationTestCase | null>(null);
  const [deletingTestCase, setDeletingTestCase] = useState<EvaluationTestCase | null>(null);
  const [reviewStatusDraft, setReviewStatusDraft] = useState<EvaluationStatus>('pending');
  const [reviewNotesDraft, setReviewNotesDraft] = useState('');

  // Add Test Case form state
  const [question, setQuestion] = useState('');
  const [category, setCategory] = useState<EvaluationCategory>('answer_correctness');
  const [expectedAnswer, setExpectedAnswer] = useState('');
  const [expectedSourcesInput, setExpectedSourcesInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const filteredTestCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return testCases.filter((tc) => {
      const matchesCat = categoryFilter === 'ALL' || tc.category === categoryFilter;
      const matchesStatus = statusFilter === 'ALL' || tc.status === statusFilter;
      const matchesSearch =
        !q ||
        tc.testCode.toLowerCase().includes(q) ||
        tc.question.toLowerCase().includes(q) ||
        tc.expectedAnswer.toLowerCase().includes(q);
      return matchesCat && matchesStatus && matchesSearch;
    });
  }, [testCases, searchQuery, categoryFilter, statusFilter]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || !expectedAnswer.trim()) {
      setFormError('Both Question and Expected Answer are required.');
      return;
    }
    const sources = expectedSourcesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    onAddTestCase({
      question: question.trim(),
      category,
      expectedAnswer: expectedAnswer.trim(),
      expectedSources: sources,
    });

    setQuestion('');
    setExpectedAnswer('');
    setExpectedSourcesInput('');
    setCategory('answer_correctness');
    setFormError(null);
    setAddModalOpen(false);
  };

  const handleExportCsv = () => {
    if (testCases.length === 0) return;
    const csv = serializeEvaluationsToCsv(testCases);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `querya-evaluations-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-6">
        {/* Header & Action Buttons */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#171526] dark:text-[#F5F3FA]">
              AI Evaluations
            </h2>
            <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
              Benchmark answer correctness, grounding, citation validity, and refusal discipline (seeded metrics reflect the original historical 30-case run).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setAddModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E3EF] bg-white px-3.5 py-2 text-xs font-semibold text-[#171526] transition-colors hover:border-[#7C3AED]/40 hover:text-[#7C3AED] whitespace-nowrap dark:border-[#2A263A] dark:bg-[#151320] dark:text-[#F3F1FA] dark:hover:text-[#C4B5FD]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Test Case</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={testCases.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E3EF] bg-white px-3.5 py-2 text-xs font-semibold text-[#171526] transition-colors hover:border-[#7C3AED]/40 hover:text-[#7C3AED] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap dark:border-[#2A263A] dark:bg-[#151320] dark:text-[#F3F1FA]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Results</span>
            </button>

            <button
              type="button"
              onClick={onRunEvaluation}
              disabled={isRunning}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#6D28D9] disabled:opacity-60 whitespace-nowrap dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{isRunning ? 'Running...' : 'Run Evaluation'}</span>
            </button>
          </div>
        </div>

        {/* Run Error / Backend Integration Required Notice */}
        {runError && (
          <ErrorState
            title={
              isBackendConfigured()
                ? 'Evaluation run failed'
                : 'Evaluation runner requires backend integration'
            }
            message={runError}
            endpoint="POST /api/evaluations/run"
            onRetry={onClearRunError}
            retryLabel="Dismiss"
          />
        )}

        {/* 4 Metric Cards */}
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <MetricCard
            label="Total test cases"
            value={summary.total}
            helperText={
              summary.apiErrors && summary.apiErrors > 0
                ? `${summary.notRun ?? 0} not run · ${summary.apiErrors} API error(s)`
                : summary.pending > 0
                  ? `${summary.pending} not run`
                  : 'All cases executed'
            }
            icon={ClipboardList}
          />
          <MetricCard
            label="Passed tests"
            value={summary.passed}
            helperText={summary.evaluatedCount === 0 ? 'Not evaluated yet' : 'Passed automated checks'}
            icon={CheckCircle2}
            tone="success"
          />
          <MetricCard
            label="Failed tests"
            value={summary.failed}
            helperText={summary.evaluatedCount === 0 ? 'Not evaluated yet' : 'Requires review'}
            icon={XCircle}
            tone="danger"
          />
          <MetricCard
            label="Overall accuracy"
            value={summary.accuracyPercent !== null ? `${summary.accuracyPercent}%` : '—'}
            helperText={
              summary.evaluatedCount === 0
                ? 'Not evaluated yet'
                : `Across ${summary.evaluatedCount} executed tests`
            }
            icon={Target}
            tone="accent"
          />
        </div>

        {/* Visualization Charts */}
        <EvaluationCharts testCases={testCases} summary={summary} />

        {/* Search & Filters */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Test ID, question, or expected answer..."
              aria-label="Search evaluation test cases"
              className="w-full rounded-xl border border-[#E7E3EF] bg-white py-2 pr-3.5 pl-10 text-sm text-[#171526] placeholder:text-[#9CA3AF] focus:border-[#7C3AED] focus:outline-none dark:border-[#2A263A] dark:bg-[#151320] dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by evaluation category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'ALL' | EvaluationCategory)
              }
              className="rounded-xl border border-[#E7E3EF] bg-white px-3 py-2 text-xs font-medium text-[#171526] focus:border-[#7C3AED] focus:outline-none dark:border-[#2A263A] dark:bg-[#151320] dark:text-[#F3F1FA]"
            >
              <option value="ALL">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {EVALUATION_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by evaluation status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | EvaluationStatus)
              }
              className="rounded-xl border border-[#E7E3EF] bg-white px-3 py-2 text-xs font-medium text-[#171526] focus:border-[#7C3AED] focus:outline-none dark:border-[#2A263A] dark:bg-[#151320] dark:text-[#F3F1FA]"
            >
              <option value="ALL">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="passed">Passed</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>

        {/* Evaluation Table or Empty State */}
        {testCases.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E3EF] bg-white dark:border-[#272336] dark:bg-[#151320]">
            <EmptyState
              icon={BarChart3}
              title="No evaluations yet"
              description="Add structured evaluation test cases covering campus policies, citations, and out-of-scope refusals. Real pass/fail accuracy will populate once the RAG evaluation backend runs."
              action={
                <button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#6D28D9]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add First Test Case</span>
                </button>
              }
            />
          </div>
        ) : filteredTestCases.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E3EF] bg-white dark:border-[#272336] dark:bg-[#151320]">
            <EmptyState
              icon={Search}
              title="No test cases match your filters"
              description="Clear search or filter options to see all test cases."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategoryFilter('ALL');
                    setStatusFilter('ALL');
                  }}
                  className="rounded-xl border border-[#E7E3EF] bg-white px-4 py-2 text-xs font-medium text-[#322E46] hover:bg-[#F5F3FA] dark:border-[#2A263A] dark:bg-[#191625] dark:text-[#E5E1F2]"
                >
                  Reset Filters
                </button>
              }
            />
          </div>
        ) : (
          <EvaluationTable
            testCases={filteredTestCases}
            onSelectTestCase={(tc) => {
              setSelectedTestCase(tc);
              setReviewStatusDraft(tc.status);
              setReviewNotesDraft(tc.reviewerNotes ?? '');
            }}
          />
        )}
      </div>

      {/* Add Test Case Modal */}
      {addModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-test-case-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={() => setAddModalOpen(false)}
            className="fixed inset-0 bg-[#171526]/40 backdrop-blur-[2px] dark:bg-black/60"
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-[#E7E3EF] bg-white p-6 shadow-xl dark:border-[#2A263A] dark:bg-[#171422]">
            <div className="flex items-center justify-between">
              <h3
                id="add-test-case-title"
                className="text-base font-semibold text-[#171526] dark:text-[#F5F3FA]"
              >
                Add Evaluation Test Case
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F5F3FA] dark:hover:bg-[#231F33]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              {formError && (
                <p className="rounded-xl border border-[#DC2626]/25 bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B] dark:bg-[#261419] dark:text-[#FCA5A5]">
                  {formError}
                </p>
              )}

              <div>
                <label
                  htmlFor="eval-question"
                  className="block text-xs font-medium text-[#322E46] dark:text-[#CFCBE0]"
                >
                  Test Question
                </label>
                <input
                  id="eval-question"
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="e.g., What are the minimum attendance requirements for semester exams?"
                  className="mt-1.5 w-full rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] px-3.5 py-2 text-sm text-[#171526] focus:border-[#7C3AED] focus:outline-none dark:border-[#2A263A] dark:bg-[#110F19] dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="eval-category"
                  className="block text-xs font-medium text-[#322E46] dark:text-[#CFCBE0]"
                >
                  Evaluation Category
                </label>
                <select
                  id="eval-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EvaluationCategory)}
                  className="mt-1.5 w-full rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] px-3.5 py-2 text-sm text-[#171526] focus:border-[#7C3AED] focus:outline-none dark:border-[#2A263A] dark:bg-[#110F19] dark:text-white"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {EVALUATION_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="eval-expected-answer"
                  className="block text-xs font-medium text-[#322E46] dark:text-[#CFCBE0]"
                >
                  Expected Grounded Answer (or Refusal)
                </label>
                <textarea
                  id="eval-expected-answer"
                  rows={3}
                  value={expectedAnswer}
                  onChange={(e) => setExpectedAnswer(e.target.value)}
                  placeholder="Enter the reference answer verified from KJSIT documents..."
                  className="mt-1.5 w-full resize-none rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] px-3.5 py-2 text-sm text-[#171526] focus:border-[#7C3AED] focus:outline-none dark:border-[#2A263A] dark:bg-[#110F19] dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="eval-sources"
                  className="block text-xs font-medium text-[#322E46] dark:text-[#CFCBE0]"
                >
                  Expected Source Documents (comma-separated, optional)
                </label>
                <input
                  id="eval-sources"
                  type="text"
                  value={expectedSourcesInput}
                  onChange={(e) => setExpectedSourcesInput(e.target.value)}
                  placeholder="e.g., Academic_Regulations.pdf, Exam_Circular_2026.pdf"
                  className="mt-1.5 w-full rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] px-3.5 py-2 text-sm text-[#171526] focus:border-[#7C3AED] focus:outline-none dark:border-[#2A263A] dark:bg-[#110F19] dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-xl border border-[#E7E3EF] bg-white px-4 py-2 text-xs font-semibold text-[#322E46] hover:bg-[#F5F3FA] dark:border-[#2A263A] dark:bg-[#1E1A2D] dark:text-[#E5E1F2]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                >
                  Save Test Case
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detailed Test Result Modal */}
      {selectedTestCase && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-test-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={() => setSelectedTestCase(null)}
            className="fixed inset-0 bg-[#171526]/40 backdrop-blur-[2px] dark:bg-black/60"
          />
          <div className="relative z-10 max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E7E3EF] bg-white p-6 shadow-xl dark:border-[#2A263A] dark:bg-[#171422]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                  {selectedTestCase.testCode} ·{' '}
                  {EVALUATION_CATEGORY_LABELS[selectedTestCase.category]} · Automated status:{' '}
                  <span className="uppercase">
                    {selectedTestCase.executionState === 'api_error'
                      ? 'API Error'
                      : selectedTestCase.status}
                  </span>
                </p>
                <h3
                  id="detail-test-title"
                  className="mt-1 text-base font-semibold text-[#171526] dark:text-[#F5F3FA]"
                >
                  {selectedTestCase.question}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTestCase(null)}
                aria-label="Close test details"
                className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F5F3FA] dark:hover:bg-[#231F33]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] p-4 dark:border-[#2A263A] dark:bg-[#110F19]">
                <p className="text-xs font-semibold text-[#524E66] dark:text-[#A8A3BD]">
                  Expected Answer
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#171526] dark:text-[#EFEBF8]">
                  {selectedTestCase.expectedAnswer}
                </p>
              </div>
              <div className="rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] p-4 dark:border-[#2A263A] dark:bg-[#110F19]">
                <p className="text-xs font-semibold text-[#524E66] dark:text-[#A8A3BD]">
                  Actual Model Answer
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                  {selectedTestCase.actualAnswer ??
                    'Not evaluated yet — run this suite once the RAG evaluation backend is connected.'}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div>
                <p className="font-semibold text-[#524E66] dark:text-[#A8A3BD]">
                  Expected Sources
                </p>
                <p className="mt-1 text-[#171526] dark:text-[#E5E1F2]">
                  {selectedTestCase.expectedSources.length > 0
                    ? selectedTestCase.expectedSources
                        .map(formatDocumentDisplayName)
                        .join(', ')
                    : 'None specified'}
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#524E66] dark:text-[#A8A3BD]">
                  Actual Retrieved Sources
                </p>
                <p className="mt-1 text-[#6B7280] dark:text-[#9CA3AF]">
                  {selectedTestCase.actualSources.length > 0
                    ? selectedTestCase.actualSources
                        .map(formatDocumentDisplayName)
                        .join(', ')
                    : 'Not evaluated yet'}
                </p>
              </div>
            </div>

            {selectedTestCase.failureReason && (
              <div className="mt-4 rounded-xl border border-[#DC2626]/25 bg-[#FEF2F2] p-3 text-xs text-[#991B1B] dark:bg-[#261419] dark:text-[#FCA5A5]">
                <strong>Failure / API reason:</strong> {selectedTestCase.failureReason}
              </div>
            )}

            {/* Human Reviewer Override & Notes */}
            <div className="mt-4 rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] p-3.5 dark:border-[#2A263A] dark:bg-[#110F19]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#524E66] dark:text-[#A8A3BD]">
                  Human Reviewer Judgment (separate from automated benchmark)
                </p>
                {selectedTestCase.manualOverride && (
                  <span className="font-mono text-[10px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                    Manual override saved
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <select
                  aria-label="Reviewer status"
                  value={reviewStatusDraft}
                  onChange={(e) => setReviewStatusDraft(e.target.value as EvaluationStatus)}
                  className="rounded-lg border border-[#E7E3EF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#171526] focus:border-[#7C3AED] focus:outline-none dark:border-[#2A263A] dark:bg-[#171422] dark:text-[#F3F1FA]"
                >
                  <option value="pending">Not Run / Pending</option>
                  <option value="passed">Passed</option>
                  <option value="failed">Failed</option>
                </select>
                <input
                  type="text"
                  value={reviewNotesDraft}
                  onChange={(e) => setReviewNotesDraft(e.target.value)}
                  placeholder="Add reviewer notes or correction rationale..."
                  aria-label="Reviewer notes"
                  className="flex-1 rounded-lg border border-[#E7E3EF] bg-white px-3 py-1.5 text-xs text-[#171526] focus:border-[#7C3AED] focus:outline-none dark:border-[#2A263A] dark:bg-[#171422] dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    onReviewTestCase(selectedTestCase.id, {
                      status: reviewStatusDraft,
                      reviewerNotes: reviewNotesDraft.trim() || null,
                    });
                    setSelectedTestCase({
                      ...selectedTestCase,
                      status: reviewStatusDraft,
                      reviewerNotes: reviewNotesDraft.trim() || null,
                      manualOverride: true,
                    });
                  }}
                  className="rounded-lg border border-[#7C3AED]/30 bg-[#F5F3FA] px-3 py-1.5 text-xs font-semibold text-[#7C3AED] hover:bg-[#EDE9FE] dark:border-[#7C3AED]/40 dark:bg-[#211A36] dark:text-[#C4B5FD]"
                >
                  Save Review
                </button>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-[#E7E3EF] pt-4 dark:border-[#242033]">
              <button
                type="button"
                onClick={() => {
                  const target = selectedTestCase;
                  setSelectedTestCase(null);
                  setDeletingTestCase(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] dark:text-[#F87171] dark:hover:bg-[#31171F]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Test Case</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedTestCase(null)}
                className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Test Case Confirmation */}
      <ConfirmationModal
        open={deletingTestCase !== null}
        title="Delete test case?"
        description={
          deletingTestCase
            ? `Delete evaluation case ${deletingTestCase.testCode}? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        onConfirm={() => {
          if (deletingTestCase) {
            onDeleteTestCase(deletingTestCase.id);
          }
          setDeletingTestCase(null);
        }}
        onCancel={() => setDeletingTestCase(null)}
      />
    </div>
  );
}
