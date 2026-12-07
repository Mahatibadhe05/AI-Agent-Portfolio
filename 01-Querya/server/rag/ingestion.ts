import fs from 'node:fs';
import path from 'node:path';
import type { ServerConfig } from '../config';
import { readJsonSync, writeJsonAtomicSync } from '../storage/jsonStore';
import type {
  BackendDocumentRecord,
  ExtractedPage,
  TextChunk,
  VectorIndexFile,
} from '../types';
import { ForbiddenError, NotFoundError, ValidationError } from '../utils/errors';
import { chunkExtractedPages } from './chunker';
import {
  APPROVED_DOCUMENTS_MANIFEST,
  findApprovedDocumentByFilename,
} from './manifest';
import { extractPdfFile, sha256Buffer } from './pdfExtractor';

export interface IngestionReport {
  documentsProcessed: number;
  documentsSkippedUnchanged: number;
  missingManifestFiles: string[];
  unapprovedFilesSkipped: string[];
  totalPages: number;
  totalEmptyPages: number;
  totalChunks: number;
  documents: Array<{
    id: string;
    name: string;
    pageCount: number;
    emptyPageCount: number;
    emptyPages: number[];
    chunkCount: number;
    status: 'ingested' | 'unchanged';
    warnings: string[];
  }>;
}

export class DocumentStore {
  private readonly docsFile: string;
  private readonly pagesFile: string;
  private readonly chunksFile: string;
  private readonly vectorIndexFile: string;
  private readonly config: ServerConfig;

  constructor(config: ServerConfig) {
    this.config = config;
    this.docsFile = path.join(config.dataDir, 'documents.json');
    this.pagesFile = path.join(config.dataDir, 'extracted_pages.json');
    this.chunksFile = path.join(config.dataDir, 'chunks.json');
    this.vectorIndexFile = path.join(config.dataDir, 'vector_index.json');
  }

  public getDocuments(): BackendDocumentRecord[] {
    return readJsonSync<BackendDocumentRecord[]>(this.docsFile, []);
  }

  public getPages(): ExtractedPage[] {
    return readJsonSync<ExtractedPage[]>(this.pagesFile, []);
  }

  public getChunks(): TextChunk[] {
    return readJsonSync<TextChunk[]>(this.chunksFile, []);
  }

  public getVectorIndex(): VectorIndexFile {
    return readJsonSync<VectorIndexFile>(this.vectorIndexFile, {
      model: this.config.geminiEmbeddingModel,
      dimensions: this.config.geminiEmbeddingDimensions,
      updatedAt: new Date(0).toISOString(),
      vectors: {},
    });
  }

  public saveVectorIndex(index: VectorIndexFile): void {
    writeJsonAtomicSync(this.vectorIndexFile, index);
  }

