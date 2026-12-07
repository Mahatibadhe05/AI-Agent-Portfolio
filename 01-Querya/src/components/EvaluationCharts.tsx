import { BarChart3 } from 'lucide-react';
import type { EvaluationCategory, EvaluationSummary, EvaluationTestCase } from '../types';
import { EVALUATION_CATEGORY_LABELS } from '../utils/formatters';

interface EvaluationChartsProps {
  testCases: EvaluationTestCase[];
  summary: EvaluationSummary;
}

const CATEGORIES: EvaluationCategory[] = [
  'answer_correctness',
  'document_grounding',
  'citation_validity',
  'refusal_behaviour',
  'out_of_scope',
];

export function EvaluationCharts({ testCases, summary }: EvaluationChartsProps) {
  const hasEvaluated = summary.evaluatedCount > 0;

  // Compute real per-category statistics
  const categoryStats = CATEGORIES.map((cat) => {
    const items = testCases.filter((t) => t.category === cat);
    const passed = items.filter((t) => t.status === 'passed').length;
    const failed = items.filter((t) => t.status === 'failed').length;
    const evaluated = passed + failed;
    const pct = evaluated > 0 ? Math.round((passed / evaluated) * 100) : null;
    return {
      category: cat,
      label: EVALUATION_CATEGORY_LABELS[cat],
      total: items.length,
      passed,
      failed,
      evaluated,
      pct,
    };
  });

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const passRatio = hasEvaluated ? summary.passed / summary.evaluatedCount : 0;
  const dashOffset = circumference * (1 - passRatio);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Accuracy Ring Chart */}
      <div className="flex flex-col justify-between rounded-2xl border border-[#E7E3EF] bg-white p-5 lg:col-span-4 dark:border-[#272336] dark:bg-[#151320]">
        <div>
          <h3 className="text-sm font-semibold text-[#171526] dark:text-[#F5F3FA]">
            Pass / Fail Distribution
          </h3>
          <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            Calculated strictly from executed evaluation runs
          </p>
        </div>

        <div className="my-5 flex items-center justify-center">
          <div className="relative flex h-32 w-32 items-center justify-center">
            <svg viewBox="0 0 112 112" className="h-32 w-32 -rotate-90" role="img" aria-label="Evaluation accuracy chart">
              <circle
                cx="56"
                cy="56"
                r={radius}
                fill="none"
                strokeWidth="10"
                className="stroke-[#EDE9FE] dark:stroke-[#231E34]"
              />
              {hasEvaluated && (
                <circle
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="stroke-[#7C3AED] transition-all duration-500 dark:stroke-[#8B5CF6]"
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-xl font-semibold text-[#171526] tabular-nums dark:text-[#F5F3FA]">
                {summary.accuracyPercent !== null ? `${summary.accuracyPercent}%` : '—'}
              </span>
              <span className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                {hasEvaluated ? 'Accuracy' : 'Not run'}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 border-t border-[#E7E3EF] pt-3 text-center text-xs dark:border-[#242033]">
          <div>
            <p className="text-[#6B7280] dark:text-[#9CA3AF]">Passed</p>
            <p className="mt-0.5 font-mono font-semibold text-[#16A34A] tabular-nums dark:text-[#4ADE80]">
              {summary.passed}
            </p>
          </div>
          <div>
            <p className="text-[#6B7280] dark:text-[#9CA3AF]">Failed</p>
            <p className="mt-0.5 font-mono font-semibold text-[#DC2626] tabular-nums dark:text-[#F87171]">
              {summary.failed}
            </p>
          </div>
          <div>
            <p className="text-[#6B7280] dark:text-[#9CA3AF]">Pending</p>
            <p className="mt-0.5 font-mono font-semibold text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
              {summary.pending}
            </p>
          </div>
        </div>
      </div>

      {/* Category Breakdown Bar Chart */}
      <div className="flex flex-col justify-between rounded-2xl border border-[#E7E3EF] bg-white p-5 lg:col-span-8 dark:border-[#272336] dark:bg-[#151320]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#171526] dark:text-[#F5F3FA]">
              Reliability by Evaluation Category
            </h3>
            <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              Tracks grounding, citation fidelity, and refusal accuracy across five dimensions
            </p>
          </div>
          <BarChart3 className="h-4 w-4 shrink-0 text-[#7C3AED] dark:text-[#A78BFA]" />
        </div>

        <div className="mt-5 space-y-3.5">
          {categoryStats.map((stat) => (
            <div key={stat.category}>
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#171526] dark:text-[#E9E6F5]">
                  {stat.label}
                </span>
                <span className="font-mono text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
                  {stat.pct !== null
                    ? `${stat.passed}/${stat.evaluated} (${stat.pct}%)`
                    : `${stat.total} ${stat.total === 1 ? 'case' : 'cases'} · Not run`}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5F3FA] dark:bg-[#1E1A2D]">
                <div
                  className="h-full rounded-full bg-[#7C3AED] transition-all duration-300 dark:bg-[#8B5CF6]"
                  style={{ width: `${stat.pct ?? 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
