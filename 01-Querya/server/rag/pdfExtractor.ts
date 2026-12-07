import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { ExtractedPage } from '../types';

export interface PdfExtractionResult {
  documentId: string;
  documentName: string;
  sizeBytes: number;
  contentHash: string;
  pageCount: number;
  emptyPageCount: number;
  emptyPages: number[];
  warnings: string[];
  pages: ExtractedPage[];
}

interface PdfTextItemLike {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
  width?: number;
}

export function sha256Buffer(buffer: Buffer | Uint8Array): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function normalizeExtractedText(rawText: string): string {
  return rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[\t\f\v]+/g, ' ')
    .replace(/[ ]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function detectPrintedPageNumber(
  text: string,
  pdfPageNumber: number
): string | null {
  if (!text) return null;
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return null;

  const candidates = [
    ...lines.slice(0, 3),
    ...lines.slice(-3),
  ];

  for (const line of candidates) {
    // Pattern like "7-12", "1-3", "10-4"
    const hyphenMatch = line.match(/\b(\d{1,2}-\d{1,2})\b/);
    if (hyphenMatch) {
      return hyphenMatch[1];
    }
    // Pattern like "4 of 54" or "0 of 54"
    const ofMatch = line.match(/\b(\d{1,3}\s+of\s+\d{1,3})\b/i);
    if (ofMatch) {
      return ofMatch[1];
    }
  }

  // Fallback: standalone page number at very end if distinct from PDF page
  const lastLine = lines[lines.length - 1];
  if (/^\d{1,3}$/.test(lastLine) && Number(lastLine) !== pdfPageNumber) {
    return lastLine;
  }

  return null;
}

interface PositionedTextRun {
  str: string;
  x: number;
  y: number;
  w: number;
  endX: number;
}

function toPositionedRuns(items: PdfTextItemLike[]): PositionedTextRun[] {
  const runs: PositionedTextRun[] = [];
  for (const item of items) {
    if (typeof item.str !== 'string' || !item.str.trim()) continue;
    const x = Array.isArray(item.transform) ? item.transform[4] : undefined;
    const y = Array.isArray(item.transform) ? item.transform[5] : undefined;
    if (x === undefined || y === undefined) continue;
    const w = typeof item.width === 'number' ? item.width : 0;
    runs.push({ str: item.str, x, y, w, endX: x + w });
  }
  return runs;
}

// Detect pages with overlapping/duplicated PDF text layers (common in re-printed or redacted manuals)
// while leaving clean single-layer documents untouched so multi-column/diagram order stays intact.
function hasOverlappingTextLayers(runs: PositionedTextRun[]): boolean {
  for (let i = 0; i < runs.length; i += 1) {
    const a = runs[i];
    for (let j = i + 1; j < runs.length; j += 1) {
      const b = runs[j];
      if (Math.abs(a.y - b.y) <= 2.5 && Math.abs(a.x - b.x) <= 2.5) {
        return true;
      }
    }
  }
  return false;
}

function mergeVisualRowRuns(rowRuns: PositionedTextRun[]): string {
  rowRuns.sort((a, b) => a.x - b.x || b.str.length - a.str.length);
  const kept: PositionedTextRun[] = [];

  for (const rawRun of rowRuns) {
    const run: PositionedTextRun = { ...rawRun };
    const ct = run.str.trim();
    if (!ct) continue;

    let merged = false;
    for (let i = 0; i < kept.length; i += 1) {
      const prev = kept[i];
      const pt = prev.str.trim();
      const overlapX = Math.min(prev.endX, run.endX) - Math.max(prev.x, run.x);
      const minW = Math.min(prev.w || 1, run.w || 1);
      const nearSameStart = Math.abs(prev.x - run.x) <= 4;

      if (nearSameStart && (pt === ct || pt.includes(ct) || ct.includes(pt))) {
        if (ct.length > pt.length) {
          kept[i] = run;
        }
        merged = true;
        break;
      }

      if (overlapX > minW * 0.45 && (pt.includes(ct) || ct.includes(pt))) {
        if (ct.length > pt.length) {
          kept[i] = run;
        }
        merged = true;
        break;
      }

      if (overlapX > 2) {
        const maxOverlap = Math.min(pt.length, ct.length);
        for (let k = maxOverlap; k >= 4; k -= 1) {
          if (pt.endsWith(ct.slice(0, k))) {
            prev.str = prev.str.trimEnd() + ct.slice(k);
            prev.endX = Math.max(prev.endX, run.endX);
            prev.w = prev.endX - prev.x;
            merged = true;
            break;
          }
        }
        if (merged) break;
      }
    }

    if (!merged) {
      kept.push(run);
    }
  }

  let line = '';
  let lastEndX: number | null = null;
  for (const run of kept) {
    const s = run.str;
    if (!line) {
      line = s.trimStart();
    } else {
      const gap = run.x - (lastEndX ?? run.x);
      if (gap > 1.8 && !line.endsWith(' ') && !s.startsWith(' ')) {
        line += ' ';
      }
      line += s;
    }
    lastEndX = run.endX;
  }
  return line.trim();
}

function reconstructVisualPageText(runs: PositionedTextRun[]): string {
  const sorted = [...runs].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Array<{ y: number; runs: PositionedTextRun[] }> = [];

  for (const run of sorted) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow.y - run.y) <= 3.5) {
      lastRow.runs.push(run);
    } else {
      rows.push({ y: run.y, runs: [run] });
    }
  }

  return normalizeExtractedText(
    rows
      .map((r) => mergeVisualRowRuns(r.runs))
      .filter(Boolean)
      .join('\n')
  );
}

