import { useMemo, useState } from 'react';
import { MessageSquareHeart, Star, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { FeedbackRating, FeedbackRecord } from '../types';
import { formatRelativeTimestamp } from '../utils/formatters';
import { MetricCard } from '../components/MetricCard';
import { EmptyState } from '../components/EmptyState';

interface FeedbackPageProps {
  feedbackRecords: FeedbackRecord[];
  onGoToChat: () => void;
}

export function FeedbackPage({
  feedbackRecords,
  onGoToChat,
}: FeedbackPageProps) {
  const [filter, setFilter] = useState<'all' | FeedbackRating>('all');

  const helpfulCount = feedbackRecords.filter((f) => f.rating === 'helpful').length;
  const unhelpfulCount = feedbackRecords.filter((f) => f.rating === 'unhelpful').length;

  const filteredRecords = useMemo(() => {
    if (filter === 'all') return feedbackRecords;
    return feedbackRecords.filter((f) => f.rating === filter);
  }, [feedbackRecords, filter]);

  return (
    <div className="h-full overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto flex w-full max-w-[900px] flex-col gap-6">
        <div>
          <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#171526] dark:text-[#F5F3FA]">
            Feedback
          </h2>
          <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
            Track helpful and unhelpful ratings submitted on Querya responses.
          </p>
        </div>

        {/* Summary Metric Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <MetricCard
            label="Total feedback"
            value={feedbackRecords.length}
            helperText="Recorded from real user ratings"
            icon={Star}
          />
          <MetricCard
            label="Helpful responses"
            value={helpfulCount}
            helperText="Marked accurate & grounded"
            icon={ThumbsUp}
            tone="success"
          />
          <MetricCard
            label="Unhelpful responses"
            value={unhelpfulCount}
            helperText="Flagged for review"
            icon={ThumbsDown}
            tone="danger"
          />
        </div>

        {/* Filter Bar */}
        {feedbackRecords.length > 0 && (
          <div className="flex items-center justify-between">
            <div
              role="group"
              aria-label="Filter feedback by rating"
              className="inline-flex items-center rounded-xl border border-[#E7E3EF] bg-white p-1 dark:border-[#2A263A] dark:bg-[#151320]"
            >
              {(
                [
                  { id: 'all', label: 'All Feedback' },
                  { id: 'helpful', label: 'Helpful' },
                  { id: 'unhelpful', label: 'Unhelpful' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  aria-pressed={filter === tab.id}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    filter === tab.id
                      ? 'bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#C4B5FD]'
                      : 'text-[#6B7280] hover:text-[#171526] dark:text-[#9CA3AF] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Feedback Records or Empty State */}
        {feedbackRecords.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E3EF] bg-white dark:border-[#272336] dark:bg-[#151320]">
            <EmptyState
              icon={MessageSquareHeart}
              title="No feedback recorded yet"
              description="When you rate AI responses using the thumbs up or thumbs down buttons in Chat, your ratings and comments will appear here."
              action={
                <button
                  type="button"
                  onClick={onGoToChat}
                  className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                >
                  Open Chat
                </button>
              }
            />
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E3EF] bg-white dark:border-[#272336] dark:bg-[#151320]">
            <EmptyState
              icon={Star}
              title={`No ${filter} feedback yet`}
              description="Switch to All Feedback to inspect all submitted ratings."
              action={
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="rounded-xl border border-[#E7E3EF] bg-white px-4 py-2 text-xs font-medium text-[#322E46] hover:bg-[#F5F3FA] dark:border-[#2A263A] dark:bg-[#191625] dark:text-[#E5E1F2]"
                >
                  Show All
                </button>
              }
            />
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRecords.map((record) => {
              const isHelpful = record.rating === 'helpful';
              return (
                <article
                  key={record.id}
                  className="rounded-2xl border border-[#E7E3EF] bg-white p-5 dark:border-[#272336] dark:bg-[#151320]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                        isHelpful
                          ? 'text-[#16A34A] dark:text-[#4ADE80]'
                          : 'text-[#DC2626] dark:text-[#F87171]'
                      }`}
                    >
                      {isHelpful ? (
                        <ThumbsUp className="h-3.5 w-3.5" />
                      ) : (
                        <ThumbsDown className="h-3.5 w-3.5" />
                      )}
                      {isHelpful ? 'Helpful' : 'Unhelpful'}
                    </span>
                    <span className="text-xs text-[#6B7280] tabular-nums dark:text-[#8E89A6]">
                      {formatRelativeTimestamp(record.createdAt)}
                    </span>
                  </div>

                  <div className="mt-3 space-y-2.5 text-sm">
                    <div>
                      <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                        Question
                      </p>
                      <p className="mt-0.5 font-medium text-[#171526] dark:text-[#F5F3FA]">
                        {record.question}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                        Response
                      </p>
                      <p className="mt-0.5 text-[#322E46] dark:text-[#CFCBE0]">
                        {record.answer}
                      </p>
                    </div>
                    {record.comment && (
                      <div className="rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] p-3 text-xs text-[#322E46] dark:border-[#2A263A] dark:bg-[#110F19] dark:text-[#CFCBE0]">
                        <span className="font-semibold">User note: </span>
                        {record.comment}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
