import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileText,
  FolderOpen,
  Loader2,
  Paperclip,
  Send,
  X,
} from 'lucide-react';
import type { KnowledgeDocument } from '../types';
import { formatDocumentDisplayName } from '../utils/formatters';
import { QueryaMark } from './QueryaLogo';

interface ChatComposerProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: (selectedDocIds: string[]) => void;
  documents: KnowledgeDocument[];
  selectedDocIds: string[];
  onToggleDocument: (docId: string) => void;
  onManageDocuments: () => void;
  isLoading?: boolean;
  disabled?: boolean;
  errorMessage?: string | null;
  onClearError?: () => void;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
}

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  documents,
  selectedDocIds,
  onToggleDocument,
  onManageDocuments,
  isLoading = false,
  disabled = false,
  errorMessage = null,
  onClearError,
  inputRef,
}: ChatComposerProps) {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = inputRef ?? internalRef;
  const [pickerOpen, setPickerOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Auto-expand textarea height up to 160px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value, textareaRef]);

  // Close document selector on outside click
  useEffect(() => {
    if (!pickerOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [pickerOpen]);

  const canSend = value.trim().length > 0 && !isLoading && !disabled;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) {
        onSubmit(selectedDocIds);
      }
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (canSend) {
      onSubmit(selectedDocIds);
    }
  };

  const attachedDocs = documents.filter((d) => selectedDocIds.includes(d.id));

  return (
    <div className="w-full">
      {/* Inline Composer Error State */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#DC2626]/25 bg-[#FEF2F2] px-3.5 py-2 text-xs text-[#991B1B] dark:border-[#DC2626]/35 dark:bg-[#261419] dark:text-[#FCA5A5]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          {onClearError && (
            <button
              type="button"
              onClick={onClearError}
              aria-label="Dismiss input error"
              className="rounded p-0.5 hover:bg-[#FEE2E2] dark:hover:bg-[#3A1922]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Selected Knowledge Base Document Context Chips */}
      {attachedDocs.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {attachedDocs.map((doc) => (
            <span
              key={doc.id}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6FE] bg-[#EDE9FE]/70 px-2.5 py-1 text-xs font-medium text-[#5B21B6] dark:border-[#342954] dark:bg-[#241C3A] dark:text-[#C4B5FD]"
            >
              <FileText className="h-3 w-3 shrink-0" />
              <span title={doc.name} className="max-w-[180px] truncate">
                {formatDocumentDisplayName(doc.name)}
              </span>
              <button
                type="button"
                onClick={() => onToggleDocument(doc.id)}
                aria-label={`Remove ${doc.name} from question context`}
                className="rounded hover:text-[#171526] dark:hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <form
        onSubmit={handleFormSubmit}
        className={`relative rounded-2xl border bg-white shadow-xs transition-all dark:bg-[#151320] ${
          errorMessage
            ? 'border-[#DC2626]/50 ring-2 ring-[#DC2626]/10'
            : 'border-[#E7E3EF] focus-within:border-[#7C3AED] focus-within:ring-3 focus-within:ring-[#7C3AED]/12 dark:border-[#2A263A] dark:focus-within:border-[#8B5CF6] dark:focus-within:ring-[#8B5CF6]/15'
        } ${disabled ? 'opacity-65' : ''}`}
      >
        <div className="flex items-end gap-2.5 px-3.5 py-2.5">
          {/* Querya Standalone Symbol */}
          <div className="mb-1.5 flex h-7 w-7 shrink-0 items-center justify-center">
            <QueryaMark size={22} animateSparkle={isLoading} />
          </div>

          {/* Auto-expanding Textarea */}
          <label htmlFor="querya-chat-input" className="sr-only">
            Ask Querya about your campus
          </label>
          <textarea
            id="querya-chat-input"
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              if (errorMessage && onClearError) onClearError();
            }}
            onKeyDown={handleKeyDown}
            disabled={disabled || isLoading}
            placeholder="Ask Querya about your campus..."
            className="max-h-40 min-h-[36px] flex-1 resize-none bg-transparent py-1.5 text-[14.5px] leading-relaxed text-[#171526] placeholder:text-[#9CA3AF] focus:outline-none disabled:cursor-not-allowed dark:text-[#F5F3FA] dark:placeholder:text-[#75708F]"
          />

          {/* Right Action Controls */}
          <div className="relative mb-0.5 flex shrink-0 items-center gap-1.5" ref={popoverRef}>
            <button
              type="button"
              onClick={() => setPickerOpen((prev) => !prev)}
              disabled={disabled || isLoading}
              aria-label="Attach knowledge base documents"
              aria-expanded={pickerOpen}
              title="Select knowledge-base documents"
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C3AED] disabled:cursor-not-allowed disabled:opacity-50 ${
                pickerOpen || attachedDocs.length > 0
                  ? 'bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#C4B5FD]'
                  : 'text-[#6B7280] hover:bg-[#F5F3FA] hover:text-[#171526] dark:text-[#9CA3AF] dark:hover:bg-[#211D30] dark:hover:text-white'
              }`}
            >
              <Paperclip className="h-[18px] w-[18px]" />
            </button>

            {/* Knowledge Base Document Picker Popover */}
            {pickerOpen && (
              <div className="absolute right-0 bottom-12 z-30 w-72 rounded-2xl border border-[#E7E3EF] bg-white p-3 shadow-xl dark:border-[#2A263A] dark:bg-[#191625]">
                <div className="flex items-center justify-between border-b border-[#E7E3EF] pb-2 dark:border-[#2A263A]">
                  <span className="text-xs font-semibold text-[#171526] dark:text-[#F5F3FA]">
                    Knowledge Base Documents
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerOpen(false);
                      onManageDocuments();
                    }}
                    className="text-[11px] font-medium text-[#7C3AED] hover:underline dark:text-[#A78BFA]"
                  >
                    Manage
                  </button>
                </div>

                {documents.length === 0 ? (
                  <div className="py-5 text-center">
                    <FolderOpen className="mx-auto h-5 w-5 text-[#9CA3AF]" />
                    <p className="mt-2 text-xs font-medium text-[#322E46] dark:text-[#CFCBE0]">
                      No documents available
                    </p>
                    <p className="mt-1 text-[11px] text-[#6B7280] dark:text-[#8E89A6]">
                      Add PDF, TXT, or DOCX files in Knowledge Base first.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setPickerOpen(false);
                        onManageDocuments();
                      }}
                      className="mt-3 rounded-xl bg-[#EDE9FE] px-3 py-1.5 text-xs font-medium text-[#7C3AED] hover:bg-[#DDD6FE] dark:bg-[#261D3E] dark:text-[#C4B5FD]"
                    >
                      Go to Knowledge Base
                    </button>
                  </div>
                ) : (
                  <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">
                    {documents.map((doc) => {
                      const checked = selectedDocIds.includes(doc.id);
                      return (
                        <li key={doc.id}>
                          <button
                            type="button"
                            onClick={() => onToggleDocument(doc.id)}
                            className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                              checked
                                ? 'bg-[#EDE9FE]/80 text-[#5B21B6] dark:bg-[#261D3E] dark:text-[#C4B5FD]'
                                : 'text-[#322E46] hover:bg-[#F5F3FA] dark:text-[#CFCBE0] dark:hover:bg-[#221D33]'
                            }`}
                          >
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                checked
                                  ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                                  : 'border-[#D1CBD9] dark:border-[#3A354F]'
                              }`}
                            >
                              {checked && <Check className="h-3 w-3" />}
                            </span>
                            <span
                              title={doc.name}
                              className="min-w-0 flex-1 truncate font-medium"
                            >
                              {formatDocumentDisplayName(doc.name)}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-[#6B7280] dark:text-[#8E89A6]">
                              {doc.fileType}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={!canSend}
              aria-label="Send question"
              className="flex h-9 w-10 items-center justify-center rounded-xl bg-[#7C3AED] text-white shadow-xs transition-all hover:bg-[#6D28D9] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C3AED] disabled:cursor-not-allowed disabled:bg-[#C4B5FD] disabled:shadow-none dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6] dark:disabled:bg-[#2F2847] dark:disabled:text-[#6F688C]"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </form>

      <p className="mt-2.5 text-center text-[11.5px] text-[#6B7280] dark:text-[#8E89A6]">
        Querya answers using available college documents. If information is missing, it will say &apos;I don&apos;t know&apos;.
      </p>
    </div>
  );
}
