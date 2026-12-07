import type { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: string | number;
  helperText?: string;
  icon?: LucideIcon;
  tone?: 'default' | 'accent' | 'success' | 'danger';
}

const TONE_VALUE = {
  default: 'text-[#171526] dark:text-[#F5F3FA]',
  accent: 'text-[#7C3AED] dark:text-[#A78BFA]',
  success: 'text-[#16A34A] dark:text-[#4ADE80]',
  danger: 'text-[#DC2626] dark:text-[#F87171]',
};

const TONE_ICON = {
  default: 'bg-[#F5F3FA] text-[#6B7280] dark:bg-[#211D30] dark:text-[#A8A3BD]',
  accent: 'bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#A78BFA]',
  success: 'bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/50 dark:text-[#4ADE80]',
  danger: 'bg-red-50 text-[#DC2626] dark:bg-red-950/50 dark:text-[#F87171]',
};

export function MetricCard({
  label,
  value,
  helperText,
  icon: Icon,
  tone = 'default',
}: MetricCardProps) {
  return (
    <div className="rounded-2xl border border-[#E7E3EF] bg-white p-5 transition-colors dark:border-[#272336] dark:bg-[#151320]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            {label}
          </p>
          <p className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${TONE_VALUE[tone]}`}>
            {value}
          </p>
        </div>
        {Icon && (
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${TONE_ICON[tone]}`}
          >
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
      {helperText && (
        <p className="mt-2 text-xs text-[#6B7280] dark:text-[#8E89A6]">
          {helperText}
        </p>
      )}
    </div>
  );
}
