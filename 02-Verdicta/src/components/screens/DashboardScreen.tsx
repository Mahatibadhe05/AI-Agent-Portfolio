import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Clock,
  Edit3,
  Frown,
  Meh,
  MessageSquare,
  Smile,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PageId, ReviewItem, VenueOption } from '../../types/review';
import {
  computeAnalysisCoverage,
  computeKpis,
  computeThemeBreakdowns,
} from '../../utils/analytics';
import { HospitalityHeaderArt } from '../HospitalityVisuals';
import { AIStatusBadge } from '../AIStatusBadge';
import { StarRating } from '../StarRating';

interface DashboardScreenProps {
  reviews: ReviewItem[];
  venues: VenueOption[];
  selectedVenueId: string;
  onSelectVenue: (venueId: string) => void;
  onNavigate: (page: PageId) => void;
  onApproveReview: (id: string, editedText?: string) => void;
  onSaveDraftEdit: (id: string, newText: string) => void;
  onOpenInStudio: (id: string) => void;
  hasImportedRealData: boolean;
  hasDemoData: boolean;
}

const SENTIMENT_COLORS = {
  Positive: '#237A43',
  Negative: '#E05252',
  Neutral: '#EAB308',
};

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  reviews,
  venues,
  selectedVenueId,
  onSelectVenue,
  onNavigate,
  onApproveReview,
  onSaveDraftEdit,
  onOpenInStudio,
  hasImportedRealData,
  hasDemoData,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState<string>('');

  const filteredReviews = useMemo(() => {
    if (selectedVenueId === 'all') return reviews;
    return reviews.filter((r) => r.venueId === selectedVenueId);
  }, [reviews, selectedVenueId]);

  const selectedVenue = venues.find((v) => v.id === selectedVenueId);
  const kpis = useMemo(() => computeKpis(filteredReviews), [filteredReviews]);
  const themeBreakdowns = useMemo(
    () => computeThemeBreakdowns(filteredReviews).slice(0, 4),
    [filteredReviews]
  );

  const doughnutData = useMemo(
    () => [
      { name: 'Positive', value: kpis.positiveCount, pct: kpis.positivePct, color: SENTIMENT_COLORS.Positive },
      { name: 'Negative', value: kpis.negativeCount, pct: kpis.negativePct, color: SENTIMENT_COLORS.Negative },
      { name: 'Neutral', value: kpis.neutralCount, pct: kpis.neutralPct, color: SENTIMENT_COLORS.Neutral },
    ],
    [kpis]
  );

  const themeChartData = useMemo(
    () =>
      themeBreakdowns.map((t) => ({
        name: t.theme,
        count: t.count,
        pct: t.percentage,
      })),
    [themeBreakdowns]
  );

  const recentPendingReviews = useMemo(() => {
    const pending = filteredReviews.filter((r) => r.approvalStatus === 'pending');
    if (pending.length > 0) return pending.slice(0, 3);
    return filteredReviews.slice(0, 3);
  }, [filteredReviews]);

  const startEditing = (review: ReviewItem) => {
    setEditingId(review.id);
    setDraftText(review.editedResponse ?? review.aiResponse);
  };

  const commitEdit = (id: string) => {
    const trimmed = draftText.trim();
    if (!trimmed) return;
    onSaveDraftEdit(id, trimmed);
    setEditingId(null);
  };

  const importedCount = useMemo(
    () => reviews.filter((r) => !r.isDemoData).length,
    [reviews]
  );
  const globalCoverage = useMemo(() => computeAnalysisCoverage(reviews), [reviews]);
  const totalProcessedGlobal =
    globalCoverage.liveProcessedCount + globalCoverage.localRulesCount;

  return (
    <div className="space-y-4">
      {/* Compact Horizontal Welcome Hero Banner (~180-196px on desktop) */}
      <section className="relative overflow-hidden rounded-2xl bg-white border border-[#E2ECE5] shadow-[0_2px_10px_rgba(24,77,56,0.04)] p-4 sm:p-5 lg:py-4 lg:px-6 lg:min-h-[180px] lg:max-h-[200px] flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
          <div className="lg:col-span-7 flex flex-col justify-center gap-3">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h1 className="text-xl sm:text-[24px] font-bold tracking-tight text-[#184D38] leading-tight">
                  Welcome to Verdicta
                </h1>
                <span className="text-[11px] font-semibold text-[#5A7266]">
                  {hasImportedRealData && !hasDemoData
                    ? globalCoverage.liveProcessedCount > 0 &&
                      globalCoverage.liveProcessedCount < globalCoverage.totalReviews
                      ? `${totalProcessedGlobal}/${globalCoverage.totalReviews} processed (${globalCoverage.liveProcessedCount}/${globalCoverage.totalReviews} Live Gemini · ${globalCoverage.localRulesCount} Local Rules) · Human approval required`
                      : `Imported dataset (${importedCount} reviews) · Human approval required`
                    : hasImportedRealData && hasDemoData
                    ? `${importedCount} imported + demo reviews · Human approval required`
                    : 'Demonstration data · Human approval required'}
                </span>
              </div>
              <p className="mt-1 text-[13.5px] sm:text-sm text-[#42574D] leading-snug max-w-2xl">
                Turn customer feedback into actionable insights and polite, personalised responses.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex items-center">
                <Building2 className="w-4 h-4 text-[#237A43] absolute left-3 pointer-events-none" />
                <label htmlFor="dashboard-venue-select" className="sr-only">
                  Select hotel or restaurant property
                </label>
                <select
                  id="dashboard-venue-select"
                  value={selectedVenueId}
                  onChange={(e) => onSelectVenue(e.target.value)}
                  className="pl-9 pr-7 py-2 rounded-xl border border-[#CFE0D5] bg-[#F8FBF9] text-[13px] font-semibold text-[#25332D] hover:border-[#237A43] focus-visible:outline-2 focus-visible:outline-[#237A43] transition-colors cursor-pointer"
                >
                  <option value="all">
                    {venues.some((v) => v.type === 'hotel')
                      ? 'All Properties (Hotels & Restaurants)'
                      : 'All Restaurants'}
                  </option>
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.type === 'hotel' ? 'Hotel' : 'Restaurant'})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('import')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#237A43] hover:bg-[#184D38] text-white text-[13px] font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#237A43]"
              >
                <Upload className="w-4 h-4" />
                <span>Import Reviews</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <HospitalityHeaderArt venueType={selectedVenue?.type ?? 'restaurant'} />
          </div>
        </div>
      </section>

      {/* Four KPI Cards: single horizontal row on desktop (lg+), 2 columns on smaller screens */}
      <section aria-label="Key performance metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5">
        {/* Total Reviews */}
        <div className="relative overflow-hidden rounded-2xl bg-white border border-[#E2ECE5] p-3 sm:p-4 shadow-[0_2px_8px_rgba(24,77,56,0.03)] hover:border-[#BFD6C7] transition-colors">
          <div className="absolute -right-5 -bottom-5 w-16 h-16 rounded-full bg-[#EAF4ED] pointer-events-none" aria-hidden="true" />
          <div className="relative flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#EAF4ED] text-[#237A43] flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs font-semibold text-[#52695E] leading-tight">Total Reviews</p>
              <p className="text-xl sm:text-2xl font-extrabold text-[#184D38] tabular-nums leading-tight" data-testid="kpi-total">
                {kpis.total}
              </p>
              <p className="text-[11px] text-[#5E756A] tabular-nums">Avg {kpis.avgRating} / 5 stars</p>
            </div>
          </div>
        </div>

        {/* Positive Reviews */}
        <div className="relative overflow-hidden rounded-2xl bg-white border border-[#E2ECE5] p-3 sm:p-4 shadow-[0_2px_8px_rgba(24,77,56,0.03)] hover:border-[#BFD6C7] transition-colors">
          <div className="absolute -right-5 -bottom-5 w-16 h-16 rounded-full bg-[#E6F4EC] pointer-events-none" aria-hidden="true" />
          <div className="relative flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#E6F4EC] text-[#237A43] flex items-center justify-center shrink-0">
              <Smile className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs font-semibold text-[#52695E] leading-tight">Positive Reviews</p>
              <p className="text-xl sm:text-2xl font-extrabold text-[#184D38] tabular-nums leading-tight" data-testid="kpi-positive">
                {kpis.positivePct}%
              </p>
              <p className="text-[11px] text-[#5E756A] tabular-nums">{kpis.positiveCount} reviews</p>
            </div>
          </div>
        </div>

        {/* Negative Reviews */}
        <div className="relative overflow-hidden rounded-2xl bg-white border border-[#E2ECE5] p-3 sm:p-4 shadow-[0_2px_8px_rgba(24,77,56,0.03)] hover:border-[#BFD6C7] transition-colors">
          <div className="absolute -right-5 -bottom-5 w-16 h-16 rounded-full bg-[#FDECEC] pointer-events-none" aria-hidden="true" />
          <div className="relative flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#FDECEC] text-[#C83E3E] flex items-center justify-center shrink-0">
              <Frown className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs font-semibold text-[#52695E] leading-tight">Negative Reviews</p>
              <p className="text-xl sm:text-2xl font-extrabold text-[#9B2C2C] tabular-nums leading-tight" data-testid="kpi-negative">
                {kpis.negativePct}%
              </p>
              <p className="text-[11px] text-[#5E756A] tabular-nums">{kpis.negativeCount} reviews</p>
            </div>
          </div>
        </div>

        {/* Neutral Reviews */}
        <div className="relative overflow-hidden rounded-2xl bg-white border border-[#E2ECE5] p-3 sm:p-4 shadow-[0_2px_8px_rgba(24,77,56,0.03)] hover:border-[#BFD6C7] transition-colors">
          <div className="absolute -right-5 -bottom-5 w-16 h-16 rounded-full bg-[#FEF6DF] pointer-events-none" aria-hidden="true" />
          <div className="relative flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#FEF6DF] text-[#B7791F] flex items-center justify-center shrink-0">
              <Meh className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs font-semibold text-[#52695E] leading-tight">Neutral Reviews</p>
              <p className="text-xl sm:text-2xl font-extrabold text-[#975A16] tabular-nums leading-tight" data-testid="kpi-neutral">
                {kpis.neutralPct}%
              </p>
              <p className="text-[11px] text-[#5E756A] tabular-nums">{kpis.neutralCount} reviews</p>
            </div>
          </div>
        </div>
      </section>

      {/* Sentiment Distribution & Top Review Themes */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Doughnut Chart Card — flex layout ensures zero legend/chart clipping at 1280px & 1366px */}
        <div className="lg:col-span-5 rounded-2xl bg-white border border-[#E2ECE5] p-4 sm:p-5 shadow-[0_2px_8px_rgba(24,77,56,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[16px] font-bold text-[#184D38]">Sentiment Distribution</h2>
            <button
              type="button"
              onClick={() => onNavigate('analysis')}
              className="text-xs font-semibold text-[#237A43] hover:text-[#184D38] inline-flex items-center gap-1 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#237A43]"
            >
              <span>Deep Dive</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {filteredReviews.length === 0 ? (
            <div className="h-[172px] flex items-center justify-center text-sm text-[#52695E]">
              No reviews available for this property.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="relative w-[160px] h-[160px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={doughnutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={46}
                      outerRadius={70}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {doughnutData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: unknown, name: unknown) => [
                        `${value} reviews`,
                        String(name),
                      ]}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #DCE8E0',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-xl font-extrabold text-[#184D38] tabular-nums leading-none">
                    {kpis.total}
                  </span>
                  <span className="text-[11px] font-medium text-[#52695E] mt-0.5">Reviews</span>
                </div>
              </div>

              <div className="flex-1 w-full min-w-0 space-y-2.5">
                {doughnutData.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2 pb-2 border-b border-[#EEF4F0] last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span className="text-[13px] font-semibold text-[#25332D] truncate">
                        {item.name}
                      </span>
                    </div>
                    <span className="text-[13px] font-bold text-[#184D38] tabular-nums whitespace-nowrap shrink-0">
                      {item.pct}% <span className="font-normal text-[#5A7266]">({item.value})</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Horizontal Bar Chart for Top Review Themes */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E2ECE5] p-4 sm:p-5 shadow-[0_2px_8px_rgba(24,77,56,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[16px] font-bold text-[#184D38]">Top Review Themes</h2>
            <button
              type="button"
              onClick={() => onNavigate('themes')}
              className="text-xs font-semibold text-[#237A43] hover:text-[#184D38] inline-flex items-center gap-1 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#237A43]"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {themeChartData.length === 0 ? (
            <div className="h-[164px] flex items-center justify-center text-sm text-[#52695E]">
              No themes detected yet.
            </div>
          ) : (
            <div className="h-[164px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={themeChartData}
                  layout="vertical"
                  margin={{ top: 2, right: 86, left: 4, bottom: 2 }}
                  barSize={14}
                >
                  <XAxis type="number" hide domain={[0, Math.max(kpis.total, 1)]} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={142}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#25332D', fontSize: 12.5, fontWeight: 600 }}
                  />
                  <Tooltip
                    cursor={{ fill: '#F4F8F5' }}
                    formatter={(value: unknown) => [`${value} mentions`, 'Reviews']}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #DCE8E0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="count"
                    fill="#237A43"
                    radius={[7, 7, 7, 7]}
                    background={(bgProps: unknown) => {
                      const p = bgProps as {
                        x?: number;
                        y?: number;
                        width?: number;
                        height?: number;
                        index?: number;
                      };
                      const x = Number(p.x ?? 0);
                      const y = Number(p.y ?? 0);
                      const w = Number(p.width ?? 0);
                      const h = Number(p.height ?? 14);
                      const item = themeChartData[p.index ?? 0];
                      return (
                        <g>
                          <rect x={x} y={y} width={w} height={h} rx={7} ry={7} fill="#EDF4EF" />
                          {item && (
                            <text
                              x={x + w + 10}
                              y={y + h / 2 + 4}
                              fill="#184D38"
                              fontSize={12}
                              fontWeight={700}
                            >
                              {`${item.pct}% (${item.count})`}
                            </text>
                          )}
                        </g>
                      );
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Compact Recent Customer Reviews & AI Responses */}
      <section className="rounded-2xl bg-white border border-[#E2ECE5] p-4 sm:p-5 shadow-[0_2px_8px_rgba(24,77,56,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EAF1EC]">
          <div>
            <h2 className="text-[16px] font-bold text-[#184D38]">
              Recent Reviews &amp; AI Responses
            </h2>
            <p className="text-xs text-[#52695E]">
              Edit and approve AI-drafted replies before any response is marked final.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('queue')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EAF4ED] hover:bg-[#DDECE2] text-[#184D38] text-xs font-bold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#237A43]"
          >
            <Clock className="w-3.5 h-3.5 text-[#237A43]" />
            <span className="tabular-nums">
              Awaiting Human Approval ({kpis.pendingCount})
            </span>
          </button>
        </div>

        {recentPendingReviews.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm font-semibold text-[#25332D]">
              All reviews for this property have been processed.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('queue')}
              className="mt-2.5 px-4 py-2 rounded-xl bg-[#237A43] text-white text-xs font-semibold hover:bg-[#184D38] transition-colors"
            >
              View Approval Queue
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#EEF4F0]">
            {recentPendingReviews.map((review) => {
              const isEditing = editingId === review.id;
              const displayResponse = review.editedResponse ?? review.aiResponse;

              return (
                <div
                  key={review.id}
                  className="py-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start"
                >
                  {/* Customer Feedback Column */}
                  <div className="lg:col-span-4 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <StarRating rating={review.rating} />
                      <span className="text-[11px] font-semibold text-[#5A7266]">
                        {review.sentiment}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#25332D] leading-snug italic">
                      “{review.text}”
                    </p>
                    <p className="text-[11px] text-[#5E756A]">
                      {review.venueName || 'Restaurant (name omitted)'} · {review.source}
                      {review.originalReviewId ? ` (${review.originalReviewId})` : ''}
                      {review.date ? ` · ${review.date}` : ''} ·{' '}
                      <span className={review.isDemoData ? 'text-[#6B8075]' : 'font-semibold text-[#237A43]'}>
                        {review.isDemoData ? 'Demo data' : 'Imported'}
                      </span>
                    </p>
                  </div>

                  {/* Soft Green AI Response Container */}
                  <div className="lg:col-span-5">
                    <div className="rounded-xl bg-[#EFF7F1] border border-[#D8E9DD] p-3">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#184D38]">
                            <Sparkles className="w-3.5 h-3.5 text-[#237A43]" />
                            <span>AI Draft ({review.tone})</span>
                          </span>
                          <AIStatusBadge
                            status={review.aiStatus}
                            isDemoData={review.isDemoData}
                            error={review.aiError}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenInStudio(review.id)}
                          className="text-[11px] font-semibold text-[#237A43] hover:underline"
                        >
                          Open in Studio
                        </button>
                      </div>

                      {isEditing ? (
                        <div className="space-y-2">
                          <label htmlFor={`edit-response-${review.id}`} className="sr-only">
                            Edit response for {review.reviewerLabel}
                          </label>
                          <textarea
                            id={`edit-response-${review.id}`}
                            rows={2}
                            value={draftText}
                            onChange={(e) => setDraftText(e.target.value)}
                            className="w-full rounded-lg border border-[#A8CEB6] bg-white px-3 py-1.5 text-[13px] text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2.5 py-1 rounded-lg border border-[#CFE0D5] bg-white text-xs font-semibold text-[#42574D] hover:bg-[#F4F8F5]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => commitEdit(review.id)}
                              className="px-2.5 py-1 rounded-lg bg-[#184D38] text-white text-xs font-semibold hover:bg-[#237A43]"
                            >
                              Save Draft
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[13px] text-[#25332D] leading-snug">
                          {displayResponse}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons Column */}
                  <div className="lg:col-span-3 flex flex-wrap lg:flex-nowrap lg:justify-end items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => startEditing(review)}
                      aria-label={`Edit response for ${review.reviewerLabel}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#CFE0D5] bg-white hover:bg-[#F4F8F5] text-xs font-semibold text-[#25332D] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#237A43]"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#237A43]" />
                      <span>Edit</span>
                    </button>

                    {review.approvalStatus === 'approved' ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#EAF4ED] text-[#184D38] text-xs font-bold">
                        <Check className="w-3.5 h-3.5" />
                        <span>Approved</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onApproveReview(
                            review.id,
                            isEditing && draftText.trim() ? draftText.trim() : undefined
                          )
                        }
                        aria-label={`Approve response for ${review.reviewerLabel}`}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#237A43] hover:bg-[#184D38] text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#237A43]"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
