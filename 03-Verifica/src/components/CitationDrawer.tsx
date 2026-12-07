import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  X,
  XCircle,
} from 'lucide-react';
import { sanitizeSafeExternalUrl } from '../lib/citationEngine';
import type { ClaimRecord, SourceRecord } from '../types/verifica';

interface CitationDrawerProps {
  source: SourceRecord | null;
  claims: ClaimRecord[];
  onClose: () => void;
}

export const CitationDrawer: React.FC<CitationDrawerProps> = ({
  source,
  claims,
  onClose,
}) => {
  if (!source) return null;

  const safeUrl = sanitizeSafeExternalUrl(source.url);
  const linkedClaims = claims.filter(
    (c) =>
      c.sourceIds.includes(source.id) ||
      c.citationNumbers.includes(source.citationNumber)
  );

  const statusBadge = (status: ClaimRecord['status']) => {
    if (status === 'supported') {
      return (
        <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#15803D]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Supported
        </span>
      );
    }
    if (status === 'needs_review') {
      return (
        <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#D97706]">
          <AlertTriangle className="h-3.5 w-3.5" />
          Needs Review
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#DC2626]">
        <XCircle className="h-3.5 w-3.5" />
        Unsupported
      </span>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="citation-drawer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B234B]/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="max-h-[86vh] w-full max-w-2xl overflow-y-auto rounded-[14px] border border-[#DCE5F2] bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#DCE5F2] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#667085]">
              <span className="font-mono-tabular font-semibold text-[#175CD3]">
                [{source.citationNumber}] {source.id}
              </span>
              <span aria-hidden="true">·</span>
              <span>{source.category}</span>
              <span aria-hidden="true">·</span>
              <span>Retrieved {source.retrievalDate}</span>
            </div>
            <h3
              id="citation-drawer-title"
              className="mt-1.5 text-[18px] font-semibold text-[#0B234B]"
            >
              {source.title}
            </h3>
            <p className="mt-0.5 text-[13px] font-medium text-[#667085]">
              {source.publisher}
              {source.publicationDate ? ` · Published ${source.publicationDate}` : ''}
              {source.sourceType === 'local_pdf' && source.pageNumber
                ? ` · PDF p. ${source.pageNumber}${
                    source.pageLabel && source.pageLabel !== String(source.pageNumber)
                      ? ` (label ${source.pageLabel})`
                      : ''
                  }`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close source citation details"
            className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F5F7FC] hover:text-[#101828]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-5">
          {/* Original URL */}
          <div className="rounded-[10px] border border-[#DCE5F2] bg-[#F5F7FC] p-3.5">
            <p className="text-[11.5px] font-semibold text-[#667085]">Source URL & Status</p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              {safeUrl ? (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 break-all text-[13px] font-medium text-[#175CD3] hover:underline"
                >
                  <span>
                    {source.sourceType === 'local_pdf' && source.pageNumber
                      ? `Open Local PDF (Page ${source.pageNumber})`
                      : safeUrl}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              ) : (
                <span className="break-all text-[13px] font-medium text-[#DC2626]">
                  Blocked or invalid URL ({source.domain || 'untrusted source'})
                </span>
              )}
              <span className="text-[12px] font-semibold capitalize text-[#0B234B]">
                Status: {source.retrievalStatus}
              </span>
            </div>
          </div>

          {/* Supporting Excerpts */}
          <div>
            <h4 className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#0B234B]">
              <FileText className="h-4 w-4 text-[#175CD3]" />
              Relevant Supporting Excerpts
            </h4>
            <div className="mt-2 space-y-2">
              {source.excerpts.length === 0 ? (
                <p className="text-[13px] text-[#667085]">No excerpt stored for this source.</p>
              ) : (
                source.excerpts.map((ex, i) => (
                  <blockquote
                    key={i}
                    className="rounded-[10px] border border-[#DCE5F2] bg-white p-3 text-[13px] leading-relaxed text-[#101828]"
                  >
                    “{ex}”
                  </blockquote>
                ))
              )}
            </div>
          </div>

          {/* Linked Claims & Fact-Check Status */}
          <div>
            <h4 className="text-[13.5px] font-semibold text-[#0B234B]">
              Associated Claims & Verification ({linkedClaims.length})
            </h4>
            {linkedClaims.length === 0 ? (
              <p className="mt-1.5 text-[12.5px] text-[#667085]">
                No extracted claims directly reference this source.
              </p>
            ) : (
              <div className="mt-2 space-y-2.5">
                {linkedClaims.map((claim) => (
                  <div
                    key={claim.id}
                    className="rounded-[10px] border border-[#DCE5F2] bg-[#F5F7FC]/60 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-tabular text-[11.5px] font-medium text-[#667085]">
                        {claim.id} · {claim.claimType} · {claim.geographicScope} ({claim.timePeriod})
                      </span>
                      {statusBadge(claim.status)}
                    </div>
                    <p className="mt-1 text-[13px] font-medium text-[#101828]">
                      {claim.text}
                    </p>
                    <p className="mt-1 text-[12px] text-[#667085]">{claim.reasoning}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
