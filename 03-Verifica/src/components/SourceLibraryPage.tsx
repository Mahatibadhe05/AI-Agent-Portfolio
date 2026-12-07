import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Database,
  ExternalLink,
  FileText,
  Info,
  Layers,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { sanitizeSafeExternalUrl } from '../lib/citationEngine';
import type {
  KbChunkRecord,
  KbDocumentRecord,
  KbSearchResponse,
  ResearchBrief,
  SourceAuthorityTier,
  SourceRecord,
} from '../types/verifica';

interface SourceLibraryPageProps {
  activeBrief: ResearchBrief | null;
  savedBriefs: ResearchBrief[];
  onSelectSource: (source: SourceRecord) => void;
}

const CATEGORIES: SourceAuthorityTier[] = [
  'Government & Official',
  'Research Institution',
  'Industry Association',
  'Financial & Market Intelligence',
  'News & Trade Media',
];

interface KbStats {
  fts5Enabled: boolean;
  totalDocuments: number;
  totalPages: number;
  usablePages: number;
  emptyPages: number;
  totalChunks: number;
}

export const SourceLibraryPage: React.FC<SourceLibraryPageProps> = ({
  activeBrief,
  savedBriefs,
  onSelectSource,
}) => {
  const [scope, setScope] = useState<'active' | 'all' | 'kb'>('active');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'citation' | 'publisher' | 'claims'>('citation');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Local Knowledge Base state
  const [kbDocs, setKbDocs] = useState<KbDocumentRecord[]>([]);
  const [kbStats, setKbStats] = useState<KbStats | null>(null);
  const [kbLoading, setKbLoading] = useState(false);
  const [kbReindexing, setKbReindexing] = useState(false);
  const [kbError, setKbError] = useState<string | null>(null);

  // Local evidence search state
  const [kbQuery, setKbQuery] = useState('');
  const [kbPublisher, setKbPublisher] = useState('ALL');
  const [kbYear, setKbYear] = useState('ALL');
  const [kbTopK, setKbTopK] = useState(5);
  const [kbNumericOnly, setKbNumericOnly] = useState(false);
  const [kbSearching, setKbSearching] = useState(false);
  const [kbSearchResult, setKbSearchResult] = useState<KbSearchResponse | null>(null);
  const [expandedDocWarnings, setExpandedDocWarnings] = useState<string | null>(null);
  const [inspectedDocId, setInspectedDocId] = useState<string | null>(null);
  const [inspectedChunks, setInspectedChunks] = useState<KbChunkRecord[]>([]);
  const [loadingPassages, setLoadingPassages] = useState(false);

  const loadKbDocuments = useCallback(async () => {
    setKbLoading(true);
    setKbError(null);
    try {
      const resp = await fetch('/api/kb/documents');
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Failed to load local knowledge base.');
      setKbDocs(data.documents || []);
      setKbStats(data.stats || null);
    } catch (err) {
      setKbError(err instanceof Error ? err.message : 'Failed to load local knowledge base.');
    } finally {
      setKbLoading(false);
    }
  }, []);

  useEffect(() => {
    loadKbDocuments();
  }, [loadKbDocuments]);

  const handleReindexKb = async () => {
    if (kbReindexing) return;
    setKbReindexing(true);
    setKbError(null);
    try {
      const resp = await fetch('/api/kb/reindex', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: false }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Failed to re-index local PDFs.');
      await loadKbDocuments();
    } catch (err) {
      setKbError(err instanceof Error ? err.message : 'Failed to re-index local PDFs.');
    } finally {
      setKbReindexing(false);
    }
  };

  const handleKbSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = kbQuery.trim();
    if (!q || kbSearching) return;
    setKbSearching(true);
    setKbError(null);
    try {
      const params = new URLSearchParams({ q, topK: String(kbTopK) });
      if (kbPublisher !== 'ALL') params.set('publisher', kbPublisher);
      if (kbYear !== 'ALL') params.set('year', kbYear);
      if (kbNumericOnly) params.set('numericOnly', 'true');
      const resp = await fetch(`/api/kb/search?${params.toString()}`);
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Evidence search failed.');
      setKbSearchResult(data as KbSearchResponse);
    } catch (err) {
      setKbError(err instanceof Error ? err.message : 'Evidence search failed.');
    } finally {
      setKbSearching(false);
    }
  };

  const handleInspectPassages = async (docId: string) => {
    if (inspectedDocId === docId) {
      setInspectedDocId(null);
      setInspectedChunks([]);
      return;
    }
    setInspectedDocId(docId);
    setLoadingPassages(true);
    setKbError(null);
    try {
      const resp = await fetch(`/api/kb/documents/${encodeURIComponent(docId)}/passages`);
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Failed to load document passages.');
      setInspectedChunks(data.chunks || []);
    } catch (err) {
      setKbError(err instanceof Error ? err.message : 'Failed to load document passages.');
    } finally {
      setLoadingPassages(false);
    }
  };

  const kbPublishers = useMemo(
    () => Array.from(new Set(kbDocs.map((d) => d.publisher))).sort(),
    [kbDocs]
  );
  const kbYears = useMemo(
    () =>
      Array.from(
        new Set(
          kbDocs
            .map((d) => d.publicationYear)
            .filter((y): y is number => typeof y === 'number')
        )
      ).sort((a, b) => b - a),
    [kbDocs]
  );

  const sourcePool = useMemo(() => {
    if (scope === 'active') {
      return activeBrief?.sources || [];
    }
    const map = new Map<string, SourceRecord>();
    const allBriefs = [
      ...(activeBrief ? [activeBrief] : []),
      ...savedBriefs,
    ];
    for (const b of allBriefs) {
      for (const s of b.sources) {
        if (!map.has(`${b.id}:${s.id}`)) {
          map.set(`${b.id}:${s.id}`, s);
        }
      }
    }
    return Array.from(map.values());
  }, [scope, activeBrief, savedBriefs]);

  const duplicateCount = sourcePool.filter((s) => s.retrievalStatus === 'duplicate').length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sourcePool.filter((s) => {
      if (categoryFilter !== 'ALL' && s.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && s.retrievalStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.publisher.toLowerCase().includes(q) ||
        s.domain.toLowerCase().includes(q) ||
        s.excerpts.some((ex) => ex.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'publisher') return a.publisher.localeCompare(b.publisher);
      if (sortBy === 'claims')
        return b.associatedClaimIds.length - a.associatedClaimIds.length;
      return a.citationNumber - b.citationNumber;
    });
  }, [sourcePool, search, categoryFilter, statusFilter, sortBy]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif-display text-[26px] leading-tight font-bold text-[#0B234B] sm:text-[30px]">
            Source Library
          </h1>
          <p className="mt-0.5 text-[13.5px] text-[#667085]">
            Retrieved primary, government, institutional, and market intelligence sources with
            deduplication and excerpt traceability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-[9px] border border-[#DCE5F2] bg-white p-1">
          <button
            type="button"
            onClick={() => setScope('active')}
            className={`rounded-[7px] px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
              scope === 'active'
                ? 'bg-[#175CD3] text-white'
                : 'text-[#667085] hover:text-[#0B234B]'
            }`}
          >
            Active Brief ({activeBrief?.sources.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`rounded-[7px] px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
              scope === 'all'
                ? 'bg-[#175CD3] text-white'
                : 'text-[#667085] hover:text-[#0B234B]'
            }`}
          >
            All Stored Sources
          </button>
          <button
            type="button"
            onClick={() => setScope('kb')}
            className={`inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
              scope === 'kb'
                ? 'bg-[#175CD3] text-white'
                : 'text-[#667085] hover:text-[#0B234B]'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>Local Knowledge Base ({kbDocs.length})</span>
          </button>
        </div>
      </div>

      {scope === 'kb' ? (
        <div className="space-y-4">
          {/* Epistemic notice */}
          <div className="flex items-start gap-2 rounded-[10px] border border-[#DCE5F2] bg-[#F5F8FF] px-4 py-2.5 text-[12px] text-[#0B234B]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#175CD3]" />
            <span>
              <strong>Local Knowledge Base (Offline PDF Index):</strong> Passages below are raw
              excerpts extracted from local research PDFs in <code className="font-mono-tabular">data/sources</code>.
              Lexical BM25 relevance scores reflect keyword matching—not factual claim verification.
            </span>
          </div>

          {kbError && (
            <div
              role="alert"
              className="rounded-[10px] border border-[#DC2626]/30 bg-red-50/70 px-4 py-2.5 text-[12.5px] font-medium text-[#DC2626]"
            >
              {kbError}
            </div>
          )}

          {/* KB Summary Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#DCE5F2] bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-4 text-[12.5px] text-[#667085]">
              <span>
                <strong className="font-mono-tabular text-[#0B234B]">{kbStats?.totalDocuments ?? kbDocs.length}</strong>{' '}
                Indexed PDFs
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-mono-tabular text-[#0B234B]">{kbStats?.usablePages ?? 0}</strong> /{' '}
                <span className="font-mono-tabular">{kbStats?.totalPages ?? 0}</span> Usable Pages
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-mono-tabular text-[#0B234B]">{kbStats?.totalChunks ?? 0}</strong>{' '}
                Evidence Chunks
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[12px]">
                Engine: <strong className="text-[#175CD3]">{kbStats?.fts5Enabled ? 'SQLite FTS5 (BM25)' : 'Lexical Fallback'}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={handleReindexKb}
              disabled={kbReindexing || kbLoading}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-[8px] border border-[#DCE5F2] bg-[#F5F7FC] px-3 text-[12px] font-semibold text-[#0B234B] hover:bg-[#EAF2FF] disabled:opacity-60"
            >
              {kbReindexing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#175CD3]" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-[#175CD3]" />
              )}
              <span>{kbReindexing ? 'Syncing PDFs...' : 'Sync / Re-index Folder'}</span>
            </button>
          </div>

          {/* Local Evidence Search Bar */}
          <form
            onSubmit={handleKbSearch}
            className="space-y-2.5 rounded-[12px] border border-[#DCE5F2] bg-white p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-[14px] font-semibold text-[#0B234B]">
                <Search className="h-4 w-4 text-[#175CD3]" />
                Local Evidence Passage Search
              </h2>
              <span className="text-[11.5px] text-[#667085]">
                Supports phrases (<code className="font-mono-tabular">"electric three-wheeler"</code>) and domain synonyms
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#667085]" />
                <input
                  type="text"
                  aria-label="Search local PDF evidence"
                  value={kbQuery}
                  onChange={(e) => setKbQuery(e.target.value)}
                  placeholder="e.g., India EV sales 2024, FAME-II allocation, e-3W growth, public charging targets..."
                  className="h-9.5 w-full rounded-[9px] border border-[#DCE5F2] bg-[#F5F7FC] pr-3 pl-9 text-[13px] text-[#101828] focus:border-[#175CD3] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={kbSearching || !kbQuery.trim()}
                className="inline-flex h-9.5 items-center justify-center gap-1.5 rounded-[9px] bg-[#175CD3] px-4 text-[12.5px] font-semibold text-white hover:bg-[#1248A8] disabled:opacity-60 whitespace-nowrap"
              >
                {kbSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                <span>Search Passages</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-[12px]">
              <select
                aria-label="Filter evidence by publisher"
                value={kbPublisher}
                onChange={(e) => setKbPublisher(e.target.value)}
                className="h-8.5 rounded-[8px] border border-[#DCE5F2] bg-[#F5F7FC] px-2.5 font-medium text-[#101828]"
              >
                <option value="ALL">All Publishers</option>
                {kbPublishers.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter evidence by publication year"
                value={kbYear}
                onChange={(e) => setKbYear(e.target.value)}
                className="h-8.5 rounded-[8px] border border-[#DCE5F2] bg-[#F5F7FC] px-2.5 font-medium text-[#101828]"
              >
                <option value="ALL">All Years</option>
                {kbYears.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>

              <select
                aria-label="Top-K results"
                value={kbTopK}
                onChange={(e) => setKbTopK(Number(e.target.value))}
                className="h-8.5 rounded-[8px] border border-[#DCE5F2] bg-[#F5F7FC] px-2.5 font-medium text-[#101828]"
              >
                <option value={5}>Top 5</option>
                <option value={10}>Top 10</option>
                <option value={15}>Top 15</option>
              </select>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#DCE5F2] bg-[#F5F7FC] px-2.5 py-1.5 font-medium text-[#101828]">
                <input
                  type="checkbox"
                  checked={kbNumericOnly}
                  onChange={(e) => setKbNumericOnly(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#175CD3]"
                />
                <span>Numeric figures only</span>
              </label>
            </div>
          </form>

          {/* Search Results */}
          {kbSearchResult && (
            <section aria-label="Local evidence search results" className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#667085]">
                <span>{kbSearchResult.message}</span>
                <span className="font-mono-tabular">{kbSearchResult.latencyMs}ms</span>
              </div>

              {kbSearchResult.noEvidence ? (
                <div className="rounded-[12px] border border-[#DCE5F2] bg-white p-6 text-center">
                  <p className="text-[14px] font-semibold text-[#0B234B]">
                    No Matching Evidence Passages Found
                  </p>
                  <p className="mt-1 text-[12.5px] text-[#667085]">
                    {kbSearchResult.message}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {kbSearchResult.results.map((res) => (
                    <article
                      key={res.evidenceId}
                      className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 shadow-[0_1px_2px_rgba(11,35,75,0.03)]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[#667085]">
                            <span className="font-mono-tabular font-semibold text-[#175CD3]">
                              {res.evidenceId}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#0B234B]">
                              PDF p. {res.pageNumber}
                              {res.pageLabel && res.pageLabel !== String(res.pageNumber)
                                ? ` (printed: ${res.pageLabel})`
                                : ''}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{res.publisher}</span>
                            <span aria-hidden="true">·</span>
                            <span>{res.publicationYear ?? 'Year unknown'}</span>
                          </div>
                          <h3 className="mt-1 text-[14px] font-semibold text-[#0B234B]">
                            {res.documentTitle}
                          </h3>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <span
                            title="Lexical BM25 relevance score (not factual verification confidence)"
                            className="font-mono-tabular rounded-[6px] border border-[#DCE5F2] bg-[#F5F7FC] px-2 py-1 text-[11px] font-semibold text-[#0B234B]"
                          >
                            Lexical score: {res.retrievalScore}
                          </span>
                          <a
                            href={`/api/kb/documents/${encodeURIComponent(res.docId)}/pdf#page=${res.pageNumber}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-7.5 items-center gap-1 rounded-[7px] border border-[#175CD3]/30 bg-[#EAF2FF] px-2.5 text-[11.5px] font-semibold text-[#175CD3] hover:bg-[#175CD3] hover:text-white"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            <span>Open PDF p. {res.pageNumber}</span>
                          </a>
                        </div>
                      </div>

                      <blockquote className="mt-2.5 rounded-[8px] border border-[#E6ECF5] bg-[#F8FAFD] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#1D2939]">
                        “{res.originalPassage}”
                      </blockquote>

                      {(res.warnings.length > 0 || res.overlapNote) && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#D97706]">
                          {res.warnings.map((w) => (
                            <span
                              key={w}
                              className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 font-medium"
                            >
                              <AlertTriangle className="h-3 w-3" />
                              {w.replace(/_/g, ' ')}
                            </span>
                          ))}
                          {res.overlapNote && (
                            <span className="text-[#667085]">{res.overlapNote}</span>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Indexed Documents Inventory */}
          <section aria-label="Indexed PDF documents" className="space-y-3">
            <h2 className="text-[14px] font-semibold text-[#0B234B]">
              Indexed Research Documents ({kbDocs.length})
            </h2>

            {kbLoading ? (
              <div className="rounded-[12px] border border-[#DCE5F2] bg-white p-6 text-center text-[13px] text-[#667085]">
                Loading indexed documents...
              </div>
            ) : kbDocs.length === 0 ? (
              <div className="rounded-[12px] border border-[#DCE5F2] bg-white p-8 text-center">
                <FileText className="mx-auto h-7 w-7 text-[#175CD3]" />
                <p className="mt-2 text-[14px] font-semibold text-[#0B234B]">
                  No Local PDFs Indexed Yet
                </p>
                <p className="mt-1 text-[12.5px] text-[#667085]">
                  Place PDFs in <code className="font-mono-tabular">data/sources</code> and click Sync / Re-index Folder.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {kbDocs.map((doc) => {
                  const safeDocUrl = sanitizeSafeExternalUrl(doc.officialUrl);
                  const showWarnings = expandedDocWarnings === doc.docId;
                  const showPassages = inspectedDocId === doc.docId;

                  return (
                    <article
                      key={doc.docId}
                      className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 shadow-[0_1px_2px_rgba(11,35,75,0.03)]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[#667085]">
                            <span className="font-mono-tabular font-semibold text-[#175CD3]">
                              {doc.docId}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{doc.publisher}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Year: {doc.publicationYear ?? 'unknown'}
                              {doc.publicationDate !== 'unknown'
                                ? ` (${doc.publicationDate})`
                                : ''}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">
                              {doc.pageCount} pages ({doc.usablePages} usable, {doc.emptyPages} empty) · {doc.chunkCount} chunks
                            </span>
                          </div>

                          <h3 className="mt-1 text-[15px] font-semibold text-[#0B234B]">
                            {doc.title}
                          </h3>

                          <p className="mt-0.5 text-[12px] text-[#667085]">
                            File: <span className="font-mono-tabular">{doc.filename}</span> · Official URL:{' '}
                            {safeDocUrl ? (
                              <a
                                href={safeDocUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#175CD3] hover:underline"
                              >
                                <span>{safeDocUrl}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : (
                              <span>{doc.officialUrl}</span>
                            )}
                          </p>
                          {doc.overlapNote && (
                            <p className="mt-1 text-[11.5px] text-[#175CD3]">{doc.overlapNote}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <span
                            className={`text-[12px] font-semibold capitalize ${
                              doc.extractionStatus === 'completed'
                                ? 'text-[#15803D]'
                                : doc.extractionStatus === 'partial'
                                ? 'text-[#D97706]'
                                : 'text-[#DC2626]'
                            }`}
                          >
                            {doc.extractionStatus}
                          </span>

                          <a
                            href={`/api/kb/documents/${encodeURIComponent(doc.docId)}/pdf#page=1`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-[#DCE5F2] bg-[#F5F7FC] px-2.5 text-[12px] font-medium text-[#0B234B] hover:bg-[#EAF2FF]"
                          >
                            <BookOpen className="h-3.5 w-3.5 text-[#175CD3]" />
                            <span>Open PDF</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => handleInspectPassages(doc.docId)}
                            className="h-8 rounded-[8px] border border-[#DCE5F2] bg-white px-2.5 text-[12px] font-medium text-[#0B234B] hover:bg-[#F5F7FC]"
                          >
                            {showPassages ? 'Hide Passages' : 'Inspect Passages'}
                          </button>

                          {doc.warnings.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedDocWarnings(showWarnings ? null : doc.docId)
                              }
                              className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-amber-200 bg-amber-50/60 px-2.5 text-[12px] font-medium text-[#D97706]"
                            >
                              <AlertTriangle className="h-3.5 w-3.5" />
                              <span>Warnings ({doc.warnings.length})</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {showWarnings && doc.warnings.length > 0 && (
                        <ul className="mt-3 space-y-1 border-t border-[#DCE5F2] pt-2.5 text-[12px] text-[#667085]">
                          {doc.warnings.map((w, idx) => (
                            <li key={idx}>· {w}</li>
                          ))}
                        </ul>
                      )}

                      {showPassages && (
                        <div className="mt-3 space-y-2 border-t border-[#DCE5F2] pt-3">
                          {loadingPassages ? (
                            <p className="text-[12.5px] text-[#667085]">Loading extracted passages...</p>
                          ) : (
                            <>
                              <p className="text-[11.5px] font-medium text-[#667085]">
                                Showing first {Math.min(inspectedChunks.length, 15)} of {doc.chunkCount} indexed chunks (raw extracted text, unverified):
                              </p>
                              <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
                                {inspectedChunks.slice(0, 15).map((ch) => (
                                  <div
                                    key={ch.evidenceId}
                                    className="rounded-[8px] border border-[#E6ECF5] bg-[#F8FAFD] p-2.5 text-[12px]"
                                  >
                                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#667085]">
                                      <span className="font-mono-tabular font-semibold text-[#175CD3]">
                                        {ch.evidenceId} · PDF p. {ch.pageNumber}
                                        {ch.pageLabel && ch.pageLabel !== String(ch.pageNumber)
                                          ? ` (${ch.pageLabel})`
                                          : ''}
                                      </span>
                                      <a
                                        href={`/api/kb/documents/${encodeURIComponent(doc.docId)}/pdf#page=${ch.pageNumber}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="font-medium text-[#175CD3] hover:underline"
                                      >
                                        Open p. {ch.pageNumber}
                                      </a>
                                    </div>
                                    <p className="mt-1 leading-relaxed text-[#1D2939]">
                                      {ch.originalPassage}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-[10px] border border-[#DCE5F2] bg-white px-3.5 py-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#667085]" />
          <input
            type="text"
            aria-label="Search source library"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Source ID, title, publisher, domain, or excerpt..."
            className="h-9 w-full rounded-[9px] border border-[#DCE5F2] bg-[#F5F7FC] pr-3 pl-9 text-[13px] text-[#101828] focus:border-[#175CD3] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by source category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-9 rounded-[9px] border border-[#DCE5F2] bg-[#F5F7FC] px-3 text-[12.5px] font-medium text-[#101828] focus:border-[#175CD3] focus:outline-none"
        >
          <option value="ALL">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by retrieval status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-[9px] border border-[#DCE5F2] bg-[#F5F7FC] px-3 text-[12.5px] font-medium text-[#101828] focus:border-[#175CD3] focus:outline-none"
        >
          <option value="ALL">All Statuses</option>
          <option value="verified">Verified</option>
          <option value="partial">Partial</option>
          <option value="duplicate">Duplicate</option>
          <option value="inaccessible">Inaccessible</option>
        </select>

        <div className="flex items-center gap-1.5">
          <ArrowUpDown className="h-4 w-4 text-[#667085]" />
          <select
            aria-label="Sort sources"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'citation' | 'publisher' | 'claims')}
            className="h-9 rounded-[9px] border border-[#DCE5F2] bg-[#F5F7FC] px-3 text-[12.5px] font-medium text-[#101828] focus:border-[#175CD3] focus:outline-none"
          >
            <option value="citation">Sort: Citation #</option>
            <option value="publisher">Sort: Publisher A–Z</option>
            <option value="claims">Sort: Most Claims</option>
          </select>
        </div>
      </div>

      <p className="text-[12.5px] text-[#667085]">
        Showing <strong className="text-[#0B234B]">{filtered.length}</strong> source record(s)
        {duplicateCount > 0 ? ` · ${duplicateCount} duplicate(s) merged without double-counting` : ''}
        . Source reputation alone never verifies a claim—each assertion must match supporting excerpts.
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-[12px] border border-[#DCE5F2] bg-white p-8 text-center">
          <Layers className="mx-auto h-7 w-7 text-[#175CD3]" />
          <h3 className="mt-3 text-[15.5px] font-semibold text-[#0B234B]">
            No Sources Found
          </h3>
          <p className="mt-1 text-[13px] text-[#667085]">
            Run a research query or load the demo brief to inspect retrieved sources.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((src, idx) => {
            const rowKey = `${src.id}-${idx}`;
            const isExpanded = expandedId === rowKey;
            return (
              <article
                key={rowKey}
                className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 shadow-[0_1px_2px_rgba(11,35,75,0.03)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#667085]">
                      <span className="font-mono-tabular font-semibold text-[#175CD3]">
                        {src.id} · [{src.citationNumber}]
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{src.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {src.publicationDate ? `Published ${src.publicationDate}` : 'Date n/a'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Retrieved {src.retrievalDate}</span>
                    </div>

                    <h3 className="mt-1 text-[15px] font-semibold text-[#0B234B]">
                      {src.title}
                    </h3>
                    <p className="mt-0.5 text-[12.5px] text-[#667085]">
                      <strong className="text-[#101828]">{src.publisher}</strong> ·{' '}
                      {(() => {
                        const safeUrl = sanitizeSafeExternalUrl(src.url);
                        if (!safeUrl) {
                          return (
                            <span className="text-[#DC2626]" title="Blocked or invalid external URL">
                              {src.domain} (unverified URL)
                            </span>
                          );
                        }
                        return (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#175CD3] hover:underline"
                          >
                            <span>{src.domain}</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        );
                      })()}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`text-[12px] font-semibold capitalize ${
                        src.retrievalStatus === 'verified'
                          ? 'text-[#15803D]'
                          : src.retrievalStatus === 'partial'
                          ? 'text-[#D97706]'
                          : 'text-[#DC2626]'
                      }`}
                    >
                      {src.retrievalStatus}
                    </span>

                    <button
                      type="button"
                      onClick={() => onSelectSource(src)}
                      className="h-8 rounded-[8px] border border-[#DCE5F2] bg-[#F5F7FC] px-3 text-[12px] font-medium text-[#0B234B] hover:bg-[#EAF2FF]"
                    >
                      Inspect Details
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : rowKey)}
                      aria-expanded={isExpanded}
                      className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-[#DCE5F2] bg-white px-2.5 text-[12px] text-[#667085] hover:text-[#0B234B]"
                    >
                      <span>Excerpts ({src.excerpts.length})</span>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3 space-y-2 border-t border-[#DCE5F2] pt-3">
                    {src.duplicateOf && (
                      <p className="text-[12px] font-medium text-[#D97706]">
                        Marked duplicate of {src.duplicateOf} — excluded from unique source count.
                      </p>
                    )}
                    {src.excerpts.map((ex, i) => (
                      <p
                        key={i}
                        className="rounded-[8px] bg-[#F5F7FC] px-3 py-2 text-[12.5px] leading-relaxed text-[#101828]"
                      >
                        “{ex}”
                      </p>
                    ))}
                    <p className="font-mono-tabular text-[11.5px] text-[#667085]">
                      Associated Claims:{' '}
                      {src.associatedClaimIds.length > 0
                        ? src.associatedClaimIds.join(', ')
                        : 'None directly linked'}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>
  );
};
