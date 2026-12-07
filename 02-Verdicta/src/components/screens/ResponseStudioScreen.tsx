import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ResponseTone, ReviewItem } from '../../types/review';
import { generateSingleReviewResponse } from '../../utils/aiPipeline';
import { checkResponseGuardrails } from '../../utils/evaluation';
import { generateGroundedResponse } from '../../utils/responseGenerator';
import { AIStatusBadge } from '../AIStatusBadge';
import { StarRating } from '../StarRating';

interface ResponseStudioScreenProps {
  reviews: ReviewItem[];
  selectedReviewId: string | null;
  onSelectReview: (id: string) => void;
  aiConfigured: boolean;
  onApplyLiveReply: (id: string, responseText: string, tone: ResponseTone) => void;
  onSendForApproval: (id: string, responseText: string, tone: ResponseTone) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const TONES: ResponseTone[] = ['Professional', 'Friendly', 'Empathetic'];

export const ResponseStudioScreen: React.FC<ResponseStudioScreenProps> = ({
  reviews,
  selectedReviewId,
  onSelectReview,
  aiConfigured,
  onApplyLiveReply,
  onSendForApproval,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const searchableReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return reviews;
    return reviews.filter((r) => {
      return (
        r.text.toLowerCase().includes(q) ||
        r.venueName.toLowerCase().includes(q) ||
        (r.originalReviewId ?? '').toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.sentiment.toLowerCase().includes(q)
      );
    });
  }, [reviews, searchQuery]);

  const activeReview = useMemo(() => {
    return (
      reviews.find((r) => r.id === selectedReviewId) ??
      searchableReviews.find((r) => r.approvalStatus === 'pending') ??
      searchableReviews[0] ??
      reviews[0] ??
      null
    );
  }, [reviews, searchableReviews, selectedReviewId]);

