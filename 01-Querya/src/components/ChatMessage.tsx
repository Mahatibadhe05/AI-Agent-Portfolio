import { useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Copy,
  FileText,
  Info,
  RefreshCw,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type { ChatMessage as ChatMessageType, Citation, FeedbackRating } from '../types';
import { formatDocumentDisplayName } from '../utils/formatters';
import { parseInlineMarkdown, parseMarkdownBlocks } from '../utils/markdown';
import { QueryaMark, QueryaSparkleLoader } from './QueryaLogo';
import { CitationCard } from './CitationCard';
import { ErrorState } from './ErrorState';

interface ChatMessageProps {
  message: ChatMessageType;
  onRetry?: () => void;
  onRegenerate?: () => void;
  onFeedback?: (rating: FeedbackRating, comment: string) => void;
  onViewSource?: (citation: Citation) => void;
}

function renderInline(
  text: string,
  onCitationClick?: (index: number) => void
) {
  const tokens = parseInlineMarkdown(text);
  return tokens.map((token, idx) => {
    switch (token.type) {
      case 'bold':
        return (
          <strong key={idx} className="font-semibold text-[#171526] dark:text-white">
            {token.value}
          </strong>
        );
      case 'italic':
        return <em key={idx}>{token.value}</em>;
      case 'code':
        return (
          <code
            key={idx}
            className="rounded-md bg-[#F5F3FA] px-1.5 py-0.5 font-mono text-[12.5px] text-[#6D28D9] dark:bg-[#231D36] dark:text-[#C4B5FD]"
          >
            {token.value}
          </code>
        );
      case 'citation':
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onCitationClick?.(token.index)}
            className="mx-0.5 inline-flex items-center rounded bg-[#EDE9FE] px-1.5 py-0.5 align-baseline font-mono text-[11px] font-semibold text-[#7C3AED] transition-colors hover:bg-[#DDD6FE] dark:bg-[#291F45] dark:text-[#C4B5FD] dark:hover:bg-[#372A5C]"
          >
            [{token.index}]
          </button>
        );
      default:
        return <span key={idx}>{token.value}</span>;
    }
  });
}