  public async ingestKnowledgeBase(force = false): Promise<IngestionReport> {
    if (!fs.existsSync(this.config.knowledgeBaseDir)) {
      throw new ValidationError(
        `Knowledge base directory not found at "${this.config.knowledgeBaseDir}".`
      );
    }

    const diskFiles = fs
      .readdirSync(this.config.knowledgeBaseDir)
      .filter((f) => f.toLowerCase().endsWith('.pdf'));

    const unapprovedFilesSkipped = diskFiles.filter(
      (f) => !findApprovedDocumentByFilename(f)
    );

    const existingDocs = this.getDocuments();
    const existingPages = this.getPages();
    const existingChunks = this.getChunks();

    const docMap = new Map(existingDocs.map((d) => [d.id, d]));
    const pagesByDoc = new Map<string, ExtractedPage[]>();
    for (const p of existingPages) {
      const arr = pagesByDoc.get(p.documentId) ?? [];
      arr.push(p);
      pagesByDoc.set(p.documentId, arr);
    }
    const chunksByDoc = new Map<string, TextChunk[]>();
    for (const c of existingChunks) {
      const arr = chunksByDoc.get(c.documentId) ?? [];
      arr.push(c);
      chunksByDoc.set(c.documentId, arr);
    }

    const missingManifestFiles: string[] = [];
    const reportDocs: IngestionReport['documents'] = [];
    let documentsProcessed = 0;
    let documentsSkippedUnchanged = 0;

    const nextDocs: BackendDocumentRecord[] = [];
    const nextPages: ExtractedPage[] = [];
    const nextChunks: TextChunk[] = [];

    for (const spec of APPROVED_DOCUMENTS_MANIFEST) {
      const fullPath = path.join(this.config.knowledgeBaseDir, spec.filename);
      if (!fs.existsSync(fullPath)) {
        missingManifestFiles.push(spec.filename);
        continue;
      }

      const fileBuffer = fs.readFileSync(fullPath);
      const currentHash = sha256Buffer(fileBuffer);
      const prevDoc = docMap.get(spec.id);
      const prevPages = pagesByDoc.get(spec.id) ?? [];
      const prevChunks = chunksByDoc.get(spec.id) ?? [];

      if (
        !force &&
        prevDoc &&
        prevDoc.contentHash === currentHash &&
        prevPages.length === prevDoc.pageCount &&
        prevChunks.length === prevDoc.chunkCount
      ) {
        nextDocs.push(prevDoc);
        nextPages.push(...prevPages);
        nextChunks.push(...prevChunks);
        documentsSkippedUnchanged += 1;

        reportDocs.push({
          id: prevDoc.id,
          name: prevDoc.name,
          pageCount: prevDoc.pageCount,
          emptyPageCount: prevDoc.emptyPageCount,
          emptyPages: prevDoc.emptyPages,
          chunkCount: prevDoc.chunkCount,
          status: 'unchanged',
          warnings: prevDoc.warnings,
        });
        continue;
      }

      const extraction = await extractPdfFile(fullPath, spec.id, spec.filename);
      const docChunks = chunkExtractedPages(extraction.pages);
      const vectorIndex = this.getVectorIndex();
      const embeddedCount = docChunks.filter((c) => {
        const vec = vectorIndex.vectors[c.chunkId];
        return (
          vec &&
          vec.textHash === c.textHash &&
          vec.model === this.config.geminiEmbeddingModel &&
          vec.dimensions === this.config.geminiEmbeddingDimensions
        );
      }).length;

      const now = new Date().toISOString();
      const previewSnippet = extraction.pages
        .filter((p) => !p.isEmptyOrUnreadable)
        .slice(0, 2)
        .map((p) => `--- PDF Page ${p.pdfPageNumber} ---\n${p.text}`)
        .join('\n\n')
        .slice(0, 4000);

      const record: BackendDocumentRecord = {
        id: spec.id,
        name: spec.filename,
        displayTitle: spec.displayTitle,
        fileType: 'PDF',
        sizeBytes: extraction.sizeBytes,
        contentHash: extraction.contentHash,
        uploadedAt: prevDoc?.uploadedAt ?? now,
        ingestedAt: now,
        status: 'ready',
        uploadProgress: 100,
        statusMessage:
          embeddedCount === docChunks.length && docChunks.length > 0
            ? `Indexed (${extraction.pageCount} pages, ${docChunks.length} chunks, embeddings synced).`
            : `Extracted locally (${extraction.pageCount} pages, ${docChunks.length} chunks). Run embedding sync for semantic vectors.`,
        pageCount: extraction.pageCount,
        emptyPageCount: extraction.emptyPageCount,
        emptyPages: extraction.emptyPages,
        chunkCount: docChunks.length,
        embeddedChunkCount: embeddedCount,
        approvedOfficial: true,
        warnings: extraction.warnings,
        localPreviewText: previewSnippet,
      };

      nextDocs.push(record);
      nextPages.push(...extraction.pages);
      nextChunks.push(...docChunks);
      documentsProcessed += 1;

      reportDocs.push({
        id: record.id,
        name: record.name,
        pageCount: record.pageCount,
        emptyPageCount: record.emptyPageCount,
        emptyPages: record.emptyPages,
        chunkCount: record.chunkCount,
        status: 'ingested',
        warnings: record.warnings,
      });
    }

    // Deduplicate by contentHash just in case
    const seenHashes = new Set<string>();
    const dedupedDocs: BackendDocumentRecord[] = [];
    for (const d of nextDocs) {
      if (!seenHashes.has(d.contentHash)) {
        seenHashes.add(d.contentHash);
        dedupedDocs.push(d);
      }
    }

    const needsMetadataWrite =
      documentsProcessed > 0 ||
      dedupedDocs.length !== existingDocs.length ||
      nextPages.length !== existingPages.length ||
      nextChunks.length !== existingChunks.length ||
      missingManifestFiles.length > 0;

    if (needsMetadataWrite) {
      writeJsonAtomicSync(this.docsFile, dedupedDocs);
      writeJsonAtomicSync(this.pagesFile, nextPages);
      writeJsonAtomicSync(this.chunksFile, nextChunks);
    }

    // Prune orphaned vectors whose chunkId no longer exists
    const validChunkIds = new Set(nextChunks.map((c) => c.chunkId));
    const currentIndex = this.getVectorIndex();
    let pruned = false;
    for (const chunkId of Object.keys(currentIndex.vectors)) {
      if (!validChunkIds.has(chunkId)) {
        delete currentIndex.vectors[chunkId];
        pruned = true;
      }
    }
    if (pruned) {
      currentIndex.updatedAt = new Date().toISOString();
      this.saveVectorIndex(currentIndex);
    }

    return {
      documentsProcessed,
      documentsSkippedUnchanged,
      missingManifestFiles,
      unapprovedFilesSkipped,
      totalPages: nextPages.length,
      totalEmptyPages: nextPages.filter((p) => p.isEmptyOrUnreadable).length,
      totalChunks: nextChunks.length,
      documents: reportDocs,
    };
  }

