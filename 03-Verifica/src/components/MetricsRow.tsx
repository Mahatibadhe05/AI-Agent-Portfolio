import React from 'react';
import { AlertTriangle, Layers, PieChart, ShieldCheck } from 'lucide-react';

interface MetricsRowProps {
  sourcesRetrieved: number;
  claimsAnalysed: number;
  claimsVerified: number;
  needsReview: number;
  isLoading: boolean;
  isDemo?: boolean;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export const MetricsRow: React.FC<MetricsRowProps> = ({
  sourcesRetrieved,
  claimsAnalysed,
  claimsVerified,
  needsReview,
  isLoading,
  isDemo = false,
}) => {
  const cards = [
    {
      label: 'Sources Retrieved',
      value: sourcesRetrieved,
      icon: Layers,
      iconBg: 'bg-[#EAF2FF]',
      iconColor: 'text-[#175CD3]',
    },
    {
      label: 'Claims Analysed',
      value: claimsAnalysed,
      icon: PieChart,
      iconBg: 'bg-[#EAF2FF]',
      iconColor: 'text-[#175CD3]',
    },
    {
      label: 'Claims Verified',
      value: claimsVerified,
      icon: ShieldCheck,
      iconBg: 'bg-[#EAF2FF]',
      iconColor: 'text-[#175CD3]',
    },
    {
      label: 'Needs Review',
      value: needsReview,
      icon: AlertTriangle,
      iconBg: needsReview > 0 ? 'bg-amber-50' : 'bg-[#EAF2FF]',
      iconColor: needsReview > 0 ? 'text-[#D97706]' : 'text-[#175CD3]',
    },
  ];

  return (
    <section aria-label="Research verification metrics">
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="flex items-center gap-2.5 rounded-[10px] border border-[#DCE5F2] bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(11,35,75,0.02)]"
            >
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] ${card.iconBg}`}
              >
                <Icon className={`h-4 w-4 ${card.iconColor}`} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-1.5">
                  {isLoading ? (
                    <div className="h-6 w-10 animate-pulse rounded bg-[#EAF2FF]" />
                  ) : (
                    <p className="font-mono-tabular text-[18px] leading-tight font-bold text-[#0B234B] sm:text-[19px]">
                      {pad2(card.value)}
                    </p>
                  )}
                  {isDemo && !isLoading && (
                    <span className="text-[10.5px] font-medium text-[#667085] shrink-0">
                      Demo
                    </span>
                  )}
                </div>
                <p className="text-[11px] leading-tight font-medium text-[#667085] whitespace-nowrap">
                  {card.label}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
