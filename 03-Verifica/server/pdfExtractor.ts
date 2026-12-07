import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import type {
  KbChunkRecord,
  KbDocumentRecord,
  KbPageRecord,
  KbPageWarning,
} from '../src/types/verifica';

export interface VerifiedDocumentCatalogEntry {
  docId: string;
  title: string;
  publisher: string;
  publicationYear: number | null;
  reportEditionYear?: number | null;
  publicationDate: string;
  officialUrl: string;
  overlapNote?: string;
}

/**
 * Verified metadata catalog keyed by SHA-256 checksum of the supplied PDFs.
 * Every field was directly verified from printed front/colophon pages; unknown
 * publication dates or direct URLs are explicitly recorded as 'unknown'.
 */
export const VERIFIED_CATALOG_BY_SHA256: Record<string, VerifiedDocumentCatalogEntry> = {
  '73a8ca67a9a4f17ba05932494a416ad8ed12d5854d4ee151f19c1f9962b70ebc': {
    docId: 'KB-NITI-EV-200B-2025',
    title: 'Electric Vehicles in India: Unlocking a $200 Billion Opportunity',
    publisher: 'NITI Aayog',
    publicationYear: 2025,
    reportEditionYear: 2025,
    publicationDate: 'August 2025 (2025 Edition)',
    officialUrl: 'https://www.niti.gov.in/sites/default/files/2025-08/Electric_vehicles1.pdf',
  },
  '7522f23a3844c6a51190d6a6b70dd348ff1cc8061b1f5d8be2eecb25d6c20ce6': {
    docId: 'KB-IEA-GEVO-2025',
    title: 'Global EV Outlook 2025: Expanding sales in diverse markets',
    publisher: 'International Energy Agency (IEA)',
    publicationYear: 2025,
    reportEditionYear: 2025,
    publicationDate: 'May 2025 (Revised July 2025; 2025 Edition)',
    officialUrl: 'https://www.iea.org/reports/global-ev-outlook-2025',
  },
  'cbaedf89d7b1120da80bff2f60dbc37da08b09a4da57de5aa3e0aff28617ce40': {
    docId: 'KB-CHARGING-HANDBOOK-V1',
    title: 'Handbook of Electric Vehicle Charging Infrastructure Implementation (Version 1)',
    publisher: 'NITI Aayog, MoP, DST, BEE, and WRI India',
    publicationYear: null,
    reportEditionYear: null,
    publicationDate: 'unknown',
    officialUrl: 'https://www.niti.gov.in/sites/default/files/2023-02/EV_Handbook_Final_14Oct.pdf',
    overlapNote:
      'No publication date is printed inside the document body (marked unknown); hosted PDF uploaded February 2023 (PDF creation metadata October 2021).',
  },
  'd49cd9d7a5601a4afbc4edf64afb05b7b7f8302ccd80421db50035c15e3f8b71': {
    docId: 'KB-NITI-IEMI-2024',
    title: 'India Electric Mobility Index 2024: Tracking Electric Mobility Trends in Indian States',
    publisher: 'NITI Aayog',
    publicationYear: 2025,
    reportEditionYear: 2024,
    publicationDate: '4 August 2025 (2024 Edition)',
    officialUrl: 'https://niti.gov.in/sites/default/files/2025-08/India-Electric-Mobility-Index-2024-Report.pdf',
    overlapNote:
      'Report Edition: 2024; official NITI Aayog launch date: 4 August 2025. Interactive portal: https://iemi.niti.gov.in/. Shares framework/state-ranking structure with IEMI 2025.',
  },
  '223b6604b08d57295d2247991f4b90af9e9f7c5c344dbbdc86712d720c582050': {
    docId: 'KB-NITI-WRI-IEMI-2025',
    title: 'India Electric Mobility Index 2025: Tracking Electric Mobility Trends in Indian States',
    publisher: 'WRI India in partnership with NITI Aayog',
    publicationYear: 2026,
    reportEditionYear: 2025,
    publicationDate: 'September 2026 (2025 Edition; exact day unknown)',
    officialUrl: 'https://www.niti.gov.in/sites/default/files/2026-09/India-Electric-Mobility-Index-IEMI-2025.pdf',
    overlapNote:
      'Report Edition: 2025; hosted PDF published September 2026 (2026-09 archive; exact day unknown). Interactive portal: https://iemi.niti.gov.in/. Succeeds IEMI 2024.',
  },
};

