import { useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, FileText } from 'lucide-react';
import type { Citation } from '../types';
import { formatDocumentDisplayName } from '../utils/formatters';

interface CitationCardProps {
  citation: Citation;
  highlighted?: boolean;
  onViewSource?: (citation: Citation) => void;
}

export function CitationCard({
  citation,
  highlighted = false,
  onViewSource,
}: CitationCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className={`rounded-xl border transition-colors ${
        highlighted
          ? 'border-[#7C3AED] bg-[#EDE9FE]/40 dark:border-[#8B5CF6] dark:bg-[#241C3A]'
          : 'border-[#E7E3EF] bg-[#FAF9FC] dark:border-[#2A263A] dark:bg-[#191625]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <span className="flex h-5 min-w-5 items-center justify-center rounded-md bg-[#EDE9FE] px-1 font-mono text-[11px] font-semibold text-[#7C3AED] tabular-nums dark:bg-[#2B2246] dark:text-[#C4B5FD]">
            {citation.index}
          </span>
          <FileText className="h-3.5 w-3.5 shrink-0 text-[#7C3AED] dark:text-[#A78BFA]" />
          <span
            title={citation.documentName}
            className="truncate text-xs font-medium text-[#171526] dark:text-[#F3F1FA]"
          >
            {formatDocumentDisplayName(citation.documentName)}
          </span>
          {citation.pageNumber !== undefined && (
            <span className="shrink-0 text-[11px] text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
              · Page {citation.pageNumber}
            </span>
          )}
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {onViewSource && (
            <button
              type="button"
              onClick={() => onViewSource(citation)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#7C3AED] transition-colors hover:bg-[#EDE9FE] dark:text-[#C4B5FD] dark:hover:bg-[#282040]"
            >
              <span>View source</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-label={expanded ? 'Collapse citation excerpt' : 'Expand citation excerpt'}
            className="rounded-lg p-1 text-[#6B7280] hover:bg-[#EDE9FE]/60 hover:text-[#171526] dark:hover:bg-[#28233A] dark:hover:text-white"
          >
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-[#E7E3EF] px-3 py-2.5 text-xs leading-relaxed text-[#4B5563] dark:border-[#2A263A] dark:text-[#BDB8D1]">
          <p className="italic">"{citation.excerpt}"</p>
        </div>
      )}
    </div>
  );
}