function MarkdownRenderer({
  content,
  onCitationClick,
}: {
  content: string;
  onCitationClick?: (index: number) => void;
}) {
  const blocks = parseMarkdownBlocks(content);

  return (
    <div className="space-y-3 text-[14.5px] leading-relaxed text-[#262338] dark:text-[#E5E1F2]">
      {blocks.map((block, i) => {
        if (block.type === 'heading') {
          const Tag = block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5';
          const sizeClass =
            block.level === 1
              ? 'text-base font-semibold text-[#171526] dark:text-white'
              : block.level === 2
                ? 'text-[15px] font-semibold text-[#171526] dark:text-white'
                : 'text-sm font-semibold text-[#171526] dark:text-white';
          return (
            <Tag key={i} className={sizeClass}>
              {renderInline(block.text, onCitationClick)}
            </Tag>
          );
        }

        if (block.type === 'paragraph') {
          return <p key={i}>{renderInline(block.text, onCitationClick)}</p>;
        }

        if (block.type === 'ul') {
          return (
            <ul key={i} className="list-disc space-y-1.5 pl-5">
              {block.items.map((item, j) => (
                <li key={j}>{renderInline(item, onCitationClick)}</li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={i} className="list-decimal space-y-1.5 pl-5">
              {block.items.map((item, j) => (
                <li key={j}>{renderInline(item, onCitationClick)}</li>
              ))}
            </ol>
          );
        }

        if (block.type === 'code') {
          return (
            <div
              key={i}
              className="overflow-x-auto rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] dark:border-[#2A263A] dark:bg-[#100E18]"
            >
              {block.language && (
                <div className="border-b border-[#E7E3EF] px-3 py-1.5 font-mono text-[11px] text-[#6B7280] dark:border-[#2A263A] dark:text-[#9CA3AF]">
                  {block.language}
                </div>
              )}
              <pre className="p-3.5 font-mono text-xs leading-relaxed text-[#171526] dark:text-[#E9E6F5]">
                <code>{block.code}</code>
              </pre>
            </div>
          );
        }

        if (block.type === 'table') {
          return (
            <div
              key={i}
              className="overflow-x-auto rounded-xl border border-[#E7E3EF] dark:border-[#2A263A]"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-[#F5F3FA] text-[#171526] dark:bg-[#1E1A2D] dark:text-[#F3F1FA]">
                  <tr>
                    {block.headers.map((header, hi) => (
                      <th
                        key={hi}
                        className="border-b border-[#E7E3EF] px-3 py-2 font-semibold dark:border-[#2A263A]"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E3EF] bg-white dark:divide-[#242033] dark:bg-[#151320]">
                  {block.rows.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          className="px-3 py-2 text-[#322E46] tabular-nums dark:text-[#CFCBE0]"
                        >
                          {renderInline(cell, onCitationClick)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}

export function ChatMessage({
  message,
  onRetry,
  onRegenerate,
  onFeedback,
  onViewSource,
}: ChatMessageProps) {
  const [copied, setCopied] = useState(false);
  const [highlightedCitation, setHighlightedCitation] = useState<number | null>(null);
  const [pendingRating, setPendingRating] = useState<FeedbackRating | null>(null);
  const [feedbackComment, setFeedbackComment] = useState('');

  const handleCopy = async () => {
    const textToCopy =
      message.status === 'error'
        ? message.errorDetail?.message || message.content
        : message.content;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const handleRatingClick = (rating: FeedbackRating) => {
    if (!onFeedback) return;
    setPendingRating(rating);
    setFeedbackComment(message.feedback?.comment ?? '');
  };

  const submitFeedback = () => {
    if (!pendingRating || !onFeedback) return;
    onFeedback(pendingRating, feedbackComment.trim());
    setPendingRating(null);
    setFeedbackComment('');
  };

  if (message.role === 'user') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="flex justify-end"
      >
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[#7C3AED] px-4 py-3 text-white shadow-2xs sm:max-w-[75%] dark:bg-[#6D28D9]">
          <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed">
            {message.content}
          </p>
          {message.attachedDocumentNames && message.attachedDocumentNames.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5 border-t border-white/20 pt-2">
              {message.attachedDocumentNames.map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-medium text-white"
                >
                  <FileText className="h-3 w-3" />
                  <span title={name} className="max-w-[180px] truncate">
                    {formatDocumentDisplayName(name)}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="flex items-start gap-3"
    >
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E7E3EF] bg-white dark:border-[#2A263A] dark:bg-[#171422]">
        <QueryaMark size={20} animateSparkle={message.status === 'loading'} />
      </div>

      <div className="min-w-0 flex-1 space-y-3">
        {message.status === 'loading' && (
          <div className="rounded-2xl border border-[#E7E3EF] bg-white p-4 dark:border-[#272336] dark:bg-[#151320]">
            <QueryaSparkleLoader label="Querya is checking campus documents..." />
          </div>
        )}

        {message.status === 'error' && message.errorDetail && (
          <ErrorState
            title={message.errorDetail.title}
            message={message.errorDetail.message}
            endpoint={message.errorDetail.endpoint}
            onRetry={onRetry}
            retryLabel="Retry request"
          />
        )}

        {message.status === 'refusal' && (
          <div
            role="status"
            className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FA] p-4 dark:border-[#342954] dark:bg-[#1A1629]"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#2B2246] dark:text-[#C4B5FD]">
                <Info className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#5B21B6] dark:text-[#C4B5FD]">
                  Insufficient document information
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#171526] dark:text-[#F3F1FA]">
                  {message.content ||
                    "I don't know based on the available college documents."}
                </p>
                <p className="mt-1.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Querya only answers from verified documents in your Knowledge Base to prevent hallucinations.
                </p>
              </div>
            </div>
          </div>
        )}

        {message.status === 'complete' && (
          <div className="rounded-2xl border border-[#E7E3EF] bg-white p-4 dark:border-[#272336] dark:bg-[#151320]">
            <MarkdownRenderer
              content={message.content}
              onCitationClick={(idx) => setHighlightedCitation(idx)}
            />

            {message.citations && message.citations.length > 0 && (
              <div className="mt-4 border-t border-[#E7E3EF] pt-3.5 dark:border-[#242033]">
                <p className="mb-2 text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
                  Sources ({message.citations.length})
                </p>
                <div className="space-y-2">
                  {message.citations.map((citation) => (
                    <CitationCard
                      key={citation.id}
                      citation={citation}
                      highlighted={highlightedCitation === citation.index}
                      onViewSource={onViewSource}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Action Toolbar for assistant responses */}
        {message.status !== 'loading' && (
          <div className="flex flex-wrap items-center gap-1.5 px-1">
            {message.status !== 'error' && (
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copy response"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[#6B7280] transition-colors hover:bg-[#EDE9FE]/60 hover:text-[#171526] dark:text-[#9CA3AF] dark:hover:bg-[#221D33] dark:hover:text-white"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}

            {onFeedback && message.status !== 'error' && (
              <>
                <button
                  type="button"
                  onClick={() => handleRatingClick('helpful')}
                  aria-label="Mark response helpful"
                  aria-pressed={message.feedback?.rating === 'helpful'}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                    message.feedback?.rating === 'helpful'
                      ? 'bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/50 dark:text-[#4ADE80]'
                      : 'text-[#6B7280] hover:bg-[#EDE9FE]/60 hover:text-[#171526] dark:text-[#9CA3AF] dark:hover:bg-[#221D33] dark:hover:text-white'
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRatingClick('unhelpful')}
                  aria-label="Mark response unhelpful"
                  aria-pressed={message.feedback?.rating === 'unhelpful'}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                    message.feedback?.rating === 'unhelpful'
                      ? 'bg-red-50 text-[#DC2626] dark:bg-red-950/50 dark:text-[#F87171]'
                      : 'text-[#6B7280] hover:bg-[#EDE9FE]/60 hover:text-[#171526] dark:text-[#9CA3AF] dark:hover:bg-[#221D33] dark:hover:text-white'
                  }`}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                aria-label="Regenerate response"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[#6B7280] transition-colors hover:bg-[#EDE9FE]/60 hover:text-[#171526] dark:text-[#9CA3AF] dark:hover:bg-[#221D33] dark:hover:text-white"
              >
                {message.status === 'error' ? (
                  <RefreshCw className="h-3.5 w-3.5" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                <span>Regenerate</span>
              </button>
            )}
          </div>
        )}

        {/* Optional Feedback Comment Popover */}
        {pendingRating && (
          <div className="rounded-xl border border-[#E7E3EF] bg-white p-3 dark:border-[#2A263A] dark:bg-[#171422]">
            <p className="text-xs font-medium text-[#171526] dark:text-[#F3F1FA]">
              {pendingRating === 'helpful'
                ? 'What made this answer helpful? (Optional)'
                : 'What could be improved? (Optional)'}
            </p>
            <textarea
              rows={2}
              value={feedbackComment}
              onChange={(e) => setFeedbackComment(e.target.value)}
              placeholder="Add an optional note about accuracy or citations..."
              className="mt-2 w-full resize-none rounded-lg border border-[#E7E3EF] bg-[#FAF9FC] px-3 py-2 text-xs text-[#171526] placeholder:text-[#9CA3AF] focus:border-[#7C3AED] focus:outline-none dark:border-[#2A263A] dark:bg-[#110F19] dark:text-white"
            />
            <div className="mt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingRating(null)}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-[#6B7280] hover:bg-[#F5F3FA] dark:hover:bg-[#231F33]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitFeedback}
                className="rounded-lg bg-[#7C3AED] px-3 py-1 text-xs font-medium text-white hover:bg-[#6D28D9]"
              >
                Save Feedback
              </button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
