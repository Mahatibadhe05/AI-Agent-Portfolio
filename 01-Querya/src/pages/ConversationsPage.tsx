import { useMemo, useState } from 'react';
import {
  ArrowRight,
  History,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Conversation } from '../types';
import { formatRelativeTimestamp } from '../utils/formatters';
import { EmptyState } from '../components/EmptyState';

interface ConversationsPageProps {
  conversations: Conversation[];
  onContinueConversation: (conversationId: string) => void;
  onRenameConversation: (conversationId: string, newTitle: string) => void;
  onRequestDeleteConversation: (conversation: Conversation) => void;
  onNewChat: () => void;
}

export function ConversationsPage({
  conversations,
  onContinueConversation,
  onRenameConversation,
  onRequestDeleteConversation,
  onNewChat,
}: ConversationsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingConv, setRenamingConv] = useState<Conversation | null>(null);
  const [renameInput, setRenameInput] = useState('');

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      const titleMatch = conv.title.toLowerCase().includes(q);
      const msgMatch = conv.messages.some((m) =>
        m.content.toLowerCase().includes(q)
      );
      return titleMatch || msgMatch;
    });
  }, [conversations, searchQuery]);

  const openRenameModal = (conv: Conversation) => {
    setRenamingConv(conv);
    setRenameInput(conv.title);
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingConv) return;
    const trimmed = renameInput.trim();
    if (!trimmed) return;
    onRenameConversation(renamingConv.id, trimmed);
    setRenamingConv(null);
  };

  const getMessagePreview = (conv: Conversation): string => {
    const lastMeaningful = [...conv.messages]
      .reverse()
      .find((m) => m.status !== 'loading');
    if (!lastMeaningful) return 'No messages yet';
    if (lastMeaningful.status === 'error' && lastMeaningful.errorDetail) {
      return lastMeaningful.errorDetail.message;
    }
    return lastMeaningful.content;
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto flex w-full max-w-[900px] flex-col gap-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#171526] dark:text-[#F5F3FA]">
              Conversations
            </h2>
            <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
              Review, search, and resume your campus Q&amp;A sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={onNewChat}
            className="inline-flex items-center gap-1.5 self-start rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#6D28D9] sm:self-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Chat</span>
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversation titles or messages..."
            aria-label="Search conversations"
            className="w-full rounded-xl border border-[#E7E3EF] bg-white py-2.5 pr-3.5 pl-10 text-sm text-[#171526] placeholder:text-[#9CA3AF] focus:border-[#7C3AED] focus:outline-none dark:border-[#2A263A] dark:bg-[#151320] dark:text-white"
          />
        </div>

        {conversations.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E3EF] bg-white dark:border-[#272336] dark:bg-[#151320]">
            <EmptyState
              icon={History}
              title="No conversations yet"
              description="Conversations only appear here once you ask a question in Chat. Start a new chat to explore Querya."
              action={
                <button
                  type="button"
                  onClick={onNewChat}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Start a Conversation</span>
                </button>
              }
            />
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E3EF] bg-white dark:border-[#272336] dark:bg-[#151320]">
            <EmptyState
              icon={Search}
              title="No matching conversations"
              description="Try searching with different keywords."
              action={
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="rounded-xl border border-[#E7E3EF] bg-white px-4 py-2 text-xs font-medium text-[#322E46] hover:bg-[#F5F3FA] dark:border-[#2A263A] dark:bg-[#191625] dark:text-[#E5E1F2]"
                >
                  Clear Search
                </button>
              }
            />
          </div>
        ) : (
          <div className="space-y-3">
            {filteredConversations.map((conv) => (
              <article
                key={conv.id}
                className="flex flex-col gap-3 rounded-2xl border border-[#E7E3EF] bg-white p-4 transition-colors hover:border-[#7C3AED]/35 sm:flex-row sm:items-center sm:justify-between dark:border-[#272336] dark:bg-[#151320] dark:hover:border-[#8B5CF6]/45"
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#A78BFA]">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-[#171526] dark:text-[#F5F3FA]">
                      {conv.title}
                    </h3>
                    <p className="mt-1 line-clamp-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                      {getMessagePreview(conv)}
                    </p>
                    <p className="mt-1.5 text-[11px] text-[#6B7280] tabular-nums dark:text-[#8E89A6]">
                      {formatRelativeTimestamp(conv.updatedAt)} · {conv.messages.length}{' '}
                      {conv.messages.length === 1 ? 'message' : 'messages'}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => onContinueConversation(conv.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5F3FA] px-3 py-1.5 text-xs font-semibold text-[#7C3AED] transition-colors hover:bg-[#EDE9FE] dark:bg-[#211A36] dark:text-[#C4B5FD] dark:hover:bg-[#2B2246]"
                  >
                    <span>Continue</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openRenameModal(conv)}
                    aria-label={`Rename "${conv.title}"`}
                    title="Rename"
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E7E3EF] bg-white text-[#6B7280] transition-colors hover:text-[#7C3AED] dark:border-[#2A263A] dark:bg-[#191625] dark:text-[#9CA3AF] dark:hover:text-[#C4B5FD]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDeleteConversation(conv)}
                    aria-label={`Delete "${conv.title}"`}
                    title="Delete"
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E7E3EF] bg-white text-[#6B7280] transition-colors hover:border-[#DC2626]/30 hover:bg-[#FEF2F2] hover:text-[#DC2626] dark:border-[#2A263A] dark:bg-[#191625] dark:text-[#9CA3AF] dark:hover:bg-[#31171F] dark:hover:text-[#F87171]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Rename Modal */}
      {renamingConv && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-conv-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={() => setRenamingConv(null)}
            className="fixed inset-0 bg-[#171526]/40 backdrop-blur-[2px] dark:bg-black/60"
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#E7E3EF] bg-white p-6 shadow-xl dark:border-[#2A263A] dark:bg-[#171422]">
            <div className="flex items-center justify-between">
              <h3
                id="rename-conv-title"
                className="text-base font-semibold text-[#171526] dark:text-[#F5F3FA]"
              >
                Rename Conversation
              </h3>
              <button
                type="button"
                onClick={() => setRenamingConv(null)}
                aria-label="Close rename modal"
                className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F5F3FA] dark:hover:bg-[#231F33]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRenameSubmit} className="mt-4">
              <label
                htmlFor="conversation-title-input"
                className="block text-xs font-medium text-[#322E46] dark:text-[#CFCBE0]"
              >
                Conversation Title
              </label>
              <input
                id="conversation-title-input"
                type="text"
                value={renameInput}
                onChange={(e) => setRenameInput(e.target.value)}
                autoFocus
                className="mt-1.5 w-full rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] px-3.5 py-2 text-sm text-[#171526] focus:border-[#7C3AED] focus:outline-none dark:border-[#2A263A] dark:bg-[#110F19] dark:text-white"
              />
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenamingConv(null)}
                  className="rounded-xl border border-[#E7E3EF] bg-white px-4 py-2 text-xs font-semibold text-[#322E46] hover:bg-[#F5F3FA] dark:border-[#2A263A] dark:bg-[#1E1A2D] dark:text-[#E5E1F2]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!renameInput.trim()}
                  className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-50"
                >
                  Save Title
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
