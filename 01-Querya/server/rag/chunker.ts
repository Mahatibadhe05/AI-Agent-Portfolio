import crypto from 'node:crypto';
import type { ExtractedPage, TextChunk } from '../types';

export interface ChunkerOptions {
  targetTokens: number;
  maxTokens: number;
  overlapTokens: number;
}

export const DEFAULT_CHUNKER_OPTIONS: ChunkerOptions = {
  targetTokens: 500,
  maxTokens: 580,
  overlapTokens: 80,
};

export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const wordCount = trimmed.split(/\s+/).length;
  const charBased = Math.ceil(trimmed.length / 4);
  const wordBased = Math.ceil(wordCount * 1.3);
  return Math.max(1, Math.round((charBased + wordBased) / 2));
}

export function sha256Text(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf-8').digest('hex');
}

export function createStableChunkId(
  documentId: string,
  pdfPageNumber: number,
  chunkIndex: number,
  textHash: string
): string {
  return `${documentId}_p${pdfPageNumber}_c${chunkIndex}_${textHash.slice(0, 8)}`;
}

const HEADING_PATTERNS: RegExp[] = [
  /^\d+(?:\.\d+){1,3}(?:\.[a-zA-Z])?\s+[A-Z][A-Za-z0-9\s,&:/()-]{1,90}$/,
  /^\d+\.\s+[A-Z][A-Z0-9\s,&:/()-]{2,80}$/,
  /^Chapter\s+\d+\s*:\s*.{2,100}$/i,
  /^(?:VISION|MISSION|OBJECTIVES?|PURPOSE|SCOPE|INDEX|PREAMBLE|FUNCTIONS?(?:\s+OF\s+[A-Z\s]+)?|COMPOSITION(?:\s+OF\s+[A-Z\s]+)?)\s*[:\-]?$/,
];

const HEADER_NOISE_PATTERNS: RegExp[] = [
  /^K\s*J\s*S\s*I\s*E\s*I\s*T\b/i,
  /^K\s*J\s*Somaiya\s+Institute\s+of\s+Engineering/i,
  /^An\s+Autonomous\s+Institute/i,
  /^Examination\s+Manual\s+Part/i,
  /\s+\d{1,2}-\d{1,2}$/,
  /^(?:LIBRARY\s+POLICY|Training\s+and\s+Placements|STUDENT\s+WELFARE|Infrastructure\s+Policy|ABOUT\s+INSTITUTE|DEPARTMENTS|ACADEMIC\s+PROCESSES)$/i,
];

export function isSectionHeadingLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 100) return false;
  if (HEADER_NOISE_PATTERNS.some((re) => re.test(trimmed))) return false;
  if (trimmed.endsWith('.')) return false;
  return HEADING_PATTERNS.some((re) => re.test(trimmed));
}

function splitIntoUnits(text: string): Array<{ text: string; heading: string | null }> {
  const lines = text.split('\n');
  const units: Array<{ text: string; heading: string | null }> = [];
  let currentHeading: string | null = null;
  let buffer: string[] = [];

  const flush = () => {
    const joined = buffer.join('\n').trim();
    if (joined) {
      units.push({ text: joined, heading: currentHeading });
    }
    buffer = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }

    if (isSectionHeadingLine(line)) {
      flush();
      currentHeading = line;
      buffer.push(line);
      continue;
    }

    buffer.push(line);
  }
  flush();

  return units;
}

function splitLongUnitBySentences(unitText: string, maxTokens: number): string[] {
  if (estimateTokens(unitText) <= maxTokens) return [unitText];

  const sentences = unitText.split(/(?<=[.!?])\s+|\n+/);
  const parts: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const clean = sentence.trim();
    if (!clean) continue;

    const candidate = current ? `${current} ${clean}` : clean;
    if (estimateTokens(candidate) <= maxTokens) {
      current = candidate;
    } else {
      if (current) parts.push(current);
      if (estimateTokens(clean) > maxTokens) {
        // Hard split by word boundary if a single sentence is huge
        const words = clean.split(/\s+/);
        let wordChunk = '';
        for (const w of words) {
          const next = wordChunk ? `${wordChunk} ${w}` : w;
          if (estimateTokens(next) > maxTokens && wordChunk) {
            parts.push(wordChunk);
            wordChunk = w;
          } else {
            wordChunk = next;
          }
        }
        current = wordChunk;
      } else {
        current = clean;
      }
    }
  }
  if (current) parts.push(current);

  return parts;
}

function takeTailOverlap(text: string, overlapTokens: number): string {
  if (overlapTokens <= 0) return '';
  const words = text.trim().split(/\s+/);
  if (words.length === 0) return '';

  const approxWords = Math.max(10, Math.round(overlapTokens / 1.3));
  const slice = words.slice(-approxWords).join(' ');
  return slice;
}

export function chunkExtractedPages(
  pages: ExtractedPage[],
  options: ChunkerOptions = DEFAULT_CHUNKER_OPTIONS
): TextChunk[] {
  const chunks: TextChunk[] = [];
  let carriedHeading: string | null = null;

  for (const page of pages) {
    if (page.isEmptyOrUnreadable || !page.text.trim()) {
      continue;
    }

    const rawUnits = splitIntoUnits(page.text);
    const expandedUnits: Array<{ text: string; heading: string | null }> = [];

    for (const unit of rawUnits) {
      if (unit.heading) {
        carriedHeading = unit.heading;
      }
      const effectiveHeading = unit.heading ?? carriedHeading;
      const splitParts = splitLongUnitBySentences(unit.text, options.maxTokens);
      for (const part of splitParts) {
        expandedUnits.push({ text: part, heading: effectiveHeading });
      }
    }

    let currentTexts: string[] = [];
    let currentHeading: string | null = carriedHeading;
    let chunkIndex = 0;

    const emitChunk = () => {
      const body = currentTexts.join('\n\n').trim();
      if (!body) return;

      const prefixed =
        currentHeading && !body.startsWith(currentHeading)
          ? `[Section: ${currentHeading}]\n${body}`
          : body;

      const textHash = sha256Text(prefixed);
      chunks.push({
        chunkId: createStableChunkId(
          page.documentId,
          page.pdfPageNumber,
          chunkIndex,
          textHash
        ),
        documentId: page.documentId,
        documentName: page.documentName,
        pdfPageNumber: page.pdfPageNumber,
        printedPageNumber: page.printedPageNumber,
        chunkIndex,
        sectionHeading: currentHeading,
        text: prefixed,
        tokenEstimate: estimateTokens(prefixed),
        textHash,
      });
      chunkIndex += 1;
    };

    for (const unit of expandedUnits) {
      const candidateBody = [...currentTexts, unit.text].join('\n\n');
      const candidateTokens = estimateTokens(candidateBody);

      if (currentTexts.length > 0 && candidateTokens > options.targetTokens) {
        const previousBody = currentTexts.join('\n\n');
        emitChunk();

        const overlap = takeTailOverlap(previousBody, options.overlapTokens);
        currentTexts = overlap ? [overlap, unit.text] : [unit.text];
        currentHeading = unit.heading ?? currentHeading;
      } else {
        if (currentTexts.length === 0) {
          currentHeading = unit.heading ?? currentHeading;
        }
        currentTexts.push(unit.text);
      }
    }

    if (currentTexts.length > 0) {
      emitChunk();
    }
  }

  return chunks;
}
