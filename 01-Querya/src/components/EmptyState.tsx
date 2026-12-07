import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  compact?: boolean;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        compact ? 'px-4 py-6' : 'px-6 py-12'
      }`}
    >
      <div
        className={`flex items-center justify-center rounded-2xl bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#231B38] dark:text-[#A78BFA] ${
          compact ? 'mb-3 h-10 w-10' : 'mb-4 h-12 w-12'
        }`}
      >
        <Icon className={compact ? 'h-5 w-5' : 'h-6 w-6'} />
      </div>
      <h3
        className={`font-semibold text-[#171526] dark:text-[#F3F1FA] ${
          compact ? 'text-sm' : 'text-base'
        }`}
      >
        {title}
      </h3>
      <p
        className={`mt-1.5 max-w-md text-[#6B7280] dark:text-[#9CA3AF] ${
          compact ? 'text-xs leading-relaxed' : 'text-sm leading-relaxed'
        }`}
      >
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
