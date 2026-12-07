import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart2,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Layers,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatBriefAsMarkdown, sanitizeSafeExternalUrl } from '../lib/citationEngine';
import type {
  ClaimRecord,
  NavSection,
  ResearchBrief,
  ResearchErrorPayload,
  SourceRecord,
} from '../types/verifica';
import { CitationText } from './CitationText';

type ResultTab = 'brief' | 'sources' | 'fact-checks';

interface BriefPreviewProps {
  brief: ResearchBrief | null;
  isRunning: boolean;
  error: ResearchErrorPayload | null;
  onRetry: () => void;
  onLoadDemo: () => void;
  onSelectCitation: (source: SourceRecord) => void;
  onQuickPrompt: (topic: string) => void;
  onNavigate?: (nav: NavSection) => void;
}

export const BriefPreview: React.FC<BriefPreviewProps> = ({
  brief,
  isRunning,
  error,
  onRetry,
  onLoadDemo,
  onSelectCitation,
  onQuickPrompt,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<ResultTab>('brief');
  const [claimFilter, setClaimFilter] = useState<'ALL' | ClaimRecord['status']>('ALL');
  const [copied, setCopied] = useState(false);
  const [pdfDownloading, setPdfDownloading] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Reset to editorial brief tab when switching briefs
  useEffect(() => {
    setActiveTab('brief');
    setClaimFilter('ALL');
    setExportError(null);
  }, [brief?.id]);

  const canonicalSources = useMemo(
    () => (brief?.sources || []).filter((s) => s.retrievalStatus !== 'duplicate'),
    [brief]
  );

  const duplicateCount = useMemo(
    () => (brief?.sources || []).filter((s) => s.retrievalStatus === 'duplicate').length,
    [brief]
  );

  const sourceById = useMemo(
    () => new Map((brief?.sources || []).map((s) => [s.id, s])),
    [brief]
  );

  const filteredClaims = useMemo(() => {
    const all = brief?.claims || [];
    if (claimFilter === 'ALL') return all;
    return all.filter((c) => c.status === claimFilter);
  }, [brief, claimFilter]);

  const handleCopyBrief = async () => {
    if (!brief) return;
    const md = formatBriefAsMarkdown(brief);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = md;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleDownloadPdf = async () => {
    if (!brief || pdfDownloading) return;
    setPdfDownloading(true);
    setExportError(null);
    try {
      const resp = await fetch(`/api/briefs/${encodeURIComponent(brief.id)}/export/pdf`);
      if (!resp.ok) {
        let message = 'PDF generation failed.';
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
      setExportError(err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setPdfDownloading(false);
    }
  };

  const handleDownloadMarkdown = () => {
    if (!brief) return;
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
  };

  // Loading Skeleton State
  if (isRunning) {
    return (
      <section
        aria-label="Generating research brief"
        className="rounded-[10px] border border-[#DCE5F2] bg-white px-6 py-6 sm:px-8"
      >
        <div className="flex items-center justify-between border-b border-[#E6ECF5] pb-4">
          <div className="flex items-center gap-2.5">
            <FileText className="h-4.5 w-4.5 text-[#175CD3]" />
            <h2 className="text-[15px] font-semibold text-[#0B234B]">
              Synthesizing Evidence-Backed Brief...
            </h2>
          </div>
          <span className="text-[12px] font-medium text-[#175CD3]">Live Pipeline Running</span>
        </div>

        <div className="mt-6 space-y-5 animate-pulse">
          <div className="h-3.5 w-48 rounded bg-[#EAF2FF]" />
          <div className="h-8 w-3/4 rounded bg-[#EAF2FF]" />
          <div className="h-20 w-full rounded-[6px] bg-[#F5F7FC]" />
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="h-44 rounded-[6px] bg-[#F5F7FC]" />
            <div className="h-44 rounded-[6px] bg-[#F5F7FC]" />
          </div>
        </div>
      </section>
    );
  }

  // Error State
  if (error) {
    return (
      <section
        role="alert"
        className="rounded-[10px] border border-[#DC2626]/30 bg-white px-6 py-6"
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-red-50 text-[#DC2626]">
            <AlertCircle className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#DC2626]">
              {error.code.replace(/_/g, ' ')}
            </p>
            <h3 className="mt-0.5 text-[15.5px] font-semibold text-[#0B234B]">
              Research Pipeline Could Not Complete
            </h3>
            <p className="mt-1 text-[13.5px] leading-relaxed text-[#667085]">
              {error.message}
            </p>
            <p className="mt-1.5 text-[12px] text-[#667085]">
              Verifica never substitutes fabricated statistics when live retrieval fails.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {error.retryable && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-[#175CD3] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#1248A8]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Research
                </button>
              )}
              <button
                type="button"
                onClick={onLoadDemo}
                className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#DCE5F2] bg-white px-3.5 text-[12.5px] font-medium text-[#0B234B] hover:bg-[#F5F7FC]"
              >
                View Sample Verified Demo Brief
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // First-time Empty Workspace State
  if (!brief) {
    const sampleTopics = [
      'Indian electric vehicle market outlook, key growth drivers, challenges and forecasts.',
      'Global semiconductor foundry market capacity, revenue trends and 2025–2029 projections.',
      'India unified payments interface (UPI) transaction growth and merchant adoption trends.',
    ];

    return (
      <section
        aria-label="Empty research workspace"
        className="rounded-[10px] border border-[#DCE5F2] bg-white px-6 py-8 text-center"
      >
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EAF2FF] text-[#175CD3]">
          <Sparkles className="h-5 w-5" />
        </div>
        <h3 className="font-serif-display mt-3.5 text-[22px] font-bold text-[#0B234B]">
          Ready for Evidence-Backed Market Research
        </h3>
        <p className="mx-auto mt-1.5 max-w-xl text-[13.5px] leading-relaxed text-[#667085]">
          Enter any market topic above to retrieve grounded public sources, extract verifiable
          figures, run automated claim-level fact-checking, and export a one-page A4 brief.
        </p>

        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={onLoadDemo}
            className="inline-flex h-8.5 items-center gap-1.5 rounded-[8px] bg-[#175CD3] px-4 text-[12.5px] font-semibold text-white hover:bg-[#1248A8]"
          >
            <FileText className="h-3.5 w-3.5" />
            Load Demo Brief (India EV Market)
          </button>
        </div>

        <div className="mx-auto mt-6 max-w-xl border-t border-[#E6ECF5] pt-4 text-left">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#667085]">
            Suggested Research Prompts
          </p>
          <div className="mt-2 divide-y divide-[#E6ECF5] border-y border-[#E6ECF5]">
            {sampleTopics.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onQuickPrompt(t)}
                className="flex w-full items-center justify-between py-2.5 text-left text-[12.5px] text-[#101828] transition-colors hover:text-[#175CD3]"
              >
                <span className="pr-3">{t}</span>
                <span className="shrink-0 text-[11.5px] font-semibold text-[#175CD3]">
                  Use prompt
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const hasChartData = brief.chartData.length >= 2;
  const totalClaims = brief.metrics.claimsAnalysed;
  const supported = brief.metrics.claimsVerified;
  const needsReview = brief.metrics.needsReview;
  const unsupported = brief.metrics.unsupported;

  const pct = (n: number) =>
    totalClaims > 0 ? `${((n / totalClaims) * 100).toFixed(1)}%` : '0%';

  const donutData =
    totalClaims > 0
      ? [
          { name: 'Supported', value: supported, color: '#0B234B' },
          { name: 'Needs Review', value: needsReview, color: '#60A5FA' },
          { name: 'Unsupported', value: unsupported, color: '#CBD5E1' },
        ].filter((d) => d.value > 0)
      : [{ name: 'Empty', value: 1, color: '#E2E8F0' }];

  const publisherMonogram = (publisher: string) => {
    const clean = publisher.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'SR';
    if (words[0].length <= 4 && words[0] === words[0].toUpperCase()) {
      return words[0].slice(0, 3);
    }
    return words
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  };

  const renderClaimStatus = (status: ClaimRecord['status']) => {
    if (status === 'supported') {
      return (
        <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#15803D] whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          Supported
        </span>
      );
    }
    if (status === 'needs_review') {
      return (
        <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#D97706] whitespace-nowrap">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Needs Review
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#DC2626] whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 shrink-0" />
        Unsupported
      </span>
    );
  };

  return (
    <section
      aria-labelledby="brief-section-heading"
      className="rounded-[10px] border border-[#DCE5F2] bg-white shadow-[0_1px_2px_rgba(11,35,75,0.03)]"
    >
      {/* Sticky Unified Result Tabs + Consolidated Export Toolbar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-t-[10px] border-b border-[#E6ECF5] bg-white/95 px-4 py-1 backdrop-blur-xs sm:px-6 sm:py-0">
        <div
          role="tablist"
          aria-label="Research output views"
          className="-mb-px flex items-center gap-4 overflow-x-auto sm:gap-5"
        >
          <button
            type="button"
            role="tab"
            id="tab-research-brief"
            aria-selected={activeTab === 'brief'}
            onClick={() => setActiveTab('brief')}
            className={`inline-flex items-center gap-1.5 border-b-2 py-2.5 text-[13px] transition-colors whitespace-nowrap shrink-0 sm:py-3 ${
              activeTab === 'brief'
                ? 'border-[#175CD3] font-semibold text-[#0B234B]'
                : 'border-transparent font-medium text-[#667085] hover:text-[#101828]'
            }`}
          >
            <FileText className="h-3.5 w-3.5 text-[#175CD3]" />
            <span>Research Brief</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-sources"
            aria-selected={activeTab === 'sources'}
            onClick={() => setActiveTab('sources')}
            className={`inline-flex items-center gap-1.5 border-b-2 py-2.5 text-[13px] transition-colors whitespace-nowrap shrink-0 sm:py-3 ${
              activeTab === 'sources'
                ? 'border-[#175CD3] font-semibold text-[#0B234B]'
                : 'border-transparent font-medium text-[#667085] hover:text-[#101828]'
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-[#175CD3]" />
            <span>Sources</span>
            <span className="font-mono-tabular text-[11.5px] text-[#667085]">
              ({canonicalSources.length})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-fact-checks"
            aria-selected={activeTab === 'fact-checks'}
            onClick={() => setActiveTab('fact-checks')}
            className={`inline-flex items-center gap-1.5 border-b-2 py-2.5 text-[13px] transition-colors whitespace-nowrap shrink-0 sm:py-3 ${
              activeTab === 'fact-checks'
                ? 'border-[#175CD3] font-semibold text-[#0B234B]'
                : 'border-transparent font-medium text-[#667085] hover:text-[#101828]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#175CD3]" />
            <span>Fact-Checks</span>
            <span className="font-mono-tabular text-[11.5px] text-[#667085]">
              ({brief.claims.length})
            </span>
          </button>
        </div>

        {/* Consolidated Export Toolbar */}
        <div
          role="toolbar"
          aria-label="Export research brief"
          className="my-1.5 inline-flex items-center divide-x divide-[#DCE5F2] rounded-[8px] border border-[#DCE5F2] bg-[#F8FAFD] sm:my-2"
        >
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={pdfDownloading}
            className="inline-flex h-7.5 items-center gap-1.5 rounded-l-[7px] px-2.5 text-[12px] font-medium text-[#101828] transition-colors hover:bg-white disabled:opacity-60 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#175CD3]" />
            <span>{pdfDownloading ? 'Exporting...' : 'PDF'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex h-7.5 items-center gap-1.5 px-2.5 text-[12px] font-medium text-[#101828] transition-colors hover:bg-white whitespace-nowrap"
          >
            <Code2 className="h-3.5 w-3.5 text-[#175CD3]" />
            <span>Markdown</span>
          </button>

          <button
            type="button"
            onClick={handleCopyBrief}
            className="inline-flex h-7.5 items-center gap-1.5 rounded-r-[7px] px-2.5 text-[12px] font-medium text-[#101828] transition-colors hover:bg-white whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#15803D]" />
                <span className="text-[#15803D]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#175CD3]" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {exportError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 border-b border-[#DC2626]/25 bg-red-50/80 px-4 py-2 text-[12px] font-medium text-[#DC2626] sm:px-6"
        >
          <span>Export error: {exportError}</span>
          <button
            type="button"
            onClick={() => setExportError(null)}
            className="text-[11.5px] font-semibold underline hover:text-red-800"
          >
            Dismiss
          </button>
        </div>
      )}

      {(brief.completionStatus === 'partial' ||
        brief.completionStatus === 'insufficient_evidence') && (
        <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50/70 px-4 py-2 text-[12px] text-amber-900 sm:px-6">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" />
          <span>
            {brief.completionStatus === 'insufficient_evidence'
              ? 'Limited evidence retrieved: this brief reports only substantiated excerpts and documents unresolved gaps.'
              : `${brief.metrics.needsReview} claim(s) require manual review and ${brief.metrics.unsupported} unsupported claim(s) were withheld from established takeaways.`}
          </span>
        </div>
      )}

      {/* TAB 1: Editorial Research Brief Document */}
      {activeTab === 'brief' && (
        <article
          role="tabpanel"
          aria-labelledby="tab-research-brief"
          className="px-5 py-5 sm:px-8 sm:py-6"
        >
          {/* Editorial Masthead (Unboxed metadata + Serif headline + Deck) */}
          <header className="pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#667085]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[#175CD3]">Market Intelligence Report</span>
                {brief.researchMode === 'local_kb' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="rounded bg-[#EAF2FF] px-1.5 py-0.5 text-[11px] font-semibold text-[#0B234B]">
                      Offline Local PDF KB
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{brief.category}</span>
                <span aria-hidden="true">·</span>
                <span>{brief.geographicScope}</span>
                <span aria-hidden="true">·</span>
                <span>{brief.timePeriod}</span>
              </div>
              <span className="font-mono-tabular text-[11.5px]">
                Generated {brief.generatedAt}
              </span>
            </div>

            <h2
              id="brief-section-heading"
              className="font-serif-display mt-2 text-[25px] leading-[1.18] font-bold tracking-tight text-[#0B234B] text-balance sm:text-[30px]"
            >
              {brief.title}
            </h2>
            <p className="mt-1.5 max-w-3xl text-[14px] leading-relaxed text-[#475467]">
              {brief.subtitle}
            </p>
          </header>

          {/* 1. Executive Summary (Placed before detailed findings) */}
          <section className="border-t border-[#E6ECF5] py-5">
            <h3 className="text-[12px] font-semibold tracking-[0.06em] text-[#175CD3] uppercase">
              Executive Summary
            </h3>
            <p className="mt-2 max-w-[78ch] text-[14.5px] leading-[1.7] text-[#1D2939]">
              <CitationText
                text={brief.executiveSummary}
                sources={brief.sources}
                onSelectCitation={onSelectCitation}
              />
            </p>
          </section>

          {/* 2. Key Takeaways + Market Trajectory Chart (Editorial Split without inner boxes) */}
          <section className="border-t border-[#E6ECF5] py-5">
            <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <h3 className="font-serif-display text-[17.5px] font-bold text-[#0B234B]">
                  Key Takeaways
                </h3>
                <ul className="mt-3 space-y-3">
                  {brief.keyTakeaways.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start gap-2.5 text-[13.5px] leading-[1.65] text-[#1D2939]"
                    >
                      <span
                        className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#175CD3]"
                        aria-hidden="true"
                      />
                      <span>
                        <CitationText
                          text={item.text}
                          sources={brief.sources}
                          onSelectCitation={onSelectCitation}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-6 lg:border-l lg:border-[#E6ECF5] lg:pl-7">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-serif-display text-[17.5px] font-bold text-[#0B234B]">
                    {brief.chartTitle}
                  </h3>
                  {hasChartData && (
                    <div className="flex items-center gap-3 text-[11px] text-[#667085]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-xs bg-[#3B82F6]" />
                        Historical / Est.
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-xs bg-[#0B234B]" />
                        Forecast
                      </span>
                    </div>
                  )}
                </div>

                {hasChartData ? (
                  <>
                    <div className="mt-3 h-[186px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={brief.chartData}
                          margin={{ top: 10, right: 8, left: -14, bottom: 2 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#E6ECF5"
                            vertical={false}
                          />
                          <XAxis
                            dataKey="period"
                            tick={{ fontSize: 11, fill: '#667085' }}
                            axisLine={{ stroke: '#DCE5F2' }}
                            tickLine={false}
                          />
                          <YAxis
                            tick={{ fontSize: 11, fill: '#667085' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            cursor={{ fill: '#EAF2FF', opacity: 0.4 }}
                            content={({ active, payload }) => {
                              if (!active || !payload?.length) return null;
                              const pt = payload[0].payload as ResearchBrief['chartData'][number];
                              return (
                                <div className="rounded-[8px] border border-[#DCE5F2] bg-white px-3 py-2 text-[12px] shadow-sm">
                                  <p className="font-semibold text-[#0B234B]">{pt.label}</p>
                                  <p className="font-mono-tabular mt-0.5 text-[#175CD3]">
                                    {pt.value} {pt.unit}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-[#667085]">
                                    {pt.seriesType === 'forecast'
                                      ? 'Forecast'
                                      : 'Historical / Est.'}{' '}
                                    · Source [{pt.citationNumber}]
                                  </p>
                                </div>
                              );
                            }}
                          />
                          <Bar dataKey="value" radius={[5, 5, 0, 0]} maxBarSize={46}>
                            {brief.chartData.map((entry, index) => (
                              <Cell
                                key={`cell-${index}`}
                                fill={entry.seriesType === 'forecast' ? '#0B234B' : '#3B82F6'}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <p className="mt-2 text-[11.5px] leading-snug text-[#667085]">
                      Unit: {brief.chartUnit}. {brief.chartNote}
                    </p>
                  </>
                ) : (
                  <div className="mt-3 flex h-[170px] flex-col items-center justify-center border border-dashed border-[#DCE5F2] bg-[#F8FAFD] p-4 text-center rounded-[8px]">
                    <BarChart2 className="h-5 w-5 text-[#667085]/70" />
                    <p className="mt-2 text-[12.5px] font-medium text-[#0B234B]">
                      Chart Not Rendered — Insufficient Comparable Time-Series Data
                    </p>
                    <p className="mt-1 max-w-sm text-[11.5px] text-[#667085]">
                      {brief.chartNote}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 3. Market Drivers & Challenges / Risks */}
          <section className="border-t border-[#E6ECF5] py-5">
            <div className="grid grid-cols-1 gap-7 md:grid-cols-2">
              <div>
                <h3 className="font-serif-display text-[17.5px] font-bold text-[#0B234B]">
                  Market Drivers
                </h3>
                <ul className="mt-2.5 space-y-2.5">
                  {brief.marketDrivers.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start gap-2.5 text-[13.5px] leading-[1.6] text-[#1D2939]"
                    >
                      <span
                        className="mt-[8px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#175CD3]"
                        aria-hidden="true"
                      />
                      <span>
                        <CitationText
                          text={item.text}
                          sources={brief.sources}
                          onSelectCitation={onSelectCitation}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="md:border-l md:border-[#E6ECF5] md:pl-7">
                <h3 className="font-serif-display text-[17.5px] font-bold text-[#0B234B]">
                  Challenges & Risks
                </h3>
                <ul className="mt-2.5 space-y-2.5">
                  {brief.challengesAndRisks.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start gap-2.5 text-[13.5px] leading-[1.6] text-[#1D2939]"
                    >
                      <span
                        className="mt-[8px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97706]"
                        aria-hidden="true"
                      />
                      <span>
                        <CitationText
                          text={item.text}
                          sources={brief.sources}
                          onSelectCitation={onSelectCitation}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* 4. Market Size Indicators & Future Outlook */}
          <section className="border-t border-[#E6ECF5] py-5">
            <div className="grid grid-cols-1 gap-7 md:grid-cols-2">
              <div>
                <h3 className="font-serif-display text-[17.5px] font-bold text-[#0B234B]">
                  Market Size & Growth Indicators
                </h3>
                {brief.marketSizeIndicators.length === 0 ? (
                  <p className="mt-2 text-[13px] text-[#667085]">
                    No additional quantitative indicators verified beyond key takeaways.
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-2">
                    {brief.marketSizeIndicators.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start gap-2 text-[13.5px] leading-[1.6] text-[#1D2939]"
                      >
                        <span aria-hidden="true" className="text-[#175CD3]">
                          •
                        </span>
                        <span>
                          <CitationText
                            text={item.text}
                            sources={brief.sources}
                            onSelectCitation={onSelectCitation}
                          />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="md:border-l md:border-[#E6ECF5] md:pl-7">
                <h3 className="font-serif-display text-[17.5px] font-bold text-[#0B234B]">
                  Future Outlook
                </h3>
                <p className="mt-2.5 text-[13.5px] leading-[1.68] text-[#1D2939]">
                  <CitationText
                    text={brief.futureOutlook}
                    sources={brief.sources}
                    onSelectCitation={onSelectCitation}
                  />
                </p>
              </div>
            </div>
          </section>

          {/* 5. Limitations & Verification Disclosures */}
          <section className="border-t border-[#E6ECF5] py-4">
            <h3 className="text-[11.5px] font-semibold tracking-[0.06em] text-[#667085] uppercase">
              Limitations & Verification Disclosures
            </h3>
            <ul className="mt-1.5 space-y-1">
              {brief.limitations.map((lim, i) => (
                <li key={i} className="text-[12.5px] leading-relaxed text-[#667085]">
                  · {lim}
                </li>
              ))}
            </ul>
          </section>

          {/* 6. Cited References */}
          <footer className="border-t border-[#E6ECF5] pt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11.5px] font-semibold tracking-[0.06em] text-[#0B234B] uppercase">
                Cited References ({canonicalSources.length})
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab('sources')}
                className="text-[12px] font-medium text-[#175CD3] hover:underline"
              >
                Inspect all sources
              </button>
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-x-8 gap-y-1.5 md:grid-cols-2">
              {canonicalSources.map((src) => (
                <div
                  key={src.id}
                  className="flex items-start justify-between gap-2 border-b border-[#E6ECF5]/70 py-1.5 text-[12.5px]"
                >
                  <button
                    type="button"
                    onClick={() => onSelectCitation(src)}
                    className="min-w-0 text-left leading-snug hover:text-[#175CD3]"
                  >
                    <span className="font-mono-tabular font-semibold text-[#175CD3]">
                      [{src.citationNumber}]
                    </span>{' '}
                    <span className="font-semibold text-[#0B234B]">{src.publisher}</span> —{' '}
                    <span className="text-[#475467]">{src.title}</span>
                  </button>
                  {(() => {
                    const safeUrl = sanitizeSafeExternalUrl(src.url);
                    if (!safeUrl) {
                      return (
                        <span
                          title="Blocked or invalid external URL"
                          className="mt-0.5 shrink-0 text-[11px] font-medium text-[#DC2626]"
                        >
                          Invalid URL
                        </span>
                      );
                    }
                    return (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open external source ${src.title}`}
                        className="mt-0.5 shrink-0 text-[#667085] hover:text-[#175CD3]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    );
                  })()}
                </div>
              ))}
            </div>
          </footer>
        </article>
      )}

      {/* TAB 2: Sources (Replaces right-rail Top Sources panel) */}
      {activeTab === 'sources' && (
        <div
          role="tabpanel"
          aria-labelledby="tab-sources"
          className="px-5 py-5 sm:px-8 sm:py-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF5] pb-4">
            <div>
              <h2 className="font-serif-display text-[21px] font-bold text-[#0B234B]">
                Cited Sources ({canonicalSources.length})
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#667085]">
                Verified primary, institutional, and industry references supporting this brief
                {duplicateCount > 0 ? ` · ${duplicateCount} duplicate URL(s) merged` : ''}
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('sources')}
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#175CD3] hover:underline"
              >
                <span>Open Full Source Library</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {canonicalSources.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-[#667085]">
              No retrieved sources available for this brief.
            </p>
          ) : (
            <div className="divide-y divide-[#E6ECF5]">
              {canonicalSources.map((src) => (
                <div
                  key={src.id}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-start"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[#DCE5F2] bg-[#F8FAFD] text-[11px] font-bold text-[#0B234B]">
                      {publisherMonogram(src.publisher)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[#667085]">
                        <span className="font-mono-tabular font-semibold text-[#175CD3]">
                          [{src.citationNumber}]
                        </span>
                        <span className="font-semibold text-[#0B234B]">{src.publisher}</span>
                        <span aria-hidden="true">·</span>
                        <span>{src.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{src.domain}</span>
                        {src.publicationDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{src.publicationDate}</span>
                          </>
                        )}
                      </div>

                      <h3 className="mt-1 text-[14px] font-semibold text-[#0B234B]">
                        {src.title}
                      </h3>

                      {src.excerpts[0] && (
                        <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-[#475467]">
                          “{src.excerpts[0]}”
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 sm:pt-0.5">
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
                      onClick={() => onSelectCitation(src)}
                      className="h-7.5 rounded-[7px] border border-[#DCE5F2] bg-[#F8FAFD] px-2.5 text-[12px] font-medium text-[#0B234B] hover:bg-[#EAF2FF]"
                    >
                      Inspect Evidence
                    </button>

                    {(() => {
                      const safeUrl = sanitizeSafeExternalUrl(src.url);
                      if (!safeUrl) {
                        return (
                          <span
                            title="Blocked or invalid external URL"
                            className="text-[11px] font-medium text-[#DC2626]"
                          >
                            Blocked URL
                          </span>
                        );
                      }
                      return (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${src.publisher} source`}
                          className="rounded-md p-1.5 text-[#667085] hover:bg-[#F5F7FC] hover:text-[#175CD3]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      );
                    })()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Fact-Checks (Replaces right-rail Fact-Check Summary panel) */}
      {activeTab === 'fact-checks' && (
        <div
          role="tabpanel"
          aria-labelledby="tab-fact-checks"
          className="px-5 py-5 sm:px-8 sm:py-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF5] pb-4">
            <div>
              <h2 className="font-serif-display text-[21px] font-bold text-[#0B234B]">
                Fact-Check Audit ({totalClaims} Claims)
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#667085]">
                Claim-level alignment verification across units, dates, geography, and retrieved
                excerpts
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('fact-checks')}
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#175CD3] hover:underline"
              >
                <span>Open Full Audit Table</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Summary Donut + Segmented Filter */}
          <div className="flex flex-col justify-between gap-5 border-b border-[#E6ECF5] py-5 md:flex-row md:items-center">
            <div className="flex items-center gap-5">
              <div className="relative h-[96px] w-[96px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      innerRadius={30}
                      outerRadius={43}
                      strokeWidth={2}
                      stroke="#FFFFFF"
                      startAngle={90}
                      endAngle={-270}
                    >
                      {donutData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono-tabular text-[17px] leading-none font-bold text-[#0B234B]">
                    {totalClaims}
                  </span>
                  <span className="mt-0.5 text-[10.5px] font-medium text-[#667085]">Claims</span>
                </div>
              </div>

              <div className="space-y-1.5 text-[12.5px]">
                <div className="flex items-center gap-6">
                  <span className="flex items-center gap-2 text-[#101828] w-28">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#0B234B]" />
                    Supported
                  </span>
                  <span className="font-mono-tabular font-semibold text-[#0B234B]">
                    {supported} ({pct(supported)})
                  </span>
                </div>
                <div className="flex items-center gap-6">
                  <span className="flex items-center gap-2 text-[#101828] w-28">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#60A5FA]" />
                    Needs Review
                  </span>
                  <span className="font-mono-tabular font-semibold text-[#D97706]">
                    {needsReview} ({pct(needsReview)})
                  </span>
                </div>
                <div className="flex items-center gap-6">
                  <span className="flex items-center gap-2 text-[#101828] w-28">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#CBD5E1]" />
                    Unsupported
                  </span>
                  <span className="font-mono-tabular font-semibold text-[#667085]">
                    {unsupported} ({pct(unsupported)})
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1 self-start rounded-[8px] bg-[#F5F7FC] p-1 md:self-center">
              {(['ALL', 'supported', 'needs_review', 'unsupported'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setClaimFilter(st)}
                  className={`rounded-[6px] px-2.5 py-1 text-[12px] font-medium transition-colors whitespace-nowrap ${
                    claimFilter === st
                      ? 'bg-white text-[#0B234B] shadow-xs'
                      : 'text-[#667085] hover:text-[#101828]'
                  }`}
                >
                  {st === 'ALL'
                    ? 'All'
                    : st === 'supported'
                    ? 'Supported'
                    : st === 'needs_review'
                    ? 'Needs Review'
                    : 'Unsupported'}
                </button>
              ))}
            </div>
          </div>

          {/* Editorial Claim Audit List */}
          {filteredClaims.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-[#667085]">
              No claims match the selected verification filter.
            </p>
          ) : (
            <div className="divide-y divide-[#E6ECF5]">
              {filteredClaims.map((claim) => (
                <div key={claim.id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[#667085]">
                      <span className="font-mono-tabular font-semibold text-[#175CD3]">
                        {claim.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize font-medium text-[#0B234B]">
                        {claim.claimType}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {claim.geographicScope} · {claim.timePeriod}
                      </span>
                      {claim.unit && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">Unit: {claim.unit}</span>
                        </>
                      )}
                    </div>
                    {renderClaimStatus(claim.status)}
                  </div>

                  <p className="mt-1.5 text-[13.5px] font-medium leading-relaxed text-[#101828]">
                    {claim.text}
                  </p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-[#667085]">
                    {claim.reasoning}
                  </p>

                  {claim.sourceIds.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {claim.sourceIds.map((sid) => {
                        const src = sourceById.get(sid);
                        if (!src) return null;
                        return (
                          <button
                            key={sid}
                            type="button"
                            onClick={() => onSelectCitation(src)}
                            className="font-mono-tabular rounded-[6px] border border-[#DCE5F2] bg-[#F8FAFD] px-2 py-0.5 text-[11.5px] font-semibold text-[#175CD3] hover:bg-[#EAF2FF]"
                          >
                            [{src.citationNumber}] {src.publisher}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
