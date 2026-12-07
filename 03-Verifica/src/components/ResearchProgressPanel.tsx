import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { PipelineStageState } from '../types/verifica';

interface ResearchProgressPanelProps {
  stages: PipelineStageState[];
  elapsedSeconds: number;
  sourcesCount: number;
  isRunning: boolean;
  isDemo?: boolean;
  hasBrief: boolean;
}

export const ResearchProgressPanel: React.FC<ResearchProgressPanelProps> = ({
  stages,
  elapsedSeconds,
  sourcesCount,
  isRunning,
  isDemo = false,
  hasBrief,
}) => {
  const anyFailed = stages.some((s) => s.status === 'failed');
  const allCompleted = stages.length > 0 && stages.every((s) => s.status === 'completed');

  // Auto-expand during live execution or failure; compact collapsed bar when idle/completed
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (isRunning || anyFailed) {
      setExpanded(true);
    } else if (!isRunning && allCompleted) {
      setExpanded(false);
    }
  }, [isRunning, anyFailed, allCompleted]);

  // If workspace is completely cleared and idle, hide the progress strip to keep workspace clean
  if (!isRunning && !anyFailed && !hasBrief && stages.every((s) => s.status === 'pending')) {
    return null;
  }

  const activeStage = stages.find((s) => s.status === 'in_progress');
  const completedCount = stages.filter((s) => s.status === 'completed').length;

  const statusIcon = (status: PipelineStageState['status']) => {
    if (status === 'completed') {
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-[#175CD3]" />;
    }
    if (status === 'in_progress') {
      return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#175CD3]" />;
    }
    if (status === 'failed') {
      return <XCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />;
    }
    return <Circle className="h-4 w-4 shrink-0 text-[#CBD5E1]" />;
  };

  return (
    <section
      aria-label="Research pipeline progress"
      className={`rounded-[10px] border bg-white transition-colors ${
        isRunning
          ? 'border-[#3B82F6]/50 bg-[#F8FAFF]'
          : anyFailed
          ? 'border-[#DC2626]/35 bg-red-50/30'
          : 'border-[#DCE5F2]'
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2 text-left text-[12.5px] transition-colors hover:bg-[#F5F7FC]/70"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {isRunning ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#175CD3]" />
          ) : anyFailed ? (
            <XCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
          ) : (
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#175CD3]" />
          )}

          <span className="font-semibold text-[#0B234B]">Research Progress</span>
          <span aria-hidden="true" className="text-[#98A2B3]">
            ·
          </span>

          {isRunning ? (
            <span className="truncate font-medium text-[#175CD3]">
              {activeStage ? activeStage.label : 'Running pipeline'} ({completedCount}/{stages.length})
            </span>
          ) : anyFailed ? (
            <span className="font-medium text-[#DC2626]">Pipeline failed</span>
          ) : allCompleted ? (
            <span className="font-medium text-[#15803D]">
              All {stages.length} stages completed
            </span>
          ) : (
            <span className="text-[#667085]">Ready</span>
          )}

          {isDemo && !isRunning && (
            <span className="text-[11.5px] font-medium text-[#667085]">(Demo)</span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0 text-[12px] text-[#667085]">
          <span className="font-mono-tabular">
            {sourcesCount} sources · {elapsedSeconds}s
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-[#175CD3]">
            <span>{expanded ? 'Hide stages' : 'Details'}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </span>
        </div>
      </button>

      {expanded && (
        <div className="border-t border-[#DCE5F2] px-4 py-3">
          <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {stages.map((stage, idx) => {
              const isActive = stage.status === 'in_progress';
              const displayLabel =
                stage.id === 'retrieve' && sourcesCount > 0
                  ? `Retrieving sources (${sourcesCount})`
                  : stage.label;
              return (
                <li
                  key={stage.id}
                  className={`rounded-[8px] border px-2.5 py-2 ${
                    isActive
                      ? 'border-[#3B82F6]/45 bg-[#EAF2FF]/70'
                      : stage.status === 'failed'
                      ? 'border-[#DC2626]/30 bg-red-50/70'
                      : 'border-[#DCE5F2]/75 bg-[#F5F7FC]/45'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5">{statusIcon(stage.status)}</span>
                    <div className="min-w-0">
                      <p className="font-mono-tabular text-[10.5px] font-medium text-[#667085]">
                        Stage 0{idx + 1}
                      </p>
                      <p
                        className={`text-[12px] leading-snug ${
                          stage.status === 'pending'
                            ? 'text-[#667085]'
                            : stage.status === 'failed'
                            ? 'font-semibold text-[#DC2626]'
                            : 'font-medium text-[#0B234B]'
                        }`}
                      >
                        {displayLabel}
                      </p>
                      {stage.detail && stage.status !== 'pending' && (
                        <p className="mt-0.5 text-[11px] text-[#667085]">{stage.detail}</p>
                      )}
                      {stage.error && (
                        <p className="mt-0.5 text-[11px] text-[#DC2626]">{stage.error}</p>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
};
