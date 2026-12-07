import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Loader2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { DocumentStatus, KnowledgeDocument } from '../types';
import {
  formatDocumentDisplayName,
  formatFileSize,
  formatShortDate,
} from '../utils/formatters';

interface DocumentCardProps {
  document: KnowledgeDocument;
  onView: (doc: KnowledgeDocument) => void;
  onDelete: (doc: KnowledgeDocument) => void;
  onUploadToBackend: (doc: KnowledgeDocument) => void;
}

const STATUS_META: Record<
  DocumentStatus,
  { label: string; textClass: string; icon: typeof Clock }
> = {
  selected: {
    label: 'Selected (Local)',
    textClass: 'text-[#5B21B6] dark:text-[#C4B5FD]',
    icon: Clock,
  },
  uploading: {
    label: 'Uploading',
    textClass: 'text-[#7C3AED] dark:text-[#A78BFA]',
    icon: Loader2,
  },
  processing: {
    label: 'Processing',
    textClass: 'text-amber-700 dark:text-amber-400',
    icon: Loader2,
  },
  ready: {
    label: 'Ready',
    textClass: 'text-[#16A34A] dark:text-[#4ADE80]',
    icon: CheckCircle2,
  },
  failed: {
    label: 'Failed',
    textClass: 'text-[#DC2626] dark:text-[#F87171]',
    icon: AlertCircle,
  },
};

export function DocumentCard({
  document: doc,
  onView,
  onDelete,
  onUploadToBackend,
}: DocumentCardProps) {
  const statusInfo = STATUS_META[doc.status];
  const StatusIcon = statusInfo.icon;
  const isBusy = doc.status === 'uploading' || doc.status === 'processing';

  return (
    <div className="rounded-2xl border border-[#E7E3EF] bg-white p-4 transition-colors hover:border-[#7C3AED]/30 dark:border-[#272336] dark:bg-[#151320] dark:hover:border-[#8B5CF6]/40">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#A78BFA]">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3
              title={doc.name}
              className="truncate text-sm font-semibold text-[#171526] dark:text-[#F5F3FA]"
            >
              {formatDocumentDisplayName(doc.name)}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
              <span className="font-mono font-medium text-[#322E46] dark:text-[#CFCBE0]">
                {doc.fileType}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatFileSize(doc.sizeBytes)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatShortDate(doc.uploadedAt)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          {/* Status Indicator (Color + Icon + Text) */}
          <div className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusInfo.textClass}`}>
            <StatusIcon className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
            <span>{statusInfo.label}</span>
          </div>

          <div className="flex items-center gap-1.5">
            {(doc.status === 'selected' || doc.status === 'failed') && (
              <button
                type="button"
                onClick={() => onUploadToBackend(doc)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#7C3AED]/25 bg-[#F5F3FA] px-3 py-1.5 text-xs font-medium text-[#7C3AED] transition-colors hover:bg-[#EDE9FE] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7C3AED] dark:border-[#7C3AED]/40 dark:bg-[#211A36] dark:text-[#C4B5FD] dark:hover:bg-[#2B2246]"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                <span>{doc.status === 'failed' ? 'Retry Upload' : 'Upload'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onView(doc)}
              aria-label={`View ${doc.name}`}
              className="inline-flex items-center gap-1 rounded-xl border border-[#E7E3EF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#322E46] transition-colors hover:bg-[#F5F3FA] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7C3AED] dark:border-[#2A263A] dark:bg-[#191625] dark:text-[#E5E1F2] dark:hover:bg-[#241F35]"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>View</span>
            </button>

            <button
              type="button"
              onClick={() => onDelete(doc)}
              aria-label={`Delete ${doc.name}`}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E7E3EF] bg-white text-[#6B7280] transition-colors hover:border-[#DC2626]/30 hover:bg-[#FEF2F2] hover:text-[#DC2626] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#DC2626] dark:border-[#2A263A] dark:bg-[#191625] dark:text-[#9CA3AF] dark:hover:bg-[#31171F] dark:hover:text-[#F87171]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Upload / Processing Progress Bar */}
      {isBusy && (
        <div className="mt-3">
          <div className="flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
            <span>{doc.status === 'uploading' ? 'Sending to backend API...' : 'Indexing chunks...'}</span>
            <span>{doc.uploadProgress}%</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EDE9FE] dark:bg-[#252038]">
            <div
              className="h-full rounded-full bg-[#7C3AED] transition-all duration-200 dark:bg-[#8B5CF6]"
              style={{ width: `${doc.uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Honest Status Note */}
      {doc.statusMessage && (
        <p
          className={`mt-2.5 text-xs leading-relaxed ${
            doc.status === 'failed'
              ? 'text-[#DC2626] dark:text-[#F87171]'
              : 'text-[#6B7280] dark:text-[#9CA3AF]'
          }`}
        >
          {doc.statusMessage}
        </p>
      )}
    </div>
  );
}