  const [tone, setTone] = useState<ResponseTone>(activeReview?.tone ?? 'Professional');
  const [draft, setDraft] = useState<string>(
    activeReview ? activeReview.editedResponse ?? activeReview.aiResponse : ''
  );
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (activeReview) {
      setTone(activeReview.tone);
      setDraft(activeReview.editedResponse ?? activeReview.aiResponse);
      setGenerationError(null);
      setCopied(false);
    }
  }, [activeReview]);

  const guardrailCheck = useMemo(
    () => checkResponseGuardrails(draft, activeReview?.text),
    [draft, activeReview?.text]
  );

  const handleToneChange = async (newTone: ResponseTone) => {
    setTone(newTone);
    if (!activeReview) return;
    await regenerateWithTone(newTone);
  };

  const regenerateWithTone = async (targetTone: ResponseTone) => {
    if (!activeReview || isRegenerating) return;
    setGenerationError(null);

    if (!aiConfigured) {
      setGenerationError(
        'Live Gemini API key is not configured on the server. Click "Use Local Template Fallback" below if you want an offline rule-based draft.'
      );
      onNotify('error', 'Live Gemini AI is not configured on the server.');
      return;
    }

    setIsRegenerating(true);
    try {
      const result = await generateSingleReviewResponse(activeReview, targetTone);
      if (result.ok) {
        setDraft(result.response);
        onApplyLiveReply(activeReview.id, result.response, targetTone);
        onNotify('success', `Generated ${targetTone.toLowerCase()} reply with Live Gemini AI.`);
      } else {
        setGenerationError(`${result.code}: ${result.error}`);
        onNotify('error', `Gemini generation failed (${result.code}): ${result.error}`);
      }
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleExplicitLocalFallback = () => {
    if (!activeReview) return;
    const generated = generateGroundedResponse({
      text: activeReview.text,
      rating: activeReview.rating,
      sentiment: activeReview.sentiment,
      themes: activeReview.themes,
      tone,
      venueType: activeReview.venueType,
    });
    setDraft(generated);
    setGenerationError(null);
    onNotify('info', `Inserted Local Rule-Based ${tone.toLowerCase()} fallback draft (not Live AI).`);
  };

  const handleCopy = async () => {
    if (!draft.trim()) return;
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      onNotify('success', 'Response copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('error', 'Clipboard access was blocked by the browser.');
    }
  };

  const handleSend = () => {
    if (!activeReview) return;
    const trimmed = draft.trim();
    if (trimmed.length < 15) {
      onNotify('error', 'Response is too short. Please enter a polite reply.');
      return;
    }
    onSendForApproval(activeReview.id, trimmed, tone);
  };

  if (!activeReview) {
    return (
      <div className="rounded-2xl bg-white border border-[#E2ECE5] p-10 text-center">
        <h1 className="text-xl font-bold text-[#184D38]">Response Studio</h1>
        <p className="text-sm text-[#52695E] mt-2">
          Import or add a customer review first to craft personalised responses.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Searchable Full-Dataset Review Picker */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#184D38]">Response Studio</h1>
          <p className="text-sm text-[#52695E] mt-1">
            Craft grounded, personalised guest replies across all {reviews.length} reviews and submit them for human approval.
          </p>
        </div>

        <div className="w-full lg:w-auto lg:min-w-[420px] space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-[#5A7266] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="studio-review-search" className="sr-only">
              Search all reviews by venue, ID, sentiment, or text
            </label>
            <input
              id="studio-review-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search all ${reviews.length} reviews (venue, ID, text)...`}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#CFE0D5] bg-white text-xs font-medium text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
            />
          </div>

          <label htmlFor="studio-review-select" className="sr-only">
            Select review to respond to
          </label>
          <select
            id="studio-review-select"
            value={activeReview.id}
            onChange={(e) => onSelectReview(e.target.value)}
            className="w-full rounded-xl border border-[#CFE0D5] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
          >
            {searchableReviews.length === 0 ? (
              <option value={activeReview.id}>No matching reviews — showing active review</option>
            ) : (
              searchableReviews.map((r) => (
                <option key={r.id} value={r.id}>
                  [{r.aiStatus === 'live_ai' ? 'LIVE AI' : r.aiStatus === 'failed_ai' ? 'FAILED' : r.aiStatus === 'pending_ai' ? 'PENDING' : 'LOCAL'}] {r.venueName || 'Restaurant'} · {r.rating}/5 · {r.text.slice(0, 48)}...
                </option>
              ))
            )}
          </select>
          <p className="text-[11px] text-[#5E756A] tabular-nums">
            Showing {searchableReviews.length} of {reviews.length} reviews
          </p>
        </div>
      </div>

      {/* Split-Screen Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Panel: Customer Review Context */}
        <section className="lg:col-span-5 rounded-2xl bg-white border border-[#E2ECE5] p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)] flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EEF4F0]">
              <h2 className="text-base font-bold text-[#184D38]">Customer Review</h2>
              <div className="flex items-center gap-2">
                <AIStatusBadge
                  status={activeReview.aiStatus}
                  isDemoData={activeReview.isDemoData}
                  error={activeReview.aiError}
                />
                <span className="text-xs font-semibold text-[#52695E]">
                  {activeReview.source}
                  {activeReview.sourceRef ? ` · ${activeReview.sourceRef}` : ''}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <StarRating rating={activeReview.rating} />
              <span
                className={`text-xs font-bold ${
                  activeReview.sentiment === 'Positive'
                    ? 'text-[#237A43]'
                    : activeReview.sentiment === 'Negative'
                    ? 'text-[#C83E3E]'
                    : 'text-[#975A16]'
                }`}
              >
                {activeReview.sentiment} Sentiment
              </span>
            </div>

            <blockquote className="rounded-xl bg-[#F8FBF9] border border-[#E2ECE5] p-4 text-[15px] text-[#25332D] leading-relaxed italic">
              “{activeReview.text}”
            </blockquote>

            <div className="space-y-2 pt-1">
              <p className="text-xs font-bold text-[#52695E]">Detected Themes</p>
              <p className="text-sm font-semibold text-[#184D38]">
                {activeReview.themes.join(' · ')}
              </p>
            </div>

            {activeReview.aiError && (
              <div className="rounded-xl bg-[#FDECEC] border border-[#F5C6C6] px-3 py-2 text-xs text-[#9B2C2C]">
                <strong>Last Batch AI Error:</strong> {activeReview.aiError}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#EEF4F0] text-xs text-[#5E756A] space-y-1">
            <p>
              <span className="font-semibold text-[#25332D]">Property:</span>{' '}
              {activeReview.venueName || 'Not provided'}
            </p>
            <p>
              <span className="font-semibold text-[#25332D]">Dataset &amp; Date:</span>{' '}
              <span
                className={
                  activeReview.isDemoData ? 'text-[#5E756A]' : 'font-semibold text-[#237A43]'
                }
              >
                {activeReview.isDemoData ? 'Demonstration data' : 'Genuine imported review'}
              </span>
              {activeReview.date ? ` · ${activeReview.date}` : ''}
              {activeReview.originalReviewId ? ` · ID: ${activeReview.originalReviewId}` : ''}
            </p>
            <p>
              <span className="font-semibold text-[#25332D]">Queue Status:</span>{' '}
              {activeReview.approvalStatus === 'approved'
                ? 'Approved for publishing'
                : activeReview.approvalStatus === 'rejected'
                ? 'Returned / Rejected'
                : 'Pending human approval'}
            </p>
          </div>
        </section>

        {/* Right Panel: AI Response Editor & Controls */}
        <section className="lg:col-span-7 rounded-2xl bg-white border border-[#E2ECE5] p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)] flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EEF4F0]">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#237A43]" />
                <h2 className="text-base font-bold text-[#184D38]">AI-Generated Response</h2>
              </div>

              {/* Tone Selector */}
              <div
                className="inline-flex items-center gap-1 p-1 bg-[#F4F8F5] border border-[#DCE8E0] rounded-xl"
                role="group"
                aria-label="Response tone"
              >
                {TONES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    disabled={isRegenerating}
                    onClick={() => handleToneChange(t)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      tone === t
                        ? 'bg-[#237A43] text-white shadow-xs'
                        : 'text-[#42574D] hover:text-[#184D38]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {generationError && (
              <div
                role="alert"
                className="rounded-xl bg-[#FDECEC] border border-[#F5C6C6] p-3.5 text-xs text-[#9B2C2C] space-y-2"
              >
                <p>
                  <strong>Gemini Generation Failed:</strong> {generationError}
                </p>
                <div className="flex flex-wrap gap-2">
                  {aiConfigured && (
                    <button
                      type="button"
                      onClick={() => regenerateWithTone(tone)}
                      className="px-3 py-1.5 rounded-lg bg-[#9B2C2C] text-white font-semibold"
                    >
                      Retry with Gemini
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExplicitLocalFallback}
                    className="px-3 py-1.5 rounded-lg border border-[#CFE0D5] bg-white text-[#184D38] font-semibold"
                  >
                    Use Local Template Fallback
                  </button>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="studio-response-textarea" className="sr-only">
                Editable response text
              </label>
              <textarea
                id="studio-response-textarea"
                rows={7}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  activeReview.aiStatus === 'pending_ai'
                    ? 'Pending AI analysis — click Regenerate with Gemini or use Local Template Fallback...'
                    : 'Draft guest reply...'
                }
                className="w-full rounded-xl bg-[#F4F9F5] border border-[#CFE0D5] p-4 text-[15px] text-[#25332D] leading-relaxed focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#237A43]"
              />
            </div>

            {/* Grounding & Guardrail Indicator */}
            <div
              className={`flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-xs ${
                guardrailCheck.passed
                  ? 'bg-[#EFF7F1] text-[#184D38] border border-[#D8E9DD]'
                  : 'bg-[#FDECEC] text-[#9B2C2C] border border-[#F5C6C6]'
              }`}
            >
              {guardrailCheck.passed ? (
                <ShieldCheck className="w-4 h-4 text-[#237A43] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[#C83E3E] shrink-0 mt-0.5" />
              )}
              <span>
                <span className="font-bold">Grounding Check:</span> {guardrailCheck.note}. Responses never auto-publish without human approval.
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EEF4F0]">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => regenerateWithTone(tone)}
                disabled={isRegenerating}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CFE0D5] bg-white hover:bg-[#F4F8F5] text-xs font-semibold text-[#184D38] transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRegenerating ? 'animate-spin' : ''}`} />
                <span>{isRegenerating ? 'Drafting...' : 'Regenerate with Gemini'}</span>
              </button>

              <button
                type="button"
                onClick={handleExplicitLocalFallback}
                disabled={isRegenerating}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DCE8E0] bg-[#F8FBF9] hover:bg-[#EAF4ED] text-xs font-semibold text-[#42574D] transition-colors whitespace-nowrap"
              >
                <span>Local Template</span>
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CFE0D5] bg-white hover:bg-[#F4F8F5] text-xs font-semibold text-[#184D38] transition-colors whitespace-nowrap"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[#237A43]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#237A43]" />
                )}
                <span>{copied ? 'Copied' : 'Copy Response'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleSend}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#237A43] hover:bg-[#184D38] text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span>Send for Approval</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
