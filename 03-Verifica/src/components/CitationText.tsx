import React from 'react';
import type { SourceRecord } from '../types/verifica';

interface CitationTextProps {
  text: string;
  sources: SourceRecord[];
  onSelectCitation: (source: SourceRecord) => void;
}

/**
 * Renders prose containing inline [1], [2] markers as interactive citation buttons
 * linked directly to their supporting SourceRecord.
 */
export const CitationText: React.FC<CitationTextProps> = ({
  text,
  sources,
  onSelectCitation,
}) => {
  const parts = text.split(/(\[\d+\])/g);
  const sourceByNum = new Map<number, SourceRecord>();
  for (const s of sources) {
    if (s.retrievalStatus !== 'duplicate') {
      sourceByNum.set(s.citationNumber, s);
    }
  }

  return (
    <span>
      {parts.map((part, idx) => {
        const match = part.match(/^\[(\d+)\]$/);
        if (!match) {
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        }
        const num = Number.parseInt(match[1], 10);
        const target = sourceByNum.get(num);
        if (!target) {
          return (
            <span key={idx} className="font-mono-tabular text-[11.5px] text-[#667085]">
              {part}
            </span>
          );
        }
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onSelectCitation(target)}
            title={`${target.publisher}: ${target.title}`}
            aria-label={`Inspect citation ${num}: ${target.publisher}`}
            className="font-mono-tabular mx-0.5 inline-flex items-center rounded px-1 py-0.5 text-[11.5px] font-semibold text-[#175CD3] transition-colors hover:bg-[#EAF2FF] hover:text-[#0B234B] focus-visible:outline-2 focus-visible:outline-[#175CD3]"
          >
            [{num}]
          </button>
        );
      })}
    </span>
  );
};