export function assemblePageTextFromItems(items: PdfTextItemLike[]): string {
  const positioned = toPositionedRuns(items);
  if (positioned.length > 0 && hasOverlappingTextLayers(positioned)) {
    return reconstructVisualPageText(positioned);
  }

  const parts: string[] = [];
  let lastY: number | null = null;
  let lastEndX: number | null = null;

  for (const item of items) {
    if (typeof item.str !== 'string') continue;
    const str = item.str;
    const y = Array.isArray(item.transform) ? item.transform[5] : undefined;
    const x = Array.isArray(item.transform) ? item.transform[4] : undefined;
    const width = typeof item.width === 'number' ? item.width : 0;

    const endsWithNewline =
      parts.length > 0 && parts[parts.length - 1].endsWith('\n');

    if (y !== undefined && lastY !== null && Math.abs(y - lastY) > 3.5) {
      if (!endsWithNewline) {
        parts.push('\n');
      }
      lastEndX = null;
    } else if (
      x !== undefined &&
      lastEndX !== null &&
      x - lastEndX > 1.8 &&
      parts.length > 0 &&
      !parts[parts.length - 1].endsWith(' ') &&
      !endsWithNewline &&
      !str.startsWith(' ')
    ) {
      parts.push(' ');
    }

    parts.push(str);

    if (item.hasEOL) {
      parts.push('\n');
      lastEndX = null;
    } else if (x !== undefined) {
      lastEndX = x + width;
    }

    if (y !== undefined) {
      lastY = y;
    }
  }

  return normalizeExtractedText(parts.join(''));
}

export async function extractPdfFromBuffer(
  buffer: Buffer,
  documentId: string,
  documentName: string
): Promise<PdfExtractionResult> {
  const contentHash = sha256Buffer(buffer);
  const standardFontsDir = path.resolve(
    process.cwd(),
    'node_modules',
    'pdfjs-dist',
    'standard_fonts'
  );
  const standardFontDataUrl = fs.existsSync(standardFontsDir)
    ? `${pathToFileURL(standardFontsDir).href}/`
    : undefined;

  const loadingTask = getDocument({
    data: new Uint8Array(buffer),
    standardFontDataUrl,
    useSystemFonts: true,
    verbosity: 0,
  });

  const pdfDoc = await loadingTask.promise;
  const pages: ExtractedPage[] = [];
  const emptyPages: number[] = [];
  const warnings: string[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      try {
        const textContent = await page.getTextContent();
        const text = assemblePageTextFromItems(
          textContent.items as PdfTextItemLike[]
        );
        const isEmpty = text.replace(/\s+/g, '').length === 0;
        const printedPageNumber = detectPrintedPageNumber(text, pageNum);

        let warning: string | undefined;
        if (isEmpty) {
          emptyPages.push(pageNum);
          warning = `PDF page ${pageNum} of "${documentName}" extracted no selectable text (empty or image-only page).`;
          warnings.push(warning);
        }

        pages.push({
          documentId,
          documentName,
          pdfPageNumber: pageNum,
          printedPageNumber,
          text,
          charCount: text.length,
          isEmptyOrUnreadable: isEmpty,
          warning,
        });
      } finally {
        page.cleanup();
      }
    }
  } finally {
    await pdfDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }

  return {
    documentId,
    documentName,
    sizeBytes: buffer.length,
    contentHash,
    pageCount: pdfDoc.numPages,
    emptyPageCount: emptyPages.length,
    emptyPages,
    warnings,
    pages,
  };
}

export async function extractPdfFile(
  filePath: string,
  documentId: string,
  documentName: string
): Promise<PdfExtractionResult> {
  const buffer = fs.readFileSync(filePath);
  return extractPdfFromBuffer(buffer, documentId, documentName);
}
