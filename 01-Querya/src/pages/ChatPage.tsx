import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  CalendarCheck2,
  FileText,
  GraduationCap,
  Layers,
  Link2,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  Citation,
  Conversation,
  FeedbackRating,
  KnowledgeDocument,
} from '../types';
import { formatDocumentDisplayName } from '../utils/formatters';
import { CampusIllustration } from '../assets/CampusIllustration';
import { ChatComposer } from '../components/ChatComposer';
import { ChatMessage } from '../components/ChatMessage';

interface ChatPageProps {
  activeConversation: Conversation | null;
  documents: KnowledgeDocument[];
  composerValue: string;
  onComposerChange: (value: string) => void;
  selectedDocIds: string[];
  onToggleDocument: (docId: string) => void;
  isSending: boolean;
  composerError: string | null;
  onClearComposerError: () => void;
  onSendMessage: (docIds: string[]) => void;
  onRetryMessage: (conversationId: string, assistantMessageId: string) => void;
  onRegenerateMessage: (conversationId: string, assistantMessageId: string) => void;
  onRateMessage: (
    conversationId: string,
    messageId: string,
    rating: FeedbackRating,
    comment: string
  ) => void;
  onNewChat: () => void;
  onManageDocuments: () => void;
}

const FEATURE_INDICATORS = [
  { label: 'Grounded Answers', icon: Layers },
  { label: 'College Documents', icon: FileText },
  { label: 'Source Citations', icon: Link2 },
  { label: 'Evidence-Based Answers', icon: ShieldCheck },
];

const SUGGESTED_QUESTIONS = [
  {
    id: 'internships',
    question: 'What are the eligibility criteria for internships?',
    icon: GraduationCap,
  },
  {
    id: 'exams',
    question: 'How do I register for semester exams?',
    icon: BookOpen,
  },
  {
    id: 'faculty',
    question: 'Where can I find faculty details for my department?',
    icon: Users,
  },
  {
    id: 'attendance',
    question: 'What are the attendance requirements?',
    icon: CalendarCheck2,
  },
];

