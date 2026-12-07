import { useMemo, useRef, useState } from 'react';
import {
  FileText,
  Info,
  Search,
  UploadCloud,
  X,
} from 'lucide-react';
import type { DocumentFileType, KnowledgeDocument } from '../types';
import {
  formatDocumentDisplayName,
  formatFileSize,
  formatShortDate,
  validateDocumentFile,
} from '../utils/formatters';
import { DocumentCard } from '../components/DocumentCard';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { ConfirmationModal } from '../components/ConfirmationModal';

interface KnowledgeBasePageProps {
  documents: KnowledgeDocument[];
  onAddDocuments: (files: File[]) => void;
  onUploadDocument: (doc: KnowledgeDocument) => void;
  onDeleteDocument: (docId: string) => void;
}

const FILE_TYPE_FILTERS: Array<'ALL' | DocumentFileType> = ['ALL', 'PDF', 'TXT', 'DOCX'];

export function KnowledgeBasePage({
  documents,
  onAddDocuments,
  onUploadDocument,
  onDeleteDocument,
}: KnowledgeBasePageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | DocumentFileType>('ALL');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [viewingDoc, setViewingDoc] = useState<KnowledgeDocument | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<KnowledgeDocument | null>(null);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const validFiles: File[] = [];
    const errors: string[] = [];

    Array.from(fileList).forEach((file) => {
      const check = validateDocumentFile(file);
      if (check.valid) {
        validFiles.push(file);
      } else {
        errors.push(check.error);
      }
    });

    if (errors.length > 0) {
      setValidationError(errors[0]);
    } else {
      setValidationError(null);
    }

    if (validFiles.length > 0) {
      onAddDocuments(validFiles);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      const matchesType = typeFilter === 'ALL' || doc.fileType === typeFilter;
      const matchesSearch =
        !q ||
        doc.name.toLowerCase().includes(q) ||
        formatDocumentDisplayName(doc.name).toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });
  }, [documents, searchQuery, typeFilter]);

  return (
    <div className="h-full overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto flex w-full max-w-[900px] flex-col gap-6">
        {/* Page Header */}
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#171526] dark:text-[#F5F3FA]">
              Knowledge Base
            </h2>
            <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
              Manage the documents Querya uses to answer questions.
            </p>
          </div>
          <p className="text-xs font-medium text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
            {documents.length} {documents.length === 1 ? 'document' : 'documents'} in workspace
          </p>
        </div>

        {/* Transparent Backend Processing Notice */}
        <div className="flex items-start gap-3 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FA] px-4 py-3 text-xs text-[#4C1D95] dark:border-[#30264C] dark:bg-[#191529] dark:text-[#C4B5FD]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#7C3AED] dark:text-[#A78BFA]" />
          <p className="leading-relaxed">
            Approved official KJSIEIT documents from <code className="font-mono">knowledge_base/</code> are indexed automatically on the backend. Uploaded files are validated against the approved document manifest before parsing and vector indexing (<code className="font-mono">POST /api/documents/upload</code>).
          </p>
        </div>

        {/* Drag-and-Drop Upload Area */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-7 text-center transition-colors ${
            isDragging
              ? 'border-[#7C3AED] bg-[#EDE9FE]/50 dark:border-[#8B5CF6] dark:bg-[#231B3A]'
              : 'border-[#DCD6E8] bg-white hover:border-[#7C3AED]/50 dark:border-[#2C273D] dark:bg-[#151320] dark:hover:border-[#8B5CF6]/50'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.txt,.docx"
            onChange={(e) => handleFiles(e.target.files)}
            className="sr-only"
            id="kb-file-upload"
            aria-label="Upload college documents"
          />

          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#A78BFA]">
            <UploadCloud className="h-6 w-6" />
          </div>
          <h3 className="mt-3.5 text-sm font-semibold text-[#171526] dark:text-[#F5F3FA]">
            Drag and drop college documents here
          </h3>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            Supports PDF, TXT, and DOCX files up to 25 MB each.
          </p>
          <div className="mt-4">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#6D28D9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C3AED] dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              Browse Files
            </button>
          </div>
        </div>

        {/* File Validation Error */}
        {validationError && (
          <ErrorState
            title="Invalid file selection"
            message={validationError}
            onRetry={() => setValidationError(null)}
            retryLabel="Dismiss"
          />
        )}

        {/* Search & File Type Filter Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents by file name..."
              aria-label="Search documents"
              className="w-full rounded-xl border border-[#E7E3EF] bg-white py-2 pr-3.5 pl-10 text-sm text-[#171526] placeholder:text-[#9CA3AF] focus:border-[#7C3AED] focus:outline-none dark:border-[#2A263A] dark:bg-[#151320] dark:text-white dark:placeholder:text-[#75708F]"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by file type"
            className="inline-flex shrink-0 items-center rounded-xl border border-[#E7E3EF] bg-white p-1 dark:border-[#2A263A] dark:bg-[#151320]"
          >
            {FILE_TYPE_FILTERS.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                aria-pressed={typeFilter === type}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  typeFilter === type
                    ? 'bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#C4B5FD]'
                    : 'text-[#6B7280] hover:text-[#171526] dark:text-[#9CA3AF] dark:hover:text-white'
                }`}
              >
                {type === 'ALL' ? 'All Types' : type}
              </button>
            ))}
          </div>
        </div>

        {/* Documents List or Empty State */}
        {documents.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E3EF] bg-white dark:border-[#272336] dark:bg-[#151320]">
            <EmptyState
              icon={FileText}
              title="No documents uploaded yet"
              description="Select KJSIT handbooks, exam circulars, syllabus PDFs, or department notices to stage them for RAG indexing."
              action={
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#6D28D9]"
                >
                  Select First Document
                </button>
              }
            />
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E3EF] bg-white dark:border-[#272336] dark:bg-[#151320]">
            <EmptyState
              icon={Search}
              title="No matching documents"
              description="Try adjusting your search query or file type filter."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setTypeFilter('ALL');
                  }}
                  className="rounded-xl border border-[#E7E3EF] bg-white px-4 py-2 text-xs font-medium text-[#322E46] hover:bg-[#F5F3FA] dark:border-[#2A263A] dark:bg-[#191625] dark:text-[#E5E1F2]"
                >
                  Clear Filters
                </button>
              }
            />
          </div>
        ) : (
          <div className="space-y-3">
            {filteredDocuments.map((doc) => (
              <DocumentCard
                key={doc.id}
                document={doc}
                onView={setViewingDoc}
                onDelete={setDeletingDoc}
                onUploadToBackend={onUploadDocument}
              />
            ))}
          </div>
        )}
      </div>

      {/* View Document Details Modal */}
      {viewingDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="doc-viewer-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={() => setViewingDoc(null)}
            className="fixed inset-0 bg-[#171526]/40 backdrop-blur-[2px] dark:bg-black/60"
          />
          <div className="relative z-10 w-full max-w-xl rounded-2xl border border-[#E7E3EF] bg-white p-6 shadow-xl dark:border-[#2A263A] dark:bg-[#171422]">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h3
                  id="doc-viewer-title"
                  title={viewingDoc.name}
                  className="truncate text-base font-semibold text-[#171526] dark:text-[#F5F3FA]"
                >
                  {formatDocumentDisplayName(viewingDoc.name)}
                </h3>
                {viewingDoc.name !== formatDocumentDisplayName(viewingDoc.name) && (
                  <p className="mt-0.5 font-mono text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                    Original filename: {viewingDoc.name}
                  </p>
                )}
                <p className="mt-1 text-xs text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
                  {viewingDoc.fileType} · {formatFileSize(viewingDoc.sizeBytes)} · Added{' '}
                  {formatShortDate(viewingDoc.uploadedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingDoc(null)}
                aria-label="Close document preview"
                className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F5F3FA] dark:hover:bg-[#231F33]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] p-3.5 text-xs dark:border-[#2A263A] dark:bg-[#110F19]">
                <span className="font-semibold text-[#171526] dark:text-[#F5F3FA]">
                  Indexing Status:{' '}
                </span>
                <span className="capitalize text-[#6B7280] dark:text-[#BDB8D1]">
                  {viewingDoc.status}
                  {viewingDoc.statusMessage ? ` — ${viewingDoc.statusMessage}` : ''}
                </span>
              </div>

              {viewingDoc.localPreviewText ? (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                    Local Text Preview
                  </p>
                  <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] p-3.5 font-mono text-xs leading-relaxed text-[#262338] dark:border-[#2A263A] dark:bg-[#110F19] dark:text-[#DDD9EC]">
                    {viewingDoc.localPreviewText}
                  </pre>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#E7E3EF] p-5 text-center text-xs text-[#6B7280] dark:border-[#2A263A] dark:text-[#9CA3AF]">
                  Full document text extraction and chunk preview for {viewingDoc.fileType} files will be rendered once connected to the backend parser.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        open={deletingDoc !== null}
        title="Remove document?"
        description={
          deletingDoc
            ? `Remove "${deletingDoc.name}" from the Knowledge Base list? You can re-select it later.`
            : ''
        }
        confirmLabel="Remove Document"
        onConfirm={() => {
          if (deletingDoc) {
            onDeleteDocument(deletingDoc.id);
          }
          setDeletingDoc(null);
        }}
        onCancel={() => setDeletingDoc(null)}
      />
    </div>
  );
}
