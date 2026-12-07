import React, { useMemo, useState } from 'react';
import {
  BedDouble,
  ChevronDown,
  ChevronUp,
  Clock,
  ConciergeBell,
  DollarSign,
  LampFloor,
  MessageSquareText,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { HospitalityTheme, ReviewItem, VenueOption } from '../../types/review';
import { computeThemeBreakdowns } from '../../utils/analytics';
import { StarRating } from '../StarRating';

interface ThemesScreenProps {
  reviews: ReviewItem[];
  venues: VenueOption[];
  selectedVenueId: string;
  onSelectVenue: (venueId: string) => void;
  onOpenInStudio: (id: string) => void;
}

const THEME_ICONS: Record<HospitalityTheme, React.ComponentType<{ className?: string }>> = {
  'Food Quality': Utensils,
  'Staff & Service': ConciergeBell,
  'Cleanliness & Hygiene': Sparkles,
  Ambience: LampFloor,
  'Pricing & Value for Money': DollarSign,
  'Waiting Time': Clock,
  'Room Quality & Amenities': BedDouble,
};

export const ThemesScreen: React.FC<ThemesScreenProps> = ({
  reviews,
  venues,
  selectedVenueId,
  onSelectVenue,
  onOpenInStudio,
}) => {
  const [expandedTheme, setExpandedTheme] = useState<HospitalityTheme | null>('Food Quality');

  const filteredReviews = useMemo(() => {
    if (selectedVenueId === 'all') return reviews;
    return reviews.filter((r) => r.venueId === selectedVenueId);
  }, [reviews, selectedVenueId]);

  const breakdowns = useMemo(
    () => computeThemeBreakdowns(filteredReviews),
    [filteredReviews]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#184D38]">Themes</h1>
          <p className="text-sm text-[#52695E] mt-1">
            Explore guest feedback grouped by operational hospitality themes with sentiment breakdowns and supporting quotes.
          </p>
        </div>

        <div>
          <label htmlFor="themes-venue-select" className="sr-only">
            Filter themes by property
          </label>
          <select
            id="themes-venue-select"
            value={selectedVenueId}
            onChange={(e) => onSelectVenue(e.target.value)}
            className="rounded-xl border border-[#CFE0D5] bg-white px-3.5 py-2 text-sm font-semibold text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
          >
            <option value="all">All Properties</option>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Theme Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {breakdowns.map((item) => {
          const Icon = THEME_ICONS[item.theme];
          const isExpanded = expandedTheme === item.theme;
          const supporting = filteredReviews
            .filter((r) => r.themes.includes(item.theme))
            .slice(0, 5);

          const posW = item.count ? Math.round((item.positive / item.count) * 100) : 0;
          const neuW = item.count ? Math.round((item.neutral / item.count) * 100) : 0;
          const negW = item.count ? Math.max(0, 100 - posW - neuW) : 0;

          return (
            <article
              key={item.theme}
              className="rounded-2xl bg-white border border-[#E2ECE5] p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)] flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#EAF4ED] text-[#237A43] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#184D38]">{item.theme}</h2>
                      <p className="text-xs text-[#52695E] tabular-nums">
                        {item.count} reviews ({item.percentage}%) · Avg {item.avgRating}/5
                      </p>
                    </div>
                  </div>
                </div>

                {/* Sentiment Ratio Bar */}
                <div>
                  <div
                    className="h-2.5 w-full rounded-full bg-[#EEF4F0] overflow-hidden flex"
                    aria-label={`${item.positive} positive, ${item.neutral} neutral, ${item.negative} negative`}
                  >
                    {item.count > 0 && (
                      <>
                        <div style={{ width: `${posW}%` }} className="bg-[#237A43]" />
                        <div style={{ width: `${neuW}%` }} className="bg-[#EAB308]" />
                        <div style={{ width: `${negW}%` }} className="bg-[#E05252]" />
                      </>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold text-[#52695E] tabular-nums">
                    <span>Positive: {item.positive}</span>
                    <span>Neutral: {item.neutral}</span>
                    <span>Negative: {item.negative}</span>
                  </div>
                </div>

                <p className="text-sm text-[#25332D] leading-relaxed">{item.summary}</p>
              </div>

              {/* Expandable Supporting Reviews */}
              <div className="pt-3 border-t border-[#EEF4F0]">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedTheme(isExpanded ? null : item.theme)}
                  disabled={supporting.length === 0}
                  className="w-full flex items-center justify-between text-xs font-bold text-[#237A43] hover:text-[#184D38] disabled:text-[#8FA398] transition-colors py-1"
                >
                  <span>
                    {supporting.length === 0
                      ? 'No supporting reviews'
                      : isExpanded
                      ? `Hide supporting reviews (${supporting.length})`
                      : `Show supporting reviews (${supporting.length})`}
                  </span>
                  {supporting.length > 0 &&
                    (isExpanded ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    ))}
                </button>

                {isExpanded && supporting.length > 0 && (
                  <div className="mt-3 space-y-2.5">
                    {supporting.map((rev) => (
                      <div
                        key={rev.id}
                        className="rounded-xl bg-[#F6FAF7] border border-[#E2ECE5] p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <StarRating rating={rev.rating} />
                          <button
                            type="button"
                            onClick={() => onOpenInStudio(rev.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#237A43] hover:underline"
                          >
                            <MessageSquareText className="w-3 h-3" />
                            <span>Draft Reply</span>
                          </button>
                        </div>
                        <p className="text-xs text-[#25332D] leading-relaxed italic">
                          “{rev.text}”
                        </p>
                        <p className="text-[11px] text-[#5E756A]">
                          {rev.venueName || 'Restaurant (name omitted)'} · {rev.source}
                          {rev.date ? ` · ${rev.date}` : ''} ·{' '}
                          <span className={rev.isDemoData ? 'text-[#6B8075]' : 'font-semibold text-[#237A43]'}>
                            {rev.isDemoData ? 'Demo data' : 'Imported'}
                          </span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
