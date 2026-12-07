import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Check,
  ChevronRight,
  History,
  Layers,
  MessageSquare,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Conversation,
  EvaluationSummary,
  KnowledgeDocument,
  NavPage,
} from '../types';
import { formatRelativeTimestamp } from '../utils/formatters';

interface RightPanelProps {
  documents: KnowledgeDocument[];
  evaluationSummary: EvaluationSummary;
  conversations: Conversation[];
  activeConversationId: string | null;
  onNavigate: (page: NavPage) => void;
  onSelectConversation: (conversationId: string) => void;
  onRenameConversation: (conversationId: string, newTitle: string) => void;
  onRequestDeleteConversation: (conversation: Conversation) => void;
  desktopOpen: boolean;
  drawerOpen: boolean;
  onCloseDrawer: () => void;
}

export function RightPanel({
  documents,
  evaluationSummary,
  conversations,
  activeConversationId,
  onNavigate,
  onSelectConversation,
  onRenameConversation,
  onRequestDeleteConversation,
  desktopOpen,
  drawerOpen,
  onCloseDrawer,
}: RightPanelProps) {
  useEffect(() => {
    if (!drawerOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseDrawer();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [drawerOpen, onCloseDrawer]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const readyDocsCount = documents.filter((d) => d.status === 'ready').length;
  const kbStatusText =
    documents.length === 0
      ? 'No documents uploaded'
      : readyDocsCount > 0
        ? `${readyDocsCount} indexed & ready`
        : 'Awaiting backend indexing';

  const startEditing = (conv: Conversation) => {
    setEditingId(conv.id);
    setEditTitle(conv.title);
  };

  const commitEdit = (id: string) => {
    const trimmed = editTitle.trim();
    if (trimmed) {
      onRenameConversation(id, trimmed);
    }
    setEditingId(null);
  };

  const recentConversations = conversations.slice(0, 5);

  const panelBody = (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3.5">
      {/* Card 1: Knowledge Base */}
      <section
        aria-label="Knowledge Base summary"
        className="rounded-2xl border border-[#E7E3EF] bg-white p-4 dark:border-[#272336] dark:bg-[#151320]"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#A78BFA]">
              <Layers className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#171526] dark:text-[#F5F3FA]">
                Knowledge Base
              </h2>
              <p className="mt-0.5 text-xs text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
                {documents.length} {documents.length === 1 ? 'document' : 'documents'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onNavigate('knowledge-base');
              onCloseDrawer();
            }}
            aria-label="Open Knowledge Base"
            className="rounded-lg p-1 text-[#6B7280] transition-colors hover:bg-[#F5F3FA] hover:text-[#7C3AED] dark:hover:bg-[#211D30] dark:hover:text-[#C4B5FD]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
          {kbStatusText}
        </p>

        <div className="mt-3 border-t border-[#E7E3EF]/80 pt-3 dark:border-[#242033]">
          <button
            type="button"
            onClick={() => {
              onNavigate('knowledge-base');
              onCloseDrawer();
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5F3FA] px-3 py-2 text-xs font-medium text-[#7C3AED] transition-colors hover:bg-[#EDE9FE] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7C3AED] whitespace-nowrap dark:bg-[#1E1A2D] dark:text-[#C4B5FD] dark:hover:bg-[#27213B]"
          >
            <span>Manage Documents</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Card 2: Project Evaluation */}
      <section
        aria-label="Project Evaluation summary"
        className="rounded-2xl border border-[#E7E3EF] bg-white p-4 dark:border-[#272336] dark:bg-[#151320]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#A78BFA]">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#171526] dark:text-[#F5F3FA]">
                Project Evaluation
              </h2>
              {evaluationSummary.evaluatedCount === 0 && (
                <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Not evaluated yet
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onNavigate('evaluations');
              onCloseDrawer();
            }}
            aria-label="Open Project Evaluations"
            className="rounded-lg p-1 text-[#6B7280] transition-colors hover:bg-[#F5F3FA] hover:text-[#7C3AED] dark:hover:bg-[#211D30] dark:hover:text-[#C4B5FD]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <dl className="mt-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <dt className="text-[#6B7280] dark:text-[#9CA3AF]">Test cases run</dt>
            <dd className="font-mono font-semibold text-[#171526] tabular-nums dark:text-[#F3F1FA]">
              {evaluationSummary.evaluatedCount}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#6B7280] dark:text-[#9CA3AF]">Correct answers</dt>
            <dd className="font-mono font-semibold text-[#16A34A] tabular-nums dark:text-[#4ADE80]">
              {evaluationSummary.passed}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#6B7280] dark:text-[#9CA3AF]">Incorrect answers</dt>
            <dd className="font-mono font-semibold text-[#DC2626] tabular-nums dark:text-[#F87171]">
              {evaluationSummary.failed}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#6B7280] dark:text-[#9CA3AF]">Accuracy</dt>
            <dd className="font-mono font-semibold text-[#7C3AED] tabular-nums dark:text-[#C4B5FD]">
              {evaluationSummary.accuracyPercent !== null
                ? `${evaluationSummary.accuracyPercent}%`
                : '—'}
            </dd>
          </div>
        </dl>

        <div className="mt-3.5 border-t border-[#E7E3EF]/80 pt-3 dark:border-[#242033]">
          <button
            type="button"
            onClick={() => {
              onNavigate('evaluations');
              onCloseDrawer();
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5F3FA] px-3 py-2 text-xs font-medium text-[#7C3AED] transition-colors hover:bg-[#EDE9FE] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7C3AED] dark:bg-[#1E1A2D] dark:text-[#C4B5FD] dark:hover:bg-[#27213B]"
          >
            <span>View Evaluation</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Card 3: Recent Conversations */}
      <section
        aria-label="Recent Conversations"
        className="flex flex-1 flex-col rounded-2xl border border-[#E7E3EF] bg-white p-4 dark:border-[#272336] dark:bg-[#151320]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#A78BFA]">
              <History className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-semibold text-[#171526] dark:text-[#F5F3FA]">
              Recent Conversations
            </h2>
          </div>
          {conversations.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onNavigate('conversations');
                onCloseDrawer();
              }}
              className="text-xs font-medium text-[#7C3AED] hover:text-[#6D28D9] dark:text-[#A78BFA]"
            >
              All
            </button>
          )}
        </div>

        {recentConversations.length === 0 ? (
          <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#E7E3EF] px-3 py-6 text-center dark:border-[#2A263A]">
            <MessageSquare className="h-5 w-5 text-[#9CA3AF] dark:text-[#6B7280]" />
            <p className="mt-2 text-xs font-medium text-[#322E46] dark:text-[#CFCBE0]">
              No conversations yet
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#6B7280] dark:text-[#8E89A6]">
              Start asking campus questions and your history will appear here.
            </p>
          </div>
        ) : (
          <ul className="mt-3 space-y-1.5">
            {recentConversations.map((conv) => {
              const isSelected = conv.id === activeConversationId;
              const isEditing = editingId === conv.id;

              return (
                <li
                  key={conv.id}
                  className={`group rounded-xl p-2 transition-colors ${
                    isSelected
                      ? 'bg-[#EDE9FE]/70 dark:bg-[#241C3A]'
                      : 'hover:bg-[#F5F3FA] dark:hover:bg-[#1D1A2B]'
                  }`}
                >
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitEdit(conv.id);
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        aria-label="Rename conversation"
                        autoFocus
                        className="min-w-0 flex-1 rounded-lg border border-[#7C3AED] bg-white px-2 py-1 text-xs text-[#171526] focus:outline-none dark:bg-[#151320] dark:text-white"
                      />
                      <button
                        type="submit"
                        aria-label="Save conversation title"
                        className="rounded-lg p-1 text-[#16A34A] hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename"
                        className="rounded-lg p-1 text-[#6B7280] hover:bg-[#EDE9FE] dark:hover:bg-[#2A2540]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectConversation(conv.id);
                          onCloseDrawer();
                        }}
                        className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                      >
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE]/80 text-[#7C3AED] dark:bg-[#27203F] dark:text-[#A78BFA]">
                          <MessageSquare className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-[#171526] dark:text-[#F3F1FA]">
                            {conv.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums dark:text-[#8E89A6]">
                            {formatRelativeTimestamp(conv.updatedAt)}
                          </p>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                        <button
                          type="button"
                          onClick={() => startEditing(conv)}
                          aria-label={`Rename "${conv.title}"`}
                          title="Rename"
                          className="rounded-lg p-1 text-[#6B7280] hover:bg-white hover:text-[#7C3AED] dark:hover:bg-[#28233A] dark:hover:text-[#C4B5FD]"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDeleteConversation(conv)}
                          aria-label={`Delete "${conv.title}"`}
                          title="Delete"
                          className="rounded-lg p-1 text-[#6B7280] hover:bg-white hover:text-[#DC2626] dark:hover:bg-[#28233A] dark:hover:text-[#F87171]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );

  return (
    <>
      {/* Desktop Docked Right Contextual Sidebar (collapsible on xl+) */}
      {desktopOpen && (
        <aside
          aria-label="Contextual sidebar"
          className="hidden w-[288px] shrink-0 border-l border-[#E7E3EF] bg-[#FAF9FC] xl:block dark:border-[#242033] dark:bg-[#0E0D14]"
        >
          {panelBody}
        </aside>
      )}

      {/* Tablet & Mobile Slide-Over Drawer for Right Contextual Sidebar (< xl) */}
      <AnimatePresence>
        {drawerOpen && (
          <div
            className="fixed inset-0 z-40 flex justify-end xl:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Contextual sidebar"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onCloseDrawer}
              className="fixed inset-0 bg-[#171526]/35 backdrop-blur-[1px] dark:bg-black/55"
            />
            <motion.aside
              initial={{ x: 312 }}
              animate={{ x: 0 }}
              exit={{ x: 312 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex h-full w-[304px] max-w-[86vw] flex-col border-l border-[#E7E3EF] bg-[#FAF9FC] shadow-xl dark:border-[#242033] dark:bg-[#0E0D14]"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#E7E3EF] px-4 dark:border-[#242033]">
                <span className="text-sm font-semibold text-[#171526] dark:text-[#F5F3FA]">
                  Workspace Context
                </span>
                <button
                  type="button"
                  onClick={onCloseDrawer}
                  aria-label="Close contextual sidebar"
                  className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#EDE9FE] dark:hover:bg-[#231F33]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">{panelBody}</div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
