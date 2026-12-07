import React from 'react';
import { Calendar, Database, Globe, Loader2, Search, Sparkles, TrendingUp } from 'lucide-react';
import type {
  GeographicScope,
  ResearchCategory,
  ResearchRequestInput,
  ResearchRequestMode,
  TimePeriod,
} from '../types/verifica';

interface ResearchInputCardProps {
  topic: string;
  onTopicChange: (val: string) => void;
  category: ResearchCategory;
  onCategoryChange: (val: ResearchCategory) => void;
  geography: GeographicScope;
  onGeographyChange: (val: GeographicScope) => void;
  customRegion: string;
  onCustomRegionChange: (val: string) => void;
  timePeriod: TimePeriod;
  onTimePeriodChange: (val: TimePeriod) => void;
  customDateRange: string;
  onCustomDateRangeChange: (val: string) => void;
  researchMode: ResearchRequestMode;
  onResearchModeChange: (val: ResearchRequestMode) => void;
  hasGeminiKey: boolean;
  isRunning: boolean;
  validationError: string | null;
  onSubmit: (input: ResearchRequestInput) => void;
  onLoadDemo: () => void;
  onClearWorkspace: () => void;
  showingDemo: boolean;
  hasBrief: boolean;
}

const CATEGORIES: ResearchCategory[] = [
  'Market Research',
  'Industry Analysis',
  'Competitive Intelligence',
  'Technology Trends',
  'Consumer Trends',
  'Economic Research',
];

const GEOGRAPHIES: GeographicScope[] = [
  'Global',
  'India',
  'United States',
  'Europe',
  'Asia-Pacific',
  'Custom region',
];

const TIME_PERIODS: TimePeriod[] = [
  'Last year',
  'Last 3 years',
  'Last 5 years',
  'Custom date range',
];