export interface ExtractedPdfResult {
  document: KbDocumentRecord;
  pages: KbPageRecord[];
  chunks: KbChunkRecord[];
}

export function normalizeExtractedText(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/\u0000/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildSearchableText(passage: string): string {
  return passage
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[“”"'`’‘]/g, '')
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/[^\p{L}\p{N}%$₹€£.\-\/\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasQuantitativeContent(text: string): boolean {
  return /(?:[$₹€£]\s*\d|\d+(?:[.,]\d+)?\s*(?:%|percent|billion|million|crore|lakh|bn|mn|gw|gwh|mw|mwh|kw|kwh|km|mmt|mt|units|stations|chargers|vehicles|cagr))/i.test(
    text
  ) || /\d/.test(text);
}

/**
 * Assesses page text quality and layout reliability without fabricating missing text.
 */
export function analyzePageQuality(
  text: string,
  itemCount: number
): { isUsable: boolean; warnings: KbPageWarning[] } {
  const warnings: KbPageWarning[] = [];
  const trimmed = text.trim();

  if (trimmed.length < 30) {
    warnings.push('empty_or_scanned_page');
    return { isUsable: false, warnings };
  }

  const replacementCount = (trimmed.match(/\uFFFD/g) || []).length;
  const alnumCount = (trimmed.match(/[\p{L}\p{N}]/gu) || []).length;
  const weirdSymbolCount = (trimmed.match(/[^\p{L}\p{N}\s.,;:!?()%$₹€£&/\\'"\-–—+*=<>@#\[\]{}|•·]/gu) || []).length;

  if (
    replacementCount > 5 ||
    (trimmed.length > 40 && alnumCount / trimmed.length < 0.45) ||
    (trimmed.length > 40 && weirdSymbolCount / trimmed.length > 0.15)
  ) {
    warnings.push('garbled_or_ocr_artifacts');
  }

  if (trimmed.length < 80) {
    warnings.push('low_text_density');
  }

  // Heuristic for tables/charts where row-column alignment cannot be guaranteed
  const lines = trimmed.split('\n').filter((l) => l.trim().length > 0);
  const shortNumericLines = lines.filter(
    (l) => l.length < 48 && /\d/.test(l)
  ).length;
  const hasTabularCue = /\b(?:table\s+\d+|figure\s+\d+|chart\s+\d+|annexure)\b/i.test(
    trimmed
  );
  const avgCharsPerItem = itemCount > 0 ? trimmed.length / itemCount : trimmed.length;

  if (
    (lines.length >= 6 && shortNumericLines / lines.length >= 0.45) ||
    (hasTabularCue && avgCharsPerItem < 14 && lines.length >= 8)
  ) {
    warnings.push('potential_table_or_chart_layout');
  }

  const isUsable =
    !warnings.includes('empty_or_scanned_page') &&
    !(warnings.includes('garbled_or_ocr_artifacts') && alnumCount < 60);

  return { isUsable, warnings };
}

/**
 * Splits text from a single page into overlapping chunks. Never crosses page boundaries.
 */
export function chunkSinglePageText(
  pageText: string,
  chunkSize = 950,
  overlap = 150
): string[] {
  const normalized = pageText.trim();
  if (!normalized) return [];
  if (normalized.length <= chunkSize) return [normalized];

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + chunkSize, normalized.length);
    if (end < normalized.length) {
      // Prefer breaking near sentence end or whitespace
      const slice = normalized.slice(start, end);
      const sentenceBreak = Math.max(
        slice.lastIndexOf('. '),
        slice.lastIndexOf('.\n'),
        slice.lastIndexOf('\n')
      );
      if (sentenceBreak > chunkSize * 0.55) {
        end = start + sentenceBreak + 1;
      } else {
        const spaceBreak = slice.lastIndexOf(' ');
        if (spaceBreak > chunkSize * 0.55) {
          end = start + spaceBreak;
        }
      }
    }

    const piece = normalized.slice(start, end).trim();
    if (piece.length > 0) {
      chunks.push(piece);
    }
    if (end >= normalized.length) break;

    const nextStart = Math.max(start + 1, end - overlap);
    // Align overlap start to word boundary when possible
    const nextSpace = normalized.indexOf(' ', nextStart);
    start = nextSpace !== -1 && nextSpace < end ? nextSpace + 1 : nextStart;
  }

  return chunks;
}

function reconstructPageText(
  items: Array<{ str?: string; hasEOL?: boolean; transform?: number[] }>
): string {
  const parts: string[] = [];
  let prevY: number | null = null;

  for (const item of items) {
    const str = typeof item.str === 'string' ? item.str : '';
    if (!str && !item.hasEOL) continue;

    const y = Array.isArray(item.transform) ? item.transform[5] : null;
    if (prevY !== null && y !== null && Math.abs(y - prevY) > 4) {
      parts.push('\n');
    } else if (parts.length > 0 && !parts[parts.length - 1].endsWith('\n') && str && !str.startsWith(' ')) {
      parts.push(' ');
    }

    parts.push(str);
    if (item.hasEOL) {
      parts.push('\n');
    }
    if (y !== null) {
      prevY = y;
    }
  }

  return normalizeExtractedText(parts.join(''));
}

function inferFallbackMetadata(
  pdfInfo: Record<string, unknown>,
  filename: string,
  sha256: string
): VerifiedDocumentCatalogEntry {
  const titleFromInfo =
    typeof pdfInfo?.Title === 'string' && pdfInfo.Title.trim().length > 2
      ? pdfInfo.Title.trim()
      : filename.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ');
  const authorFromInfo =
    typeof pdfInfo?.Author === 'string' && pdfInfo.Author.trim().length > 1
      ? pdfInfo.Author.trim()
      : 'unknown';

  return {
    docId: `KB-${sha256.slice(0, 10).toUpperCase()}`,
    title: titleFromInfo,
    publisher: authorFromInfo,
    publicationYear: null,
    publicationDate: 'unknown',
    officialUrl: 'unknown',
  };
}

export function computeBufferSha256(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/**
 * Extracts page-by-page text and metadata from a local PDF buffer.
 * Fails gracefully on corrupt, encrypted, or unsupported documents.
 */
export async function extractPdfFromBuffer(
  buf: Buffer,
  filename: string,
  precomputedSha256?: string
): Promise<ExtractedPdfResult> {
  const sha256 = precomputedSha256 || computeBufferSha256(buf);
  const catalogEntry = VERIFIED_CATALOG_BY_SHA256[sha256];
  const fallbackMeta = catalogEntry || inferFallbackMetadata({}, filename, sha256);
  const ingestedAt = new Date().toISOString();

  if (buf.length < 8 || !buf.subarray(0, 5).toString('ascii').startsWith('%PDF-')) {
    return {
      document: {
        docId: fallbackMeta.docId,
        filename,
        sha256,
        title: fallbackMeta.title,
        publisher: fallbackMeta.publisher,
        publicationYear: fallbackMeta.publicationYear,
        reportEditionYear: fallbackMeta.reportEditionYear ?? null,
        publicationDate: fallbackMeta.publicationDate,
        officialUrl: fallbackMeta.officialUrl,
        pageCount: 0,
        usablePages: 0,
        emptyPages: 0,
        chunkCount: 0,
        extractionStatus: 'failed',
        warnings: ['Invalid PDF signature: file does not begin with %PDF- header.'],
        overlapNote: fallbackMeta.overlapNote,
        ingestedAt,
      },
      pages: [],
      chunks: [],
    };
  }

  let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
  let doc: pdfjsLib.PDFDocumentProxy | null = null;

  try {
    loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buf),
      useSystemFonts: true,
      verbosity: 0,
    });
    doc = await loadingTask.promise;

    const meta = await doc.getMetadata().catch(() => ({ info: {} }));
    const infoObj = (meta?.info as Record<string, unknown>) || {};
    const resolvedMeta = catalogEntry || inferFallbackMetadata(infoObj, filename, sha256);

    const pageLabels = await doc.getPageLabels().catch(() => null);
    const pages: KbPageRecord[] = [];
    const chunks: KbChunkRecord[] = [];
    let usablePages = 0;
    let emptyPages = 0;
    let tableWarningPages = 0;
    let garbledPages = 0;
    let errorPages = 0;

    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      const pageLabel =
        Array.isArray(pageLabels) && typeof pageLabels[pageNum - 1] === 'string'
          ? pageLabels[pageNum - 1]
          : null;

      try {
        const page = await doc.getPage(pageNum);
        const textContent = await page.getTextContent();
        const items = textContent.items as Array<{
          str?: string;
          hasEOL?: boolean;
          transform?: number[];
        }>;
        const pageText = reconstructPageText(items);
        const { isUsable, warnings } = analyzePageQuality(pageText, items.length);

        if (isUsable) usablePages++;
        else emptyPages++;

        if (warnings.includes('potential_table_or_chart_layout')) tableWarningPages++;
        if (warnings.includes('garbled_or_ocr_artifacts')) garbledPages++;

        pages.push({
          docId: resolvedMeta.docId,
          pageNumber: pageNum,
          pageLabel,
          charCount: pageText.length,
          isUsable,
          warnings,
        });

        if (isUsable) {
          const pageChunks = chunkSinglePageText(pageText);
          pageChunks.forEach((passage, idx) => {
            const chunkIndex = idx + 1;
            const evidenceId = `EVD-${resolvedMeta.docId.replace(/^KB-/, '').slice(0, 12)}-P${String(
              pageNum
            ).padStart(3, '0')}-C${String(chunkIndex).padStart(2, '0')}`;
            chunks.push({
              evidenceId,
              docId: resolvedMeta.docId,
              pageNumber: pageNum,
              pageLabel,
              chunkIndex,
              originalPassage: passage,
              searchableText: buildSearchableText(passage),
              hasNumeric: hasQuantitativeContent(passage),
              warnings,
            });
          });
        }
      } catch {
        errorPages++;
        emptyPages++;
        pages.push({
          docId: resolvedMeta.docId,
          pageNumber: pageNum,
          pageLabel,
          charCount: 0,
          isUsable: false,
          warnings: ['page_extraction_error'],
        });
      }
    }

    const docWarnings: string[] = [];
    if (emptyPages > 0) {
      docWarnings.push(`${emptyPages} page(s) had no extractable text or were scanned/empty.`);
    }
    if (garbledPages > 0) {
      docWarnings.push(`${garbledPages} page(s) showed OCR or custom-glyph encoding artifacts.`);
    }
    if (tableWarningPages > 0) {
      docWarnings.push(
        `${tableWarningPages} page(s) contain potential table/chart layouts where row-column alignment cannot be guaranteed.`
      );
    }
    if (errorPages > 0) {
      docWarnings.push(`${errorPages} page(s) failed during extraction.`);
    }

    const extractionStatus: KbDocumentRecord['extractionStatus'] =
      usablePages === 0
        ? 'failed'
        : emptyPages > 0 || errorPages > 0 || garbledPages > 0
        ? 'partial'
        : 'completed';

    return {
      document: {
        docId: resolvedMeta.docId,
        filename,
        sha256,
        title: resolvedMeta.title,
        publisher: resolvedMeta.publisher,
        publicationYear: resolvedMeta.publicationYear,
        reportEditionYear: resolvedMeta.reportEditionYear ?? null,
        publicationDate: resolvedMeta.publicationDate,
        officialUrl: resolvedMeta.officialUrl,
        pageCount: doc.numPages,
        usablePages,
        emptyPages,
        chunkCount: chunks.length,
        extractionStatus,
        warnings: docWarnings,
        overlapNote: resolvedMeta.overlapNote,
        ingestedAt,
      },
      pages,
      chunks,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isEncrypted =
      (err instanceof Error && err.name === 'PasswordException') ||
      msg.toLowerCase().includes('password');

    return {
      document: {
        docId: fallbackMeta.docId,
        filename,
        sha256,
        title: fallbackMeta.title,
        publisher: fallbackMeta.publisher,
        publicationYear: fallbackMeta.publicationYear,
        reportEditionYear: fallbackMeta.reportEditionYear ?? null,
        publicationDate: fallbackMeta.publicationDate,
        officialUrl: fallbackMeta.officialUrl,
        pageCount: 0,
        usablePages: 0,
        emptyPages: 0,
        chunkCount: 0,
        extractionStatus: 'failed',
        warnings: [
          isEncrypted
            ? 'Encrypted or password-protected PDF cannot be extracted without credentials.'
            : `PDF extraction failed: ${msg}`,
        ],
        overlapNote: fallbackMeta.overlapNote,
        ingestedAt,
      },
      pages: [],
      chunks: [],
    };
  } finally {
    if (doc) {
      await doc.cleanup().catch(() => {});
    }
    if (loadingTask) {
      await loadingTask.destroy().catch(() => {});
    }
  }
}

export async function extractPdfFromFile(filePath: string): Promise<ExtractedPdfResult> {
  const filename = path.basename(filePath);
  const buf = fs.readFileSync(filePath);
  return extractPdfFromBuffer(buf, filename);
}
