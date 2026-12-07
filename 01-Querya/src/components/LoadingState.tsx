import { QueryaSparkleLoader } from './QueryaLogo';

interface LoadingStateProps {
  variant?: 'sparkle' | 'skeleton-rows' | 'skeleton-cards';
  label?: string;
  rows?: number;
}

export function LoadingState({
  variant = 'sparkle',
  label,
  rows = 3,
}: LoadingStateProps) {
  if (variant === 'sparkle') {
    return (
      <div className="rounded-2xl border border-[#E7E3EF] bg-white p-4 dark:border-[#272336] dark:bg-[#151320]">
        <QueryaSparkleLoader label={label} />
      </div>
    );
  }

  if (variant === 'skeleton-cards') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="animate-pulse rounded-2xl border border-[#E7E3EF] bg-white p-5 dark:border-[#272336] dark:bg-[#151320]"
          >
            <div className="h-3 w-24 rounded bg-[#EDE9FE] dark:bg-[#231F33]" />
            <div className="mt-3 h-7 w-16 rounded bg-[#F5F3FA] dark:bg-[#1E1A2C]" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex animate-pulse items-center justify-between rounded-xl border border-[#E7E3EF] bg-white px-4 py-3.5 dark:border-[#272336] dark:bg-[#151320]"
        >
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#EDE9FE] dark:bg-[#231F33]" />
            <div className="space-y-2">
              <div className="h-3.5 w-44 rounded bg-[#EDE9FE] dark:bg-[#231F33]" />
              <div className="h-2.5 w-28 rounded bg-[#F5F3FA] dark:bg-[#1E1A2C]" />
            </div>
          </div>
          <div className="h-6 w-20 rounded-md bg-[#F5F3FA] dark:bg-[#1E1A2C]" />
        </div>
      ))}
    </div>
  );
}
