import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message: string;
  endpoint?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({
  title = 'Unable to complete request',
  message,
  endpoint,
  onRetry,
  retryLabel = 'Try again',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-[#DC2626]/25 bg-[#FEF2F2] p-4 dark:border-[#DC2626]/35 dark:bg-[#261419]"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#DC2626]/10 text-[#DC2626] dark:bg-[#DC2626]/20 dark:text-[#F87171]">
          <AlertCircle className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
            {title}
          </h4>
          <p className="mt-1 text-sm leading-relaxed text-[#7F1D1D]/90 dark:text-[#FECACA]/85">
            {message}
          </p>
          {endpoint && (
            <p className="mt-2 font-mono text-xs text-[#991B1B]/80 dark:text-[#FCA5A5]/80">
              Integration point: {endpoint}
            </p>
          )}
          {onRetry && (
            <div className="mt-3">
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DC2626]/25 bg-white px-3 py-1.5 text-xs font-medium text-[#991B1B] transition-colors hover:bg-[#FEE2E2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626] dark:border-[#DC2626]/40 dark:bg-[#1E1015] dark:text-[#FCA5A5] dark:hover:bg-[#31171F]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {retryLabel}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
