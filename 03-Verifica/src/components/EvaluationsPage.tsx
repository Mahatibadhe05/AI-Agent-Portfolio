import React, { useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  FlaskConical,
  Info,
  Loader2,
  Play,
  XCircle,
} from 'lucide-react';
import type { EvaluationRunSummary } from '../types/verifica';

interface EvaluationsPageProps {
  latestRun: EvaluationRunSummary | null;
  historyRuns: EvaluationRunSummary[];
  hasGeminiKey: boolean;
  onRunEvaluation: (mode: 'offline_fixture' | 'live_gemini') => Promise<void>;
  isEvaluating: boolean;
  evalError: string | null;
}

export const EvaluationsPage: React.FC<EvaluationsPageProps> = ({
  latestRun,
  historyRuns,
  hasGeminiKey,
  onRunEvaluation,
  isEvaluating,
  evalError,
}) => {
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const activeRun =
    (selectedRunId && historyRuns.find((r) => r.runId === selectedRunId)) || latestRun;

  const categories = activeRun
    ? Array.from(new Set(activeRun.outcomes.map((o) => o.category)))
    : [];

  const filteredOutcomes = activeRun
    ? activeRun.outcomes.filter(
        (o) => categoryFilter === 'ALL' || o.category === categoryFilter
      )
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif-display text-[26px] leading-tight font-bold text-[#0B234B] sm:text-[30px]">
            Evaluations & Reliability Suite
          </h1>
          <p className="mt-0.5 text-[13.5px] text-[#667085]">
            Reproducible 25-case benchmark across numerical accuracy, conflicting sources, scope
            mismatches, unit errors, outdated citations, URL validity, and abstention safety.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isEvaluating}
            onClick={() => onRunEvaluation('offline_fixture')}
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#175CD3] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#1248A8] disabled:opacity-60 whitespace-nowrap"
          >
            {isEvaluating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span>Run Offline Suite (25 Cases)</span>
          </button>

          <button
            type="button"
            disabled={isEvaluating || !hasGeminiKey}
            title={
              hasGeminiKey
                ? 'Run 6-case live Gemini verification subset'
                : 'Requires GEMINI_API_KEY configured in Secrets'
            }
            onClick={() => onRunEvaluation('live_gemini')}
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#DCE5F2] bg-white px-3.5 text-[12.5px] font-semibold text-[#0B234B] hover:bg-[#EAF2FF] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            <FlaskConical className="h-3.5 w-3.5 text-[#175CD3]" />
            <span>Run Live Gemini Check (6 Cases)</span>
          </button>
        </div>
      </div>

      {evalError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[10px] border border-[#DC2626]/30 bg-red-50/70 px-4 py-2.5 text-[12.5px] text-[#DC2626]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{evalError}</span>
        </div>
      )}

      {/* Honest distinction note */}
      <div className="flex items-start gap-2 rounded-[10px] border border-[#DCE5F2] bg-[#F5F8FF] px-4 py-2.5 text-[12px] text-[#0B234B]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#175CD3]" />
        <span>
          <strong>Offline Fixture vs. Live Evaluation:</strong> Offline fixture runs evaluate
          deterministic verification rules against controlled evidence excerpts in milliseconds
          without API cost. Live Gemini runs execute actual LLM verification calls on a
          representative 6-case sample. Scores shown below reflect actual executed runs stored in
          SQLite—never pre-filled mock numbers.
        </span>
      </div>

      {!activeRun ? (
        <div className="rounded-[12px] border border-[#DCE5F2] bg-white p-8 text-center">
          <BarChart3 className="mx-auto h-8 w-8 text-[#175CD3]" />
          <h2 className="mt-3 text-[16px] font-semibold text-[#0B234B]">
            No Evaluation Run Executed Yet
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-[13px] text-[#667085]">
            Click <strong>Run Offline Suite (25 Cases)</strong> above to execute the reproducible
            evaluation benchmark and inspect real metric numerators, denominators, and per-case
            outcomes.
          </p>
        </div>
      ) : (
        <>
          {/* Run Selector & Summary Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#DCE5F2] bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
              <span className="font-mono-tabular font-semibold text-[#0B234B]">
                {activeRun.runId}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#175CD3]">
                {activeRun.mode === 'offline_fixture'
                  ? 'Offline Fixture Suite'
                  : 'Live Gemini Verification Sample'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-[#667085]">
                {activeRun.passedCases}/{activeRun.totalCases} Passed · {activeRun.durationMs}ms
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#667085]">
                {new Date(activeRun.executedAt).toLocaleString()}
              </span>
            </div>

            {historyRuns.length > 1 && (
              <select
                aria-label="Select historical evaluation run"
                value={activeRun.runId}
                onChange={(e) => setSelectedRunId(e.target.value)}
                className="h-8 rounded-[8px] border border-[#DCE5F2] bg-[#F5F7FC] px-2.5 text-[12px] text-[#101828]"
              >
                {historyRuns.map((r) => (
                  <option key={r.runId} value={r.runId}>
                    {r.mode === 'offline_fixture' ? 'Offline' : 'Live'} ·{' '}
                    {new Date(r.executedAt).toLocaleTimeString()} ({r.passedCases}/{r.totalCases})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* 8 Metric Definitions Grid */}
          <section aria-label="Evaluation metrics" className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            {activeRun.metrics.map((m) => (
              <div
                key={m.key}
                className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 shadow-[0_1px_2px_rgba(11,35,75,0.03)]"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono-tabular text-[24px] font-bold text-[#0B234B]">
                    {m.valuePct}%
                  </span>
                  <span className="font-mono-tabular text-[12px] font-semibold text-[#175CD3]">
                    {m.numerator}/{m.denominator}
                  </span>
                </div>
                <p className="mt-1 text-[13px] font-semibold text-[#101828]">{m.label}</p>
                <p className="mt-1.5 text-[11.5px] leading-snug text-[#667085]">
                  {m.definition}
                </p>
              </div>
            ))}
          </section>

          {/* Filter & Test Case Outcomes */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-[#0B234B]">
              Individual Test Case Outcomes ({filteredOutcomes.length})
            </h2>
            <select
              aria-label="Filter test cases by failure mode"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 rounded-[9px] border border-[#DCE5F2] bg-white px-3 text-[12.5px] font-medium text-[#101828]"
            >
              <option value="ALL">All Failure & Accuracy Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto rounded-[12px] border border-[#DCE5F2] bg-white">
            <table className="w-full min-w-[780px] border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-[#DCE5F2] bg-[#F5F7FC] text-[11.5px] font-semibold text-[#667085]">
                  <th className="px-4 py-3">Case</th>
                  <th className="px-4 py-3">Failure Mode</th>
                  <th className="px-4 py-3">Expected</th>
                  <th className="px-4 py-3">Predicted</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3">Verification Reasoning</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE5F2]">
                {filteredOutcomes.map((o) => (
                  <tr key={o.caseId} className="align-top hover:bg-[#F5F7FC]/60">
                    <td className="px-4 py-3">
                      <span className="font-mono-tabular text-[11px] font-semibold text-[#175CD3]">
                        {o.caseId}
                      </span>
                      <p className="font-medium text-[#101828]">{o.name}</p>
                    </td>
                    <td className="px-4 py-3 capitalize text-[#667085]">
                      {o.category.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3 font-medium capitalize text-[#0B234B]">
                      {o.expectedStatus.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3 font-medium capitalize text-[#0B234B]">
                      {o.predictedStatus.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {o.passed ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                          <CheckCircle2 className="h-4 w-4" />
                          Pass
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#DC2626]">
                          <XCircle className="h-4 w-4" />
                          Fail
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 max-w-[340px] text-[#667085]">{o.reasoning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Suite Limitations */}
          <div className="rounded-[12px] border border-[#DCE5F2] bg-white p-4">
            <h3 className="text-[13px] font-semibold text-[#0B234B]">
              Evaluation Limitations & Disclosure
            </h3>
            <ul className="mt-1.5 space-y-1 text-[12.5px] text-[#667085]">
              {activeRun.limitations.map((lim, i) => (
                <li key={i}>· {lim}</li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
};
