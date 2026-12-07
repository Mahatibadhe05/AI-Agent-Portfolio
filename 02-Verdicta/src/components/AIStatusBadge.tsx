import React from 'react';
import { AIProcessingStatus } from '../types/review';

interface AIStatusBadgeProps {
  status?: AIProcessingStatus;
  isDemoData?: boolean;
  error?: string;
}

const STATUS_CONFIG: Record<
  AIProcessingStatus,
  { label: string; classes: string }
> = {
  live_ai: {
    label: 'Live Gemini AI',
    classes: 'bg-[#E6F4EC] text-[#184D38] border-[#B8DEC5]',
  },
  local_rules: {
    label: 'Local Rules',
    classes: 'bg-[#F4F8F5] text-[#42574D] border-[#DCE8E0]',
  },
  pending_ai: {
    label: 'Pending AI',
    classes: 'bg-[#EFF7F1] text-[#237A43] border-[#CFE3D5]',
  },
  failed_ai: {
    label: 'Failed AI',
    classes: 'bg-[#FDECEC] text-[#9B2C2C] border-[#F5C6C6]',
  },
};

export const AIStatusBadge: React.FC<AIStatusBadgeProps> = ({
  status = 'local_rules',
  isDemoData,
  error,
}) => {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.local_rules;
  const label =
    status === 'local_rules' && isDemoData ? 'Demo (Local Rules)' : cfg.label;

  return (
    <span
      title={error || label}
      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${cfg.classes}`}
    >
      {label}
    </span>
  );
};
