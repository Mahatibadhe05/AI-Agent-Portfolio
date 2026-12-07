import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { ApprovalStatus, ReviewItem, Sentiment, VenueOption } from '../../types/review';
import { AIStatusBadge } from '../AIStatusBadge';
import { StarRating } from '../StarRating';

interface ApprovalQueueScreenProps {
  reviews: ReviewItem[];
  venues: VenueOption[];
  onApprove: (id: string, editedText?: string) => void;
  onReject: (id: string, reason: string) => void;
  onSaveEdit: (id: string, text: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const ApprovalQueueScreen: React.FC<ApprovalQueueScreenProps> = ({
  reviews,
  venues,
  onApprove,
  onReject,
  onSaveEdit,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<ApprovalStatus>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [venueFilter, setVenueFilter] = useState('all');
  const [sentimentFilter, setSentimentFilter] = useState<'All' | Sentiment>('All');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const counts = useMemo(() => {
    return {
      pending: reviews.filter((r) => r.approvalStatus === 'pending').length,
      approved: reviews.filter((r) => r.approvalStatus === 'approved').length,
      rejected: reviews.filter((r) => r.approvalStatus === 'rejected').length,
    };
  }, [reviews]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reviews.filter((r) => {
      if (r.approvalStatus !== activeTab) return false;
      if (venueFilter !== 'all' && r.venueId !== venueFilter) return false;
      if (sentimentFilter !== 'All' && r.sentiment !== sentimentFilter) return false;
      if (!q) return true;
      const body = (r.editedResponse ?? r.aiResponse).toLowerCase();
      return (
        r.text.toLowerCase().includes(q) ||
        body.toLowerCase().includes(q) ||
        r.reviewerLabel.toLowerCase().includes(q) ||
        r.venueName.toLowerCase().includes(q)
      );
    });
  }, [reviews, activeTab, venueFilter, sentimentFilter, searchQuery]);

  const handleExportApproved = () => {
    const approvedItems = reviews.filter((r) => r.approvalStatus === 'approved');
    if (approvedItems.length === 0) {
      onNotify('error', 'No approved responses available to export yet.');
      return;
    }

    const header = 'id,original_review_id,source_row,dataset_type,venue_name,source,source_ref,rating,date,review_text,approved_response,approved_at';
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const rows = approvedItems.map((r) =>
      [
        r.id,
        esc(r.originalReviewId ?? ''),
        esc(r.sourceRow !== undefined ? String(r.sourceRow) : ''),
        r.isDemoData ? 'demo' : 'imported',
        esc(r.venueName),
        esc(r.source),
        esc(r.sourceRef ?? ''),
        r.rating,
        esc(r.date),
        esc(r.text),
        esc(r.editedResponse ?? r.aiResponse),
        r.approvedAt ?? '',
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'verdicta_approved_responses.csv';
    link.click();
    URL.revokeObjectURL(url);
    onNotify('success', `Exported ${approvedItems.length} human-approved responses.`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#184D38]">Approval Queue</h1>
          <p className="text-sm text-[#52695E] mt-1">
            Human-in-the-loop oversight: every AI response requires explicit approval before it can be exported or published.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportApproved}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#237A43] hover:bg-[#184D38] text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          <span>Export Approved ({counts.approved})</span>
        </button>
      </div>

      {/* Tabs & Search Controls */}
      <div className="rounded-2xl bg-white border border-[#E2ECE5] p-4 flex flex-wrap items-center justify-between gap-4 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
        <div
          role="tablist"
          aria-label="Approval status tabs"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4F8F5] border border-[#DCE8E0]"
        >
          {(
            [
              { id: 'pending', label: 'Pending', count: counts.pending },
              { id: 'approved', label: 'Approved', count: counts.approved },
              { id: 'rejected', label: 'Rejected', count: counts.rejected },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                  active
                    ? 'bg-[#237A43] text-white shadow-xs'
                    : 'text-[#42574D] hover:text-[#184D38]'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-[#5A7266] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="queue-search" className="sr-only">
              Search reviews and responses
            </label>
            <input
              id="queue-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search feedback or reply..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#CFE0D5] bg-[#F8FBF9] text-xs font-medium text-[#25332D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#237A43]"
            />
          </div>

          <select
            aria-label="Filter queue by property"
            value={venueFilter}
            onChange={(e) => setVenueFilter(e.target.value)}
            className="rounded-xl border border-[#CFE0D5] bg-white px-3 py-2 text-xs font-semibold text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
          >
            <option value="all">All Properties</option>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter queue by sentiment"
            value={sentimentFilter}
            onChange={(e) => setSentimentFilter(e.target.value as 'All' | Sentiment)}
            className="rounded-xl border border-[#CFE0D5] bg-white px-3 py-2 text-xs font-semibold text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
          >
            <option value="All">All Sentiments</option>
            <option value="Positive">Positive</option>
            <option value="Neutral">Neutral</option>
            <option value="Negative">Negative</option>
          </select>
        </div>
      </div>

      {/* Queue List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E2ECE5] p-12 text-center">
          <p className="text-base font-bold text-[#184D38]">
            No {activeTab} responses match your filters
          </p>
          <p className="text-sm text-[#52695E] mt-1">
            Try clearing your search query or switching tabs above.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const isEditing = editingId === item.id;
            const isRejecting = rejectingId === item.id;
            const replyText = item.editedResponse ?? item.aiResponse;

            return (
              <article
                key={item.id}
                className="rounded-2xl bg-white border border-[#E2ECE5] p-5 shadow-[0_2px_10px_rgba(24,77,56,0.03)] space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EEF4F0]">
                  <div className="flex flex-wrap items-center gap-3">
                    <StarRating rating={item.rating} />
                    <span className="text-xs font-medium text-[#52695E]">
                      {item.venueName || 'Restaurant (name omitted)'} · {item.source}
                      {item.originalReviewId ? ` (${item.originalReviewId})` : ''}
                      {item.date ? ` · ${item.date}` : ''} ·{' '}
                      <span className={item.isDemoData ? 'text-[#6B8075]' : 'font-semibold text-[#237A43]'}>
                        {item.isDemoData ? 'Demo data' : 'Imported'}
                      </span>
                    </span>
                    <AIStatusBadge
                      status={item.aiStatus}
                      isDemoData={item.isDemoData}
                      error={item.aiError}
                    />
                  </div>

                  {/* Status Indicator (explicit icon + text) */}
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold">
                    {item.approvalStatus === 'pending' && (
                      <span className="inline-flex items-center gap-1.5 text-[#975A16]">
                        <Clock className="w-3.5 h-3.5" />
                        Pending Human Approval
                      </span>
                    )}
                    {item.approvalStatus === 'approved' && (
                      <span className="inline-flex items-center gap-1.5 text-[#237A43]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approved{item.approvedAt ? ` · ${item.approvedAt}` : ''}
                      </span>
                    )}
                    {item.approvalStatus === 'rejected' && (
                      <span className="inline-flex items-center gap-1.5 text-[#C83E3E]">
                        <XCircle className="w-3.5 h-3.5" />
                        Rejected
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-5 space-y-2">
                    <p className="text-xs font-bold text-[#52695E]">Original Customer Feedback</p>
                    <p className="text-sm text-[#25332D] leading-relaxed italic">“{item.text}”</p>
                    <p className="text-xs text-[#5E756A]">
                      {item.sentiment} · {item.themes.join(', ')}
                    </p>
                  </div>

                  <div className="lg:col-span-7 space-y-3">
                    <div className="rounded-xl bg-[#EFF7F1] border border-[#D8E9DD] p-4">
                      <p className="text-xs font-bold text-[#184D38] mb-1.5">
                        AI-Generated Reply ({item.tone})
                      </p>

                      {isEditing ? (
                        <div className="space-y-2">
                          <textarea
                            rows={3}
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            className="w-full rounded-lg border border-[#A8CEB6] bg-white p-2.5 text-sm text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-3 py-1.5 rounded-lg border border-[#CFE0D5] bg-white text-xs font-semibold text-[#42574D]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (editText.trim()) {
                                  onSaveEdit(item.id, editText.trim());
                                  setEditingId(null);
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#184D38] text-white text-xs font-semibold"
                            >
                              Save Changes
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-[#25332D] leading-relaxed">{replyText}</p>
                      )}
                    </div>

                    {item.approvalStatus === 'rejected' && item.rejectionReason && (
                      <div className="flex items-start gap-2 rounded-xl bg-[#FDECEC] border border-[#F5C6C6] px-3 py-2 text-xs text-[#9B2C2C]">
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          <span className="font-bold">Rejection Note:</span> {item.rejectionReason}
                        </span>
                      </div>
                    )}

                    {isRejecting && (
                      <div className="rounded-xl bg-[#FDF6F6] border border-[#F2CACA] p-3 space-y-2">
                        <label htmlFor={`reject-reason-${item.id}`} className="block text-xs font-bold text-[#9B2C2C]">
                          Reason for rejecting or holding reply
                        </label>
                        <input
                          id={`reject-reason-${item.id}`}
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="e.g. Needs manager verification on billing discrepancy"
                          className="w-full rounded-lg border border-[#E5B8B8] bg-white px-3 py-1.5 text-xs text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#C83E3E]"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingId(null);
                              setRejectReason('');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-[#CFE0D5] bg-white text-xs font-semibold text-[#42574D]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onReject(
                                item.id,
                                rejectReason.trim() || 'Held by human reviewer for manual follow-up.'
                              );
                              setRejectingId(null);
                              setRejectReason('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#C83E3E] text-white text-xs font-semibold"
                          >
                            Confirm Reject
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(item.id);
                          setEditText(replyText);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CFE0D5] bg-white hover:bg-[#F4F8F5] text-xs font-semibold text-[#25332D] transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#237A43]" />
                        <span>Edit</span>
                      </button>

                      {item.approvalStatus !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => setRejectingId(item.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#F2CACA] bg-white hover:bg-[#FDECEC] text-xs font-semibold text-[#9B2C2C] transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      )}

                      {item.approvalStatus !== 'approved' && (
                        <button
                          type="button"
                          onClick={() =>
                            onApprove(
                              item.id,
                              isEditing && editText.trim() ? editText.trim() : undefined
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#237A43] hover:bg-[#184D38] text-white text-xs font-semibold shadow-sm transition-colors"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