export function ChatPage({
  activeConversation,
  documents,
  composerValue,
  onComposerChange,
  selectedDocIds,
  onToggleDocument,
  isSending,
  composerError,
  onClearComposerError,
  onSendMessage,
  onRetryMessage,
  onRegenerateMessage,
  onRateMessage,
  onNewChat,
  onManageDocuments,
}: ChatPageProps) {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [viewingCitation, setViewingCitation] = useState<Citation | null>(null);

  const hasActiveMessages =
    activeConversation !== null && activeConversation.messages.length > 0;

  useEffect(() => {
    if (hasActiveMessages) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [hasActiveMessages, activeConversation?.messages.length]);

  const handleSuggestionClick = (question: string) => {
    onComposerChange(question);
    onClearComposerError();
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {!hasActiveMessages ? (
        /* Welcome Workspace */
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-7 sm:py-5">
          <div className="mx-auto flex w-full max-w-[820px] flex-col gap-4">
            {/* Hero Welcome Card */}
            <motion.section
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              aria-label="Welcome to Querya"
              className="relative overflow-hidden rounded-2xl border border-[#E7E3EF] bg-gradient-to-br from-white via-[#FBF9FE] to-[#F3EEFE]/70 px-5 py-4 sm:px-6 sm:py-5 dark:border-[#272336] dark:from-[#161322] dark:via-[#171425] dark:to-[#1E1733]"
            >
              <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-12">
                <div className="relative z-10 md:col-span-7">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>AI-Powered Campus Assistant</span>
                  </div>

                  <h2 className="mt-2 text-balance text-2xl font-bold tracking-[-0.025em] text-[#171526] sm:text-[26px] lg:text-[28px] sm:leading-[1.16] dark:text-[#F5F3FA]">
                    Ask anything about your{' '}
                    <span className="text-[#7C3AED] dark:text-[#A78BFA]">campus</span>
                  </h2>

                  <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-[#524E66] dark:text-[#B6B1CC]">
                    Get reliable answers from your college documents, backed by sources you can verify.
                  </p>
                </div>

                {/* Decorative campus architectural illustration blending seamlessly into lavender canvas */}
                <div className="relative flex items-end justify-end md:col-span-5 md:-mr-6 md:-mb-5 md:-mt-4 [mask-image:linear-gradient(to_right,transparent_0%,black_24%,black_100%)]">
                  <CampusIllustration className="mx-auto h-[144px] w-auto sm:h-[158px] md:h-[162px] md:mx-0" />
                </div>
              </div>
            </motion.section>

            {/* Four Compact Feature Indicators */}
            <section aria-label="Core capabilities">
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:flex-nowrap">
                {FEATURE_INDICATORS.map(({ label, icon: Icon }) => (
                  <div
                    key={label}
                    className="flex flex-auto items-center justify-center gap-2 rounded-xl border border-[#E7E3EF] bg-white px-3 py-2 dark:border-[#272336] dark:bg-[#151320]"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#7C3AED] dark:text-[#A78BFA]" />
                    <span className="whitespace-nowrap text-[11.5px] font-medium text-[#171526] sm:text-xs dark:text-[#E9E6F5]">
                      {label}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Try Asking Suggestions */}
            <section aria-labelledby="try-asking-heading">
              <div className="mb-2.5 flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
                <h3
                  id="try-asking-heading"
                  className="text-sm font-semibold text-[#171526] dark:text-[#F5F3FA]"
                >
                  Try asking
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {SUGGESTED_QUESTIONS.map(({ id, question, icon: Icon }) => (
                  <motion.button
                    key={id}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.99 }}
                    transition={{ duration: 0.14 }}
                    onClick={() => handleSuggestionClick(question)}
                    className="group flex items-center justify-between gap-2.5 rounded-2xl border border-[#E7E3EF] bg-white px-3.5 py-2.5 text-left transition-colors hover:border-[#7C3AED]/45 hover:bg-[#FAF8FE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C3AED] dark:border-[#272336] dark:bg-[#151320] dark:hover:border-[#8B5CF6]/50 dark:hover:bg-[#1B172B]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F5F3FA] text-[#7C3AED] transition-colors group-hover:bg-[#EDE9FE] dark:bg-[#211C33] dark:text-[#A78BFA] dark:group-hover:bg-[#2A2245]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="text-[13px] font-medium leading-snug text-[#171526] dark:text-[#EFEBF8]">
                        {question}
                      </span>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[#9CA3AF] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#7C3AED] dark:text-[#75708F] dark:group-hover:text-[#C4B5FD]" />
                  </motion.button>
                ))}
              </div>
            </section>
          </div>
        </div>
      ) : (
        /* Active Conversation Stream */
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E7E3EF]/80 bg-[#FAF9FC]/90 px-4 py-2.5 sm:px-8 dark:border-[#242033] dark:bg-[#0E0D14]/90">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#171526] dark:text-[#F5F3FA]">
                {activeConversation.title}
              </p>
              <p className="text-[11px] text-[#6B7280] tabular-nums dark:text-[#8E89A6]">
                {activeConversation.messages.length}{' '}
                {activeConversation.messages.length === 1 ? 'message' : 'messages'}
              </p>
            </div>
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E7E3EF] bg-white px-3 py-1.5 text-xs font-medium text-[#322E46] transition-colors hover:border-[#7C3AED]/40 hover:text-[#7C3AED] dark:border-[#2A263A] dark:bg-[#161322] dark:text-[#E5E1F2] dark:hover:text-[#C4B5FD]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Chat</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
            <div className="mx-auto flex w-full max-w-[820px] flex-col gap-5">
              {activeConversation.messages.map((msg) => (
                <ChatMessage
                  key={msg.id}
                  message={msg}
                  onRetry={
                    msg.role === 'assistant'
                      ? () => onRetryMessage(activeConversation.id, msg.id)
                      : undefined
                  }
                  onRegenerate={
                    msg.role === 'assistant'
                      ? () => onRegenerateMessage(activeConversation.id, msg.id)
                      : undefined
                  }
                  onFeedback={
                    msg.role === 'assistant'
                      ? (rating, comment) =>
                          onRateMessage(activeConversation.id, msg.id, rating, comment)
                      : undefined
                  }
                  onViewSource={(citation) => setViewingCitation(citation)}
                />
              ))}
              <div ref={messagesEndRef} />
            </div>
          </div>
        </div>
      )}

      {/* Anchored Chat Composer */}
      <div className="shrink-0 border-t border-[#E7E3EF]/70 bg-[#FAF9FC]/95 px-4 pt-2.5 pb-3 backdrop-blur-xs sm:px-7 dark:border-[#242033] dark:bg-[#0E0D14]/95">
        <div className="mx-auto w-full max-w-[820px]">
          <ChatComposer
            value={composerValue}
            onChange={onComposerChange}
            onSubmit={onSendMessage}
            documents={documents}
            selectedDocIds={selectedDocIds}
            onToggleDocument={onToggleDocument}
            onManageDocuments={onManageDocuments}
            isLoading={isSending}
            errorMessage={composerError}
            onClearError={onClearComposerError}
            inputRef={inputRef}
          />
        </div>
      </div>

      {/* View Source Citation Modal */}
      {viewingCitation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="source-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={() => setViewingCitation(null)}
            className="fixed inset-0 bg-[#171526]/40 backdrop-blur-[2px] dark:bg-black/60"
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-[#E7E3EF] bg-white p-6 shadow-xl dark:border-[#2A263A] dark:bg-[#171422]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                  Source [{viewingCitation.index}]
                </p>
                <h3
                  id="source-modal-title"
                  className="mt-1 text-base font-semibold text-[#171526] dark:text-[#F5F3FA]"
                >
                  {formatDocumentDisplayName(viewingCitation.documentName)}
                </h3>
                {viewingCitation.documentName !==
                  formatDocumentDisplayName(viewingCitation.documentName) && (
                  <p className="mt-0.5 font-mono text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                    File: {viewingCitation.documentName}
                  </p>
                )}
                {viewingCitation.pageNumber !== undefined && (
                  <p className="mt-0.5 text-xs text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
                    PDF Page {viewingCitation.pageNumber}
                    {viewingCitation.printedPageNumber
                      ? ` · Printed page ${viewingCitation.printedPageNumber}`
                      : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setViewingCitation(null)}
                aria-label="Close source viewer"
                className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F5F3FA] dark:hover:bg-[#231F33]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] p-4 text-sm leading-relaxed text-[#322E46] dark:border-[#2A263A] dark:bg-[#110F19] dark:text-[#CFCBE0]">
              {viewingCitation.excerpt}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