  public async handleApprovedUpload(
    file: { originalname: string; buffer: Buffer; size: number },
    adminApprovalHeader?: string
  ): Promise<BackendDocumentRecord> {
    const manifestEntry = findApprovedDocumentByFilename(file.originalname);
    const hasAdminSecret =
      this.config.adminUploadSecret.length > 0 &&
      adminApprovalHeader === this.config.adminUploadSecret;

    if (!manifestEntry && !hasAdminSecret) {
      throw new ForbiddenError(
        `Upload rejected: "${file.originalname}" is not in the approved KJSIEIT official document manifest. Arbitrary attachments cannot be indexed as institutional sources.`
      );
    }

    const diskPath = manifestEntry
      ? path.join(this.config.knowledgeBaseDir, manifestEntry.filename)
      : null;

    if (manifestEntry && diskPath && fs.existsSync(diskPath)) {
      const diskHash = sha256Buffer(fs.readFileSync(diskPath));
      const uploadHash = sha256Buffer(file.buffer);
      if (diskHash !== uploadHash && !hasAdminSecret) {
        throw new ForbiddenError(
          `Upload rejected: "${file.originalname}" hash does not match the approved official PDF on disk.`
        );
      }
    }

    await this.ingestKnowledgeBase(false);
    const updated = this.getDocuments().find(
      (d) => d.name === file.originalname
    );
    if (!updated) {
      throw new NotFoundError(
        `Approved document "${file.originalname}" is not available in knowledge_base/.`
      );
    }
    return updated;
  }

  public deleteDocument(documentId: string): void {
    const docs = this.getDocuments();
    const target = docs.find((d) => d.id === documentId);
    if (!target) {
      throw new NotFoundError(`Document "${documentId}" not found.`);
    }

    const remainingDocs = docs.filter((d) => d.id !== documentId);
    const remainingPages = this.getPages().filter(
      (p) => p.documentId !== documentId
    );
    const remainingChunks = this.getChunks().filter(
      (c) => c.documentId !== documentId
    );

    writeJsonAtomicSync(this.docsFile, remainingDocs);
    writeJsonAtomicSync(this.pagesFile, remainingPages);
    writeJsonAtomicSync(this.chunksFile, remainingChunks);

    const vectorIndex = this.getVectorIndex();
    let changed = false;
    for (const [chunkId, rec] of Object.entries(vectorIndex.vectors)) {
      if (rec.documentId === documentId) {
        delete vectorIndex.vectors[chunkId];
        changed = true;
      }
    }
    if (changed) {
      vectorIndex.updatedAt = new Date().toISOString();
      this.saveVectorIndex(vectorIndex);
    }
  }

  public refreshDocumentEmbeddingCounts(): void {
    const docs = this.getDocuments();
    const chunks = this.getChunks();
    const index = this.getVectorIndex();

    const updatedDocs = docs.map((doc) => {
      const docChunks = chunks.filter((c) => c.documentId === doc.id);
      const embeddedCount = docChunks.filter((c) => {
        const rec = index.vectors[c.chunkId];
        return (
          rec &&
          rec.textHash === c.textHash &&
          rec.model === this.config.geminiEmbeddingModel &&
          rec.dimensions === this.config.geminiEmbeddingDimensions
        );
      }).length;

      return {
        ...doc,
        embeddedChunkCount: embeddedCount,
        statusMessage:
          embeddedCount === docChunks.length && docChunks.length > 0
            ? `Ready (${doc.pageCount} pages, ${doc.chunkCount} chunks, ${embeddedCount} vectors indexed).`
            : `Extracted (${doc.pageCount} pages, ${doc.chunkCount} chunks, ${embeddedCount}/${docChunks.length} vectors).`,
      };
    });

    writeJsonAtomicSync(this.docsFile, updatedDocs);
  }
}
