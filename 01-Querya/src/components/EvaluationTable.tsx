import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { EvaluationStatus, EvaluationTestCase } from '../types';
import {
  EVALUATION_CATEGORY_LABELS,
  formatDocumentDisplayName,
} from '../utils/formatters';

interface EvaluationTableProps {
  testCases: EvaluationTestCase[];
  onSelectTestCase: (testCase: EvaluationTestCase) => void;
}

const STATUS_DISPLAY: Record<
  EvaluationStatus,
  { label: string; color: string; icon: typeof Clock }
> = {
  passed: {
    label: 'Passed',
    color: 'text-[#16A34A] dark:text-[#4ADE80]',
    icon: CheckCircle2,
  },
  failed: {
    label: 'Failed',
    color: 'text-[#DC2626] dark:text-[#F87171]',
    icon: XCircle,
  },
  pending: {
    label: 'Pending',
    color: 'text-[#6B7280] dark:text-[#9CA3AF]',
    icon: Clock,
  },
};

export function EvaluationTable({
  testCases,
  onSelectTestCase,
}: EvaluationTableProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#E7E3EF] bg-white dark:border-[#272336] dark:bg-[#151320]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E7E3EF] bg-[#F5F3FA]/70 text-[#524E66] dark:border-[#242033] dark:bg-[#1A1728] dark:text-[#A8A3BD]">
              <th className="px-4 py-3 font-semibold whitespace-nowrap">Test ID</th>
              <th className="px-4 py-3 font-semibold">Question</th>
              <th className="px-4 py-3 font-semibold whitespace-nowrap">Category</th>
              <th className="px-4 py-3 font-semibold">Expected Answer</th>
              <th className="px-4 py-3 font-semibold">Actual Answer</th>
              <th className="px-4 py-3 font-semibold">Expected Sources</th>
              <th className="px-4 py-3 font-semibold">Actual Sources</th>
              <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
              <th className="px-4 py-3 font-semibold">Failure Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E3EF] dark:divide-[#242033]">
            {testCases.map((tc) => {
              const isApiError = tc.executionState === 'api_error';
              const statusMeta = isApiError
                ? {
                    label: 'API Error',
                    color: 'text-amber-700 dark:text-amber-400',
                    icon: XCircle,
                  }
                : tc.status === 'pending'
                  ? {
                      label: 'Not Run',
                      color: 'text-[#6B7280] dark:text-[#9CA3AF]',
                      icon: Clock,
                    }
                  : STATUS_DISPLAY[tc.status];
              const StatusIcon = statusMeta.icon;
              return (
                <tr
                  key={tc.id}
                  onClick={() => onSelectTestCase(tc)}
                  className="cursor-pointer align-top transition-colors hover:bg-[#FAF9FC] dark:hover:bg-[#1C192A]"
                >
                  <td className="px-4 py-3 font-mono font-medium text-[#7C3AED] tabular-nums whitespace-nowrap dark:text-[#C4B5FD]">
                    {tc.testCode}
                  </td>
                  <td
                    title={tc.question}
                    className="max-w-[240px] px-4 py-3 font-medium text-[#171526] dark:text-[#F5F3FA]"
                  >
                    <p className="line-clamp-2 leading-relaxed">{tc.question}</p>
                  </td>
                  <td className="px-4 py-3 text-[#4B5563] whitespace-nowrap dark:text-[#BDB8D1]">
                    {EVALUATION_CATEGORY_LABELS[tc.category]}
                  </td>
                  <td
                    title={tc.expectedAnswer}
                    className="max-w-[200px] px-4 py-3 text-[#4B5563] dark:text-[#BDB8D1]"
                  >
                    <p className="line-clamp-2 leading-relaxed">{tc.expectedAnswer}</p>
                  </td>
                  <td
                    title={tc.actualAnswer ?? 'Not run'}
                    className="max-w-[200px] px-4 py-3 text-[#6B7280] dark:text-[#8E89A6]"
                  >
                    <p className="line-clamp-2 leading-relaxed">{tc.actualAnswer ?? 'Not run'}</p>
                  </td>
                  <td
                    title={tc.expectedSources.join(', ')}
                    className="max-w-[160px] px-4 py-3 text-[#4B5563] dark:text-[#BDB8D1]"
                  >
                    <p className="line-clamp-2 leading-relaxed">
                      {tc.expectedSources.length > 0
                        ? tc.expectedSources.map(formatDocumentDisplayName).join(', ')
                        : '—'}
                    </p>
                  </td>
                  <td
                    title={tc.actualSources.join(', ')}
                    className="max-w-[160px] px-4 py-3 text-[#6B7280] dark:text-[#8E89A6]"
                  >
                    <p className="line-clamp-2 leading-relaxed">
                      {tc.actualSources.length > 0
                        ? tc.actualSources.map(formatDocumentDisplayName).join(', ')
                        : '—'}
                    </p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex flex-col gap-0.5">
                      <span className={`inline-flex items-center gap-1.5 font-medium ${statusMeta.color}`}>
                        <StatusIcon className="h-3.5 w-3.5" />
                        {statusMeta.label}
                      </span>
                      {tc.manualOverride && (
                        <span className="text-[10px] font-medium text-[#7C3AED] dark:text-[#C4B5FD]">
                          Human reviewed
                        </span>
                      )}
                    </div>
                  </td>
                  <td
                    title={tc.failureReason ?? undefined}
                    className="max-w-[180px] px-4 py-3 text-[#6B7280] dark:text-[#8E89A6]"
                  >
                    <p className="line-clamp-2 leading-relaxed">{tc.failureReason ?? '—'}</p>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
