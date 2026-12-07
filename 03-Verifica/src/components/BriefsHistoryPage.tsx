import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Code2,
  Download,
  FileText,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatBriefAsMarkdown } from '../lib/citationEngine';
import type { NavSection, ResearchBrief, ResearchCategory } from '../types/verifica';

interface BriefsHistoryPageProps {
  savedBriefs: ResearchBrief[];
  demoBrief: ResearchBrief;
  onOpenBrief: (brief: ResearchBrief) => void;
  onDeleteBrief: (id: string) => Promise<void>;
  onNavigate: (nav: NavSection) => void;
}

export const BriefsHistoryPage: React.FC<BriefsHistoryPageProps> = ({
  savedBriefs,
  demoBrief,
  onOpenBrief,
  onDeleteBrief,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const filteredLive = useMemo(() => {
    const q = search.trim().toLowerCase();
    return savedBriefs.filter((b) => {
      if (categoryFilter !== 'ALL' && b.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && b.completionStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.topic.toLowerCase().includes(q) ||
        b.geographicScope.toLowerCase().includes(q)
      );
    });
  }, [savedBriefs, search, categoryFilter, statusFilter]);

  const categories: ResearchCategory[] = [
    'Market Research',
    'Industry Analysis',
    'Competitive Intelligence',
    'Technology Trends',
    'Consumer Trends',
    'Economic Research',
  ];

  const handleExportMd = (brief: ResearchBrief) => {
    setActionError(null);
    try {
      const md = formatBriefAsMarkdown(brief);
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `verifica-${brief.id}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Markdown export failed.');
    }
  };

  const handleExportPdf = async (brief: ResearchBrief) => {
    if (downloadingPdfId) return;
    setDownloadingPdfId(brief.id);
    setActionError(null);
    try {
      const resp = await fetch(`/api/briefs/${encodeURIComponent(brief.id)}/export/pdf`);
      if (!resp.ok) {
        let message = 'PDF export failed.';
        try {
          const errJson = await resp.json();
          if (errJson?.error) message = String(errJson.error);
        } catch {
          // Ignore non-JSON error body
        }
        throw new Error(message);
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `verifica-${brief.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setDownloadingPdfId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId || deleting) return;
    setDeleting(true);
    setActionError(null);
    try {
      await onDeleteBrief(confirmDeleteId);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete brief.');
    } finally {
      setDeleting(false);
    }
  };

  const statusLabel = (s: ResearchBrief['completionStatus']) => {
    if (s === 'completed') return { text: 'Completed', cls: 'text-[#15803D]' };
    if (s === 'partial') return { text: 'Partial / Review', cls: 'text-[#D97706]' };
    if (s === 'insufficient_evidence')
      return { text: 'Insufficient Evidence', cls: 'text-[#D97706]' };
    return { text: 'Failed', cls: 'text-[#DC2626]' };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif-display text-[26px] leading-tight font-bold text-[#0B234B] sm:text-[30px]">
            Research Briefs
          </h1>
          <p className="mt-0.5 text-[13.5px] text-[#667085]">
            Locally persisted live research briefs stored in SQLite, separated from demonstration
            fixtures.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('workspace')}
          className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#175CD3] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#1248A8]"
        >
          <Sparkles className="h-3.5 w-3.5" />
          New Research Brief
        </button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-[10px] border border-[#DC2626]/30 bg-red-50/70 px-4 py-2.5 text-[12.5px] font-medium text-[#DC2626]"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-[11.5px] font-semibold underline hover:text-red-800"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-[10px] border border-[#DCE5F2] bg-white px-3.5 py-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#667085]" />
          <input
            type="text"
            aria-label="Search saved briefs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved briefs by title, topic, or region..."
            className="h-9 w-full rounded-[9px] border border-[#DCE5F2] bg-[#F5F7FC] pr-3 pl-9 text-[13px] text-[#101828] focus:border-[#175CD3] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-9 rounded-[9px] border border-[#DCE5F2] bg-[#F5F7FC] px-3 text-[12.5px] font-medium text-[#101828] focus:border-[#175CD3] focus:outline-none"
        >
          <option value="ALL">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by completion status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-[9px] border border-[#DCE5F2] bg-[#F5F7FC] px-3 text-[12.5px] font-medium text-[#101828] focus:border-[#175CD3] focus:outline-none"
        >
          <option value="ALL">All Statuses</option>
          <option value="completed">Completed</option>
          <option value="partial">Partial / Review</option>
          <option value="insufficient_evidence">Insufficient Evidence</option>
        </select>
      </div>

      {/* Live Saved Briefs */}
      <section aria-label="Saved live research briefs" className="space-y-3">
        <h2 className="text-[14px] font-semibold text-[#0B234B]">
          Saved Live Research History ({filteredLive.length})
        </h2>

        {savedBriefs.length === 0 ? (
          <div className="rounded-[12px] border border-[#DCE5F2] bg-white p-8 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[10px] bg-[#EAF2FF] text-[#175CD3]">
              <FileText className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-[16px] font-semibold text-[#0B234B]">
              No Live Research Briefs Saved Yet
            </h3>
            <p className="mx-auto mt-1 max-w-md text-[13px] text-[#667085]">
              When you generate a live brief in the Research Workspace, it is automatically stored
              in your local SQLite database for future reopening and export.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('workspace')}
              className="mt-4 inline-flex h-9 items-center gap-2 rounded-[10px] bg-[#175CD3] px-4 text-[12.5px] font-semibold text-white hover:bg-[#1248A8]"
            >
              Go to Research Workspace
            </button>
          </div>
        ) : filteredLive.length === 0 ? (
          <div className="rounded-[12px] border border-[#DCE5F2] bg-white p-6 text-center text-[13px] text-[#667085]">
            No saved briefs match your current search or filter criteria.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5">
            {filteredLive.map((brief) => {
              const st = statusLabel(brief.completionStatus);
              return (
                <article
                  key={brief.id}
                  className="flex flex-col justify-between gap-4 rounded-[12px] border border-[#DCE5F2] bg-white p-4 shadow-[0_1px_2px_rgba(11,35,75,0.03)] sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#667085]">
                      <span className="font-medium text-[#175CD3]">{brief.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{brief.geographicScope}</span>
                      <span aria-hidden="true">·</span>
                      <span>{brief.generatedAt}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${st.cls}`}>{st.text}</span>
                    </div>
                    <h3 className="font-serif-display mt-1 text-[18px] font-bold text-[#0B234B]">
                      {brief.title}
                    </h3>
                    <p className="mt-0.5 line-clamp-1 text-[12.5px] text-[#667085]">
                      {brief.topic}
                    </p>
                    <p className="font-mono-tabular mt-2 text-[12px] text-[#101828]">
                      {brief.metrics.sourcesRetrieved} Sources · {brief.metrics.claimsVerified}/
                      {brief.metrics.claimsAnalysed} Claims Verified · {brief.metrics.needsReview}{' '}
                      Needs Review
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenBrief(brief);
                        onNavigate('workspace');
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-[#175CD3] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#1248A8]"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExportPdf(brief)}
                      disabled={downloadingPdfId === brief.id}
                      className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-[#DCE5F2] bg-white px-3 text-[12px] font-medium text-[#101828] hover:bg-[#F5F7FC] disabled:opacity-60"
                    >
                      <Download className="h-3.5 w-3.5 text-[#175CD3]" />
                      {downloadingPdfId === brief.id ? 'Exporting...' : 'PDF'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExportMd(brief)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-[#DCE5F2] bg-white px-3 text-[12px] font-medium text-[#101828] hover:bg-[#F5F7FC]"
                    >
                      <Code2 className="h-3.5 w-3.5 text-[#175CD3]" />
                      MD
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(brief.id)}
                      aria-label={`Delete brief ${brief.title}`}
                      className="inline-flex h-9 items-center justify-center rounded-[9px] border border-[#DCE5F2] bg-white px-2.5 text-[#DC2626] hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Separate Demonstration Fixture Section */}
      <section
        aria-label="Demonstration fixture brief"
        className="border-t border-[#DCE5F2] pt-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-[#0B234B]">
            Reference Demonstration Fixture (Separate from Live History)
          </h2>
        </div>

        <article className="mt-3 flex flex-col justify-between gap-4 rounded-[12px] border border-[#DCE5F2] bg-[#EAF2FF]/45 p-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#667085]">
              <span className="font-semibold text-[#D97706]">Demo Fixture</span>
              <span aria-hidden="true">·</span>
              <span>{demoBrief.category}</span>
              <span aria-hidden="true">·</span>
              <span>{demoBrief.geographicScope}</span>
              <span aria-hidden="true">·</span>
              <span>{demoBrief.generatedAt}</span>
            </div>
            <h3 className="font-serif-display mt-1 text-[18px] font-bold text-[#0B234B]">
              {demoBrief.title}
            </h3>
            <p className="font-mono-tabular mt-1 text-[12px] text-[#101828]">
              {demoBrief.metrics.sourcesRetrieved} Sources · {demoBrief.metrics.claimsVerified}/
              {demoBrief.metrics.claimsAnalysed} Claims Verified · {demoBrief.metrics.needsReview}{' '}
              Needs Review
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onOpenBrief(demoBrief);
                onNavigate('workspace');
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-[#175CD3] bg-white px-3.5 text-[12.5px] font-semibold text-[#175CD3] hover:bg-[#EAF2FF]"
            >
              <span>Inspect in Workspace</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleExportPdf(demoBrief)}
              disabled={downloadingPdfId === demoBrief.id}
              className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-[#DCE5F2] bg-white px-3 text-[12px] font-medium text-[#101828] hover:bg-[#F5F7FC] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5 text-[#175CD3]" />
              {downloadingPdfId === demoBrief.id ? 'Exporting...' : 'PDF'}
            </button>
          </div>
        </article>
      </section>

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B234B]/45 p-4"
        >
          <div className="w-full max-w-md rounded-[14px] border border-[#DCE5F2] bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-[#DC2626]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 id="delete-modal-title" className="text-[16px] font-semibold text-[#0B234B]">
                  Delete Saved Research Brief?
                </h3>
                <p className="mt-1 text-[13px] text-[#667085]">
                  This permanently removes the brief and its associated SQLite record. This action
                  cannot be undone.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="h-9 rounded-[9px] border border-[#DCE5F2] bg-white px-4 text-[12.5px] font-medium text-[#101828] hover:bg-[#F5F7FC]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="h-9 rounded-[9px] bg-[#DC2626] px-4 text-[12.5px] font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete Brief'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