export const ResearchInputCard: React.FC<ResearchInputCardProps> = ({
  topic,
  onTopicChange,
  category,
  onCategoryChange,
  geography,
  onGeographyChange,
  customRegion,
  onCustomRegionChange,
  timePeriod,
  onTimePeriodChange,
  customDateRange,
  onCustomDateRangeChange,
  researchMode,
  onResearchModeChange,
  hasGeminiKey,
  isRunning,
  validationError,
  onSubmit,
  onLoadDemo,
  onClearWorkspace,
  showingDemo,
  hasBrief,
}) => {
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRunning) return;
    onSubmit({
      topic,
      category,
      geographicScope: geography,
      customRegion: geography === 'Custom region' ? customRegion : undefined,
      timePeriod,
      customDateRange: timePeriod === 'Custom date range' ? customDateRange : undefined,
      researchMode,
    });
  };

  const charCount = topic.length;

  return (
    <section
      aria-labelledby="research-input-heading"
      className="rounded-[10px] border border-[#DCE5F2] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(11,35,75,0.03)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[#175CD3]" />
          <h2
            id="research-input-heading"
            className="text-[13.5px] font-semibold text-[#0B234B]"
          >
            What are you researching?
          </h2>
        </div>

        <div className="flex items-center gap-3 text-[12px]">
          {!showingDemo && (
            <button
              type="button"
              onClick={onLoadDemo}
              disabled={isRunning}
              className="font-medium text-[#175CD3] hover:underline disabled:opacity-50"
            >
              Load Demo Brief
            </button>
          )}
          {hasBrief && (
            <button
              type="button"
              onClick={onClearWorkspace}
              disabled={isRunning}
              className="font-medium text-[#667085] hover:text-[#101828] hover:underline disabled:opacity-50"
            >
              Clear Workspace
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleFormSubmit} className="mt-2.5 space-y-2.5" noValidate>
        <div className="relative">
          <label htmlFor="research-topic-input" className="sr-only">
            Research topic
          </label>
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#667085]" />
          <textarea
            id="research-topic-input"
            rows={2}
            maxLength={300}
            value={topic}
            disabled={isRunning}
            onChange={(e) => onTopicChange(e.target.value)}
            placeholder="e.g., Indian electric vehicle market outlook, key growth drivers, challenges and forecasts."
            className="min-h-[72px] w-full resize-none rounded-[8px] border border-[#DCE5F2] bg-[#F5F7FC]/55 py-2 pr-14 pl-9 text-[13.5px] leading-snug text-[#101828] placeholder:text-[#667085]/75 focus:border-[#175CD3] focus:bg-white focus:outline-none disabled:opacity-60 md:min-h-[44px]"
          />
          <span
            className={`font-mono-tabular pointer-events-none absolute right-2.5 bottom-2 text-[11px] ${
              charCount > 275 ? 'text-[#D97706]' : 'text-[#667085]'
            }`}
          >
            {charCount}/300
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Category Select */}
            <div className="relative flex items-center">
              <TrendingUp className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#175CD3]" />
              <select
                aria-label="Research category"
                value={category}
                disabled={isRunning}
                onChange={(e) => onCategoryChange(e.target.value as ResearchCategory)}
                className="h-8 max-w-full rounded-[8px] border border-[#DCE5F2] bg-[#F5F7FC] pr-2.5 pl-7.5 text-[12px] font-medium text-[#101828] focus:border-[#175CD3] focus:bg-white focus:outline-none disabled:opacity-60"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Geography Select */}
            <div className="relative flex items-center">
              <Globe className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#175CD3]" />
              <select
                aria-label="Geographic scope"
                value={geography}
                disabled={isRunning}
                onChange={(e) => onGeographyChange(e.target.value as GeographicScope)}
                className="h-8 max-w-full rounded-[8px] border border-[#DCE5F2] bg-[#F5F7FC] pr-2.5 pl-7.5 text-[12px] font-medium text-[#101828] focus:border-[#175CD3] focus:bg-white focus:outline-none disabled:opacity-60"
              >
                {GEOGRAPHIES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            {/* Time Period Select */}
            <div className="relative flex items-center">
              <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#175CD3]" />
              <select
                aria-label="Time period"
                value={timePeriod}
                disabled={isRunning}
                onChange={(e) => onTimePeriodChange(e.target.value as TimePeriod)}
                className="h-8 max-w-full rounded-[8px] border border-[#DCE5F2] bg-[#F5F7FC] pr-2.5 pl-7.5 text-[12px] font-medium text-[#101828] focus:border-[#175CD3] focus:bg-white focus:outline-none disabled:opacity-60"
              >
                {TIME_PERIODS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {/* Source / Pipeline Mode Select */}
            <div className="relative flex items-center">
              <Database className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#175CD3]" />
              <select
                aria-label="Evidence source mode"
                value={researchMode}
                disabled={isRunning}
                onChange={(e) => onResearchModeChange(e.target.value as ResearchRequestMode)}
                className="h-8 max-w-full rounded-[8px] border border-[#DCE5F2] bg-[#F5F7FC] pr-2.5 pl-7.5 text-[12px] font-medium text-[#101828] focus:border-[#175CD3] focus:bg-white focus:outline-none disabled:opacity-60"
              >
                <option value="auto">
                  {hasGeminiKey ? 'Auto (Gemini + Local KB Fallback)' : 'Auto (Local PDF KB · Offline)'}
                </option>
                <option value="local_kb">Local PDF KB (Offline · ₹0)</option>
                <option value="live_gemini">Live Web (Gemini API)</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={isRunning}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] bg-[#175CD3] px-3.5 text-[12.5px] font-semibold text-white shadow-sm transition-colors hover:bg-[#1248A8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#175CD3] disabled:cursor-not-allowed disabled:opacity-65 whitespace-nowrap shrink-0"
          >
            {isRunning ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Researching...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                <span>Generate Research Brief</span>
              </>
            )}
          </button>
        </div>

        {(geography === 'Custom region' || timePeriod === 'Custom date range') && (
          <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
            {geography === 'Custom region' && (
              <div>
                <label
                  htmlFor="custom-region-input"
                  className="mb-1 block text-[11.5px] font-medium text-[#667085]"
                >
                  Specify Region or Country
                </label>
                <input
                  id="custom-region-input"
                  type="text"
                  value={customRegion}
                  disabled={isRunning}
                  onChange={(e) => onCustomRegionChange(e.target.value)}
                  placeholder="e.g., Southeast Asia, Germany, Maharashtra"
                  className="h-9 w-full rounded-[10px] border border-[#DCE5F2] bg-white px-3 text-[12.5px] text-[#101828] focus:border-[#175CD3] focus:outline-none"
                />
              </div>
            )}
            {timePeriod === 'Custom date range' && (
              <div>
                <label
                  htmlFor="custom-period-input"
                  className="mb-1 block text-[11.5px] font-medium text-[#667085]"
                >
                  Specify Date Range
                </label>
                <input
                  id="custom-period-input"
                  type="text"
                  value={customDateRange}
                  disabled={isRunning}
                  onChange={(e) => onCustomDateRangeChange(e.target.value)}
                  placeholder="e.g., 2021–2026 or Q1 2024–Q4 2025"
                  className="h-9 w-full rounded-[10px] border border-[#DCE5F2] bg-white px-3 text-[12.5px] text-[#101828] focus:border-[#175CD3] focus:outline-none"
                />
              </div>
            )}
          </div>
        )}

        {validationError && (
          <div
            role="alert"
            className="rounded-[10px] border border-[#DC2626]/25 bg-[#DC2626]/5 px-3.5 py-2 text-[12.5px] font-medium text-[#DC2626]"
          >
            {validationError}
          </div>
        )}
      </form>
    </section>
  );
};
