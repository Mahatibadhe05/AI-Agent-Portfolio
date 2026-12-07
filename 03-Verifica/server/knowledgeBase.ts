import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type {
  KbChunkRecord,
  KbDocumentRecord,
  KbPageRecord,
  KbPageWarning,
} from '../src/types/verifica';
import { db as defaultDb } from './db';
import {
  computeBufferSha256,
  extractPdfFromBuffer,
  type ExtractedPdfResult,
} from './pdfExtractor';

export const DEFAULT_SOURCES_DIR = path.resolve(process.cwd(), 'data/sources');
export const DEFAULT_MANIFEST_PATH = path.resolve(process.cwd(), 'data/source_manifest.json');

export interface KbIngestSummary {
  fts5Enabled: boolean;
  indexed: number;
  unchanged: number;
  updated: number;
  failed: number;
  removed: number;
  totalDocuments: number;
  totalPages: number;
  usablePages: number;
  emptyPages: number;
  totalChunks: number;
  documents: KbDocumentRecord[];
}

export interface SanitizedSourceManifest {
  schemaVersion: 1;
  generatedAt: string;
  note: string;
  documents: Array<Omit<KbDocumentRecord, 'ingestedAt'> & { indexedAt: string }>;
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function createKnowledgeBaseStore(db: DatabaseSync) {
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS kb_documents (
      doc_id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      sha256 TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      publisher TEXT NOT NULL,
      publication_year INTEGER,
      report_edition_year INTEGER,
      publication_date TEXT NOT NULL,
      official_url TEXT NOT NULL,
      page_count INTEGER NOT NULL DEFAULT 0,
      usable_pages INTEGER NOT NULL DEFAULT 0,
      empty_pages INTEGER NOT NULL DEFAULT 0,
      chunk_count INTEGER NOT NULL DEFAULT 0,
      extraction_status TEXT NOT NULL,
      warnings_json TEXT NOT NULL,
      overlap_note TEXT,
      ingested_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS kb_pages (
      doc_id TEXT NOT NULL,
      page_number INTEGER NOT NULL,
      page_label TEXT,
      char_count INTEGER NOT NULL DEFAULT 0,
      is_usable INTEGER NOT NULL DEFAULT 1,
      warnings_json TEXT NOT NULL,
      PRIMARY KEY (doc_id, page_number),
      FOREIGN KEY (doc_id) REFERENCES kb_documents(doc_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS kb_chunks (
      evidence_id TEXT PRIMARY KEY,
      doc_id TEXT NOT NULL,
      page_number INTEGER NOT NULL,
      page_label TEXT,
      chunk_index INTEGER NOT NULL,
      original_passage TEXT NOT NULL,
      searchable_text TEXT NOT NULL,
      has_numeric INTEGER NOT NULL DEFAULT 0,
      warnings_json TEXT NOT NULL,
      FOREIGN KEY (doc_id) REFERENCES kb_documents(doc_id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_kb_chunks_doc_page
      ON kb_chunks(doc_id, page_number);
  `);

  try {
    db.exec(`ALTER TABLE kb_documents ADD COLUMN report_edition_year INTEGER;`);
  } catch {
    // Column already exists
  }

  let fts5Enabled = false;
  try {
    db.exec(`
      CREATE VIRTUAL TABLE IF NOT EXISTS kb_chunks_fts USING fts5(
        evidence_id UNINDEXED,
        doc_id UNINDEXED,
        title,
        publisher,
        original_passage,
        searchable_text,
        tokenize='unicode61'
      );
    `);
    fts5Enabled = true;
  } catch {
    fts5Enabled = false;
  }

  function mapDocRow(row: Record<string, unknown>): KbDocumentRecord {
    return {
      docId: String(row.doc_id),
      filename: String(row.filename),
      sha256: String(row.sha256),
      title: String(row.title),
      publisher: String(row.publisher),
      publicationYear:
        typeof row.publication_year === 'number' ? row.publication_year : null,
      reportEditionYear:
        typeof row.report_edition_year === 'number' ? row.report_edition_year : null,
      publicationDate: String(row.publication_date),
      officialUrl: String(row.official_url),
      pageCount: Number(row.page_count),
      usablePages: Number(row.usable_pages),
      emptyPages: Number(row.empty_pages),
      chunkCount: Number(row.chunk_count),
      extractionStatus: row.extraction_status as KbDocumentRecord['extractionStatus'],
      warnings: safeJsonParse<string[]>(String(row.warnings_json), []),
      overlapNote:
        typeof row.overlap_note === 'string' && row.overlap_note.length > 0
          ? row.overlap_note
          : undefined,
      ingestedAt: String(row.ingested_at),
    };
  }

  function listDocuments(): KbDocumentRecord[] {
    const rows = db
      .prepare(`SELECT * FROM kb_documents ORDER BY title ASC`)
      .all() as Array<Record<string, unknown>>;
    return rows.map(mapDocRow);
  }

  function getDocumentById(docId: string): KbDocumentRecord | null {
    const row = db
      .prepare(`SELECT * FROM kb_documents WHERE doc_id = ?`)
      .get(docId) as Record<string, unknown> | undefined;
    return row ? mapDocRow(row) : null;
  }

  function listPages(docId: string): KbPageRecord[] {
    const rows = db
      .prepare(
        `SELECT doc_id, page_number, page_label, char_count, is_usable, warnings_json
         FROM kb_pages WHERE doc_id = ? ORDER BY page_number ASC`
      )
      .all(docId) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      docId: String(r.doc_id),
      pageNumber: Number(r.page_number),
      pageLabel: typeof r.page_label === 'string' ? r.page_label : null,
      charCount: Number(r.char_count),
      isUsable: Number(r.is_usable) === 1,
      warnings: safeJsonParse<KbPageWarning[]>(String(r.warnings_json), []),
    }));
  }

  function listChunks(docId: string, limit = 100): KbChunkRecord[] {
    const rows = db
      .prepare(
        `SELECT evidence_id, doc_id, page_number, page_label, chunk_index,
                original_passage, searchable_text, has_numeric, warnings_json
         FROM kb_chunks WHERE doc_id = ? ORDER BY page_number ASC, chunk_index ASC LIMIT ?`
      )
      .all(docId, limit) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      evidenceId: String(r.evidence_id),
      docId: String(r.doc_id),
      pageNumber: Number(r.page_number),
      pageLabel: typeof r.page_label === 'string' ? r.page_label : null,
      chunkIndex: Number(r.chunk_index),
      originalPassage: String(r.original_passage),
      searchableText: String(r.searchable_text),
      hasNumeric: Number(r.has_numeric) === 1,
      warnings: safeJsonParse<KbPageWarning[]>(String(r.warnings_json), []),
    }));
  }

  function deleteDocumentRecords(docId: string): void {
    if (fts5Enabled) {
      db.prepare(`DELETE FROM kb_chunks_fts WHERE doc_id = ?`).run(docId);
    }
    db.prepare(`DELETE FROM kb_chunks WHERE doc_id = ?`).run(docId);
    db.prepare(`DELETE FROM kb_pages WHERE doc_id = ?`).run(docId);
    db.prepare(`DELETE FROM kb_documents WHERE doc_id = ?`).run(docId);
  }

  function saveExtractedDocument(extracted: ExtractedPdfResult): void {
    const { document, pages, chunks } = extracted;
    db.exec('BEGIN IMMEDIATE;');
    try {
      // Remove any stale records sharing the same doc_id, sha256, or filename
      const conflicting = db
        .prepare(
          `SELECT doc_id FROM kb_documents WHERE doc_id = ? OR sha256 = ? OR filename = ?`
        )
        .all(document.docId, document.sha256, document.filename) as Array<{
        doc_id: string;
      }>;
      for (const row of conflicting) {
        deleteDocumentRecords(row.doc_id);
      }

      db.prepare(`
        INSERT INTO kb_documents (
          doc_id, filename, sha256, title, publisher, publication_year,
          report_edition_year, publication_date, official_url, page_count,
          usable_pages, empty_pages, chunk_count, extraction_status,
          warnings_json, overlap_note, ingested_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        document.docId,
        document.filename,
        document.sha256,
        document.title,
        document.publisher,
        document.publicationYear,
        document.reportEditionYear ?? null,
        document.publicationDate,
        document.officialUrl,
        document.pageCount,
        document.usablePages,
        document.emptyPages,
        document.chunkCount,
        document.extractionStatus,
        JSON.stringify(document.warnings),
        document.overlapNote ?? null,
        document.ingestedAt
      );

      const pageStmt = db.prepare(`
        INSERT INTO kb_pages (
          doc_id, page_number, page_label, char_count, is_usable, warnings_json
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const p of pages) {
        pageStmt.run(
          p.docId,
          p.pageNumber,
          p.pageLabel,
          p.charCount,
          p.isUsable ? 1 : 0,
          JSON.stringify(p.warnings)
        );
      }

      const chunkStmt = db.prepare(`
        INSERT INTO kb_chunks (
          evidence_id, doc_id, page_number, page_label, chunk_index,
          original_passage, searchable_text, has_numeric, warnings_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const ftsStmt = fts5Enabled
        ? db.prepare(`
            INSERT INTO kb_chunks_fts (
              evidence_id, doc_id, title, publisher, original_passage, searchable_text
            ) VALUES (?, ?, ?, ?, ?, ?)
          `)
        : null;

      for (const c of chunks) {
        chunkStmt.run(
          c.evidenceId,
          c.docId,
          c.pageNumber,
          c.pageLabel,
          c.chunkIndex,
          c.originalPassage,
          c.searchableText,
          c.hasNumeric ? 1 : 0,
          JSON.stringify(c.warnings)
        );
        if (ftsStmt) {
          ftsStmt.run(
            c.evidenceId,
            c.docId,
            document.title,
            document.publisher,
            c.originalPassage,
            c.searchableText
          );
        }
      }

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }

  async function ingestBuffer(
    buf: Buffer,
    filename: string,
    options?: { force?: boolean }
  ): Promise<{ action: 'indexed' | 'unchanged' | 'updated' | 'failed'; document: KbDocumentRecord }> {
    const safeName = path.basename(filename);
    const sha256 = computeBufferSha256(buf);
    const existingByName = db
      .prepare(`SELECT * FROM kb_documents WHERE filename = ?`)
      .get(safeName) as Record<string, unknown> | undefined;
    const existingByHash = db
      .prepare(`SELECT * FROM kb_documents WHERE sha256 = ?`)
      .get(sha256) as Record<string, unknown> | undefined;

    if (
      !options?.force &&
      existingByHash &&
      String(existingByHash.extraction_status) !== 'failed'
    ) {
      return { action: 'unchanged', document: mapDocRow(existingByHash) };
    }

    const extracted = await extractPdfFromBuffer(buf, safeName, sha256);
    saveExtractedDocument(extracted);

    if (extracted.document.extractionStatus === 'failed') {
      return { action: 'failed', document: extracted.document };
    }

    return {
      action: existingByName || existingByHash ? 'updated' : 'indexed',
      document: extracted.document,
    };
  }

  async function ingestDirectory(
    sourcesDir = DEFAULT_SOURCES_DIR,
    options?: { force?: boolean; pruneMissing?: boolean }
  ): Promise<KbIngestSummary> {
    const resolvedDir = path.resolve(sourcesDir);
    if (!fs.existsSync(resolvedDir)) {
      const existingDocs = listDocuments();
      return {
        fts5Enabled,
        indexed: 0,
        unchanged: existingDocs.length,
        updated: 0,
        failed: 0,
        removed: 0,
        totalDocuments: existingDocs.length,
        totalPages: existingDocs.reduce((a, d) => a + d.pageCount, 0),
        usablePages: existingDocs.reduce((a, d) => a + d.usablePages, 0),
        emptyPages: existingDocs.reduce((a, d) => a + d.emptyPages, 0),
        totalChunks: existingDocs.reduce((a, d) => a + d.chunkCount, 0),
        documents: existingDocs,
      };
    }

    const entries = fs
      .readdirSync(resolvedDir, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.toLowerCase().endsWith('.pdf'))
      .sort((a, b) => a.name.localeCompare(b.name));

    const presentNames = new Set(entries.map((e) => e.name));
    let indexed = 0;
    let unchanged = 0;
    let updated = 0;
    let failed = 0;
    let removed = 0;

    if (options?.pruneMissing !== false) {
      for (const existing of listDocuments()) {
        if (!presentNames.has(existing.filename)) {
          db.exec('BEGIN IMMEDIATE;');
          try {
            deleteDocumentRecords(existing.docId);
            db.exec('COMMIT;');
            removed++;
          } catch (err) {
            db.exec('ROLLBACK;');
            throw err;
          }
        }
      }
    }

    for (const entry of entries) {
      const fullPath = path.join(resolvedDir, entry.name);
      const buf = fs.readFileSync(fullPath);
      const res = await ingestBuffer(buf, entry.name, { force: options?.force });
      if (res.action === 'indexed') indexed++;
      else if (res.action === 'unchanged') unchanged++;
      else if (res.action === 'updated') updated++;
      else if (res.action === 'failed') failed++;
    }

    const documents = listDocuments();
    return {
      fts5Enabled,
      indexed,
      unchanged,
      updated,
      failed,
      removed,
      totalDocuments: documents.length,
      totalPages: documents.reduce((a, d) => a + d.pageCount, 0),
      usablePages: documents.reduce((a, d) => a + d.usablePages, 0),
      emptyPages: documents.reduce((a, d) => a + d.emptyPages, 0),
      totalChunks: documents.reduce((a, d) => a + d.chunkCount, 0),
      documents,
    };
  }

  function writeSanitizedManifest(manifestPath = DEFAULT_MANIFEST_PATH): SanitizedSourceManifest {
    const docs = listDocuments();
    const manifest: SanitizedSourceManifest = {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      note: 'Sanitized metadata manifest of local research PDFs. Original PDFs and extracted full-text passages are excluded from version control.',
      documents: docs.map(({ ingestedAt, ...rest }) => ({
        ...rest,
        indexedAt: ingestedAt,
      })),
    };
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');
    return manifest;
  }

  /**
   * Resolves a document ID safely to a PDF file inside `sourcesDir`.
   * Prevents path traversal and never accepts raw filesystem paths from clients.
   */
  function resolveSafePdfPath(
    docId: string,
    sourcesDir = DEFAULT_SOURCES_DIR
  ): { ok: true; filePath: string; filename: string } | { ok: false; status: number; error: string } {
    if (!/^[A-Za-z0-9_-]{3,64}$/.test(docId)) {
      return { ok: false, status: 400, error: 'Invalid document identifier.' };
    }
    const doc = getDocumentById(docId);
    if (!doc) {
      return { ok: false, status: 404, error: 'Document not found in knowledge base.' };
    }

    const baseName = path.basename(doc.filename);
    if (
      baseName !== doc.filename ||
      baseName.includes('..') ||
      !baseName.toLowerCase().endsWith('.pdf')
    ) {
      return { ok: false, status: 403, error: 'Unsafe document filename blocked.' };
    }

    const rootDir = path.resolve(sourcesDir);
    const targetPath = path.resolve(rootDir, baseName);
    const rel = path.relative(rootDir, targetPath);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      return { ok: false, status: 403, error: 'Path traversal attempt blocked.' };
    }

    if (!fs.existsSync(targetPath)) {
      return { ok: false, status: 404, error: 'Source PDF file not found on local disk.' };
    }

    return { ok: true, filePath: targetPath, filename: baseName };
  }

  return {
    isFts5Enabled: () => fts5Enabled,
    listDocuments,
    getDocumentById,
    listPages,
    listChunks,
    ingestBuffer,
    ingestDirectory,
    writeSanitizedManifest,
    resolveSafePdfPath,
    deleteDocumentRecords,
  };
}

export const knowledgeBase = createKnowledgeBaseStore(defaultDb);
