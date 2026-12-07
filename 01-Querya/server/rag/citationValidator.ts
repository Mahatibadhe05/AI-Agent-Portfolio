import type {
  Citation,
  RetrievedChunk,
  StructuredModelOutput,
} from '../types';

export const REFUSAL_MESSAGE =
  "I don't know based on the available college documents.";

export interface ValidationOutcome {
  status: 'complete' | 'refusal';
  answer: string;
  citations: Citation[];
  validationFailed: boolean;
  failureReason?: string;
}

export function normalizeForQuoteCheck(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2012\u2013\u2014\u2015\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\uf0d8\uf0b7\uf0fc\u2b9a\u2022\u25cf\u25cb\u25aa\u25e6]/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function isQuoteSupportedInChunk(
  excerpt: string,
  chunkText: string
): boolean {
  const normExcerpt = normalizeForQuoteCheck(excerpt);
  const normChunk = normalizeForQuoteCheck(chunkText);

  const tokenCount = normExcerpt ? normExcerpt.split(/\s+/).length : 0;
  if (!normExcerpt || normExcerpt.length < 8 || (normExcerpt.length < 12 && tokenCount < 2)) {
    return false;
  }

  if (normChunk.includes(normExcerpt)) {
    return true;
  }

  // Allow minor punctuation-spacing normalization (e.g. "75%" vs "75 %", "80.00 - 84.99")
  const compactExcerpt = normExcerpt.replace(/\s*([%.,:;()/-])\s*/g, '$1');
  const compactChunk = normChunk.replace(/\s*([%.,:;()/-])\s*/g, '$1');
  return compactChunk.includes(compactExcerpt);
}

const INLINE_CITATION_GROUP_RE =
  /\[([A-Za-z0-9_.:-]+(?:\s*,\s*[A-Za-z0-9_.:-]+)*)\](?!\()/g;

export function extractInlineCitationNumbers(answer: string): number[] {
  const matches = answer.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\](?!\()/g);
  const nums = new Set<number>();
  for (const m of matches) {
    const parts = m[1].split(',');
    for (const part of parts) {
      const num = Number(part.trim());
      if (Number.isInteger(num)) {
        nums.add(num);
      }
    }
  }
  return Array.from(nums);
}

export function extractInlineCitationTokens(answer: string): string[] {
  const tokens: string[] = [];
  for (const m of answer.matchAll(INLINE_CITATION_GROUP_RE)) {
    const parts = m[1].split(',');
    for (const part of parts) {
      const token = part.trim();
      if (token) {
        tokens.push(token);
      }
    }
  }
  return tokens;
}

interface VerifiedCitationEntry {
  citationKey: string;
  sourceId: string;
  citation: Citation;
}

function areEquivalentExcerpts(a: Citation, b: Citation): boolean {
  if (a.documentId !== b.documentId || a.pageNumber !== b.pageNumber) {
    return false;
  }
  const normA = normalizeForQuoteCheck(a.excerpt);
  const normB = normalizeForQuoteCheck(b.excerpt);
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  if (normA.includes(normB) || normB.includes(normA)) {
    return true;
  }

  const tokensA = new Set(normA.split(/\s+/).filter((t) => t.length >= 2));
  const tokensB = new Set(normB.split(/\s+/).filter((t) => t.length >= 2));
  if (tokensA.size === 0 || tokensB.size === 0) return false;
  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap += 1;
  }
  const containment = overlap / Math.min(tokensA.size, tokensB.size);
  return containment >= 0.85;
}

function deduplicateAndNumberCitations(
  answer: string,
  entries: VerifiedCitationEntry[],
  resolveTokenToKey: (token: string) => string | null
): { answer: string; citations: Citation[] } {
  if (entries.length === 0) {
    return { answer, citations: [] };
  }

  // Step 1: Group equivalent overlapping citations from the same document page,
  // keeping the longest verbatim excerpt per canonical evidence group.
  const groups: Array<{ canonicalCitation: Citation; keys: string[] }> = [];
  const keyToGroupIdx = new Map<string, number>();

  for (const entry of entries) {
    const existingIdx = groups.findIndex((g) =>
      areEquivalentExcerpts(g.canonicalCitation, entry.citation)
    );
    if (existingIdx !== -1) {
      if (entry.citation.excerpt.length > groups[existingIdx].canonicalCitation.excerpt.length) {
        groups[existingIdx].canonicalCitation = entry.citation;
      }
      groups[existingIdx].keys.push(entry.citationKey);
      keyToGroupIdx.set(entry.citationKey, existingIdx);
    } else {
      const idx = groups.length;
      groups.push({ canonicalCitation: entry.citation, keys: [entry.citationKey] });
      keyToGroupIdx.set(entry.citationKey, idx);
    }
  }

  // Step 2: Order canonical citation groups deterministically by first appearance
  // in `answer`, followed by any verified citations not explicitly referenced inline.
  const orderedGroupIndices: number[] = [];
  const seenGroupSet = new Set<number>();

  for (const rawToken of extractInlineCitationTokens(answer)) {
    const resolvedKey = resolveTokenToKey(rawToken);
    if (!resolvedKey) continue;
    const gIdx = keyToGroupIdx.get(resolvedKey);
    if (gIdx !== undefined && !seenGroupSet.has(gIdx)) {
      seenGroupSet.add(gIdx);
      orderedGroupIndices.push(gIdx);
    }
  }

  for (let gIdx = 0; gIdx < groups.length; gIdx += 1) {
    if (!seenGroupSet.has(gIdx)) {
      seenGroupSet.add(gIdx);
      orderedGroupIndices.push(gIdx);
    }
  }

  const groupIdxToFinalNum = new Map<number, number>();
  const finalCitations: Citation[] = orderedGroupIndices.map((gIdx, pos) => {
    const finalNum = pos + 1;
    groupIdxToFinalNum.set(gIdx, finalNum);
    return {
      ...groups[gIdx].canonicalCitation,
      index: finalNum,
    };
  });

  // Step 3: Deterministically convert inline [citationKey] / [sourceId] / [n] markers
  // to user-facing sequential numbered markers [1], [2], etc.
  const rewrittenAnswer = answer.replace(
    INLINE_CITATION_GROUP_RE,
    (_full, inner: string) => {
      const mappedNums: number[] = [];
      for (const part of inner.split(',')) {
        const token = part.trim();
        const resolvedKey = resolveTokenToKey(token);
        const gIdx = resolvedKey !== null ? keyToGroupIdx.get(resolvedKey) : undefined;
        const finalNum = gIdx !== undefined ? groupIdxToFinalNum.get(gIdx) : undefined;
        if (finalNum !== undefined && !mappedNums.includes(finalNum)) {
          mappedNums.push(finalNum);
        }
      }
      return mappedNums.map((n) => `[${n}]`).join('');
    }
  );

  return { answer: rewrittenAnswer, citations: finalCitations };
}

export function validateModelResponse(
  modelOutput: StructuredModelOutput,
  retrievedChunks: RetrievedChunk[]
): ValidationOutcome {
  if (retrievedChunks.length === 0) {
    return {
      status: 'refusal',
      answer: REFUSAL_MESSAGE,
      citations: [],
      validationFailed: false,
    };
  }

  if (modelOutput.status === 'refusal') {
    const answerText = modelOutput.answer.trim() || REFUSAL_MESSAGE;
    return {
      status: 'refusal',
      answer: answerText,
      citations: [],
      validationFailed: false,
    };
  }

  const answer = modelOutput.answer.trim();
  if (!answer) {
    return {
      status: 'refusal',
      answer: REFUSAL_MESSAGE,
      citations: [],
      validationFailed: true,
      failureReason: 'Model returned an empty answer.',
    };
  }

  // If the model emitted the refusal phrase inside a "complete" status, normalize to refusal
  if (
    normalizeForQuoteCheck(answer) === normalizeForQuoteCheck(REFUSAL_MESSAGE)
  ) {
    return {
      status: 'refusal',
      answer: REFUSAL_MESSAGE,
      citations: [],
      validationFailed: false,
    };
  }

  const rawCitations = Array.isArray(modelOutput.citations)
    ? modelOutput.citations
    : [];

  if (rawCitations.length === 0) {
    return {
      status: 'refusal',
      answer: REFUSAL_MESSAGE,
      citations: [],
      validationFailed: true,
      failureReason: 'Citation validation failed: no supporting citations provided.',
    };
  }

  const hasAnyKey = rawCitations.some(
    (c) => c && typeof c.citationKey === 'string' && c.citationKey.trim().length > 0
  );

  const chunkMap = new Map(retrievedChunks.map((rc) => [rc.chunk.chunkId, rc.chunk]));
  const verifiedEntries: VerifiedCitationEntry[] = [];
  const keySet = new Set<string>();

  for (let i = 0; i < rawCitations.length; i += 1) {
    const cit = rawCitations[i];
    if (!cit || typeof cit.sourceId !== 'string' || typeof cit.excerpt !== 'string') {
      return {
        status: 'refusal',
        answer: REFUSAL_MESSAGE,
        citations: [],
        validationFailed: true,
        failureReason: 'Citation validation failed: malformed citation object.',
      };
    }

    let citationKey: string;
    if (hasAnyKey) {
      const rawKey = typeof cit.citationKey === 'string' ? cit.citationKey.trim() : '';
      if (!rawKey || !/^[A-Za-z0-9_.:-]+$/.test(rawKey)) {
        return {
          status: 'refusal',
          answer: REFUSAL_MESSAGE,
          citations: [],
          validationFailed: true,
          failureReason: 'Citation validation failed: invalid or missing citationKey.',
        };
      }
      if (keySet.has(rawKey)) {
        return {
          status: 'refusal',
          answer: REFUSAL_MESSAGE,
          citations: [],
          validationFailed: true,
          failureReason: `Citation validation failed: duplicate citationKey "${rawKey}".`,
        };
      }
      citationKey = rawKey;
    } else {
      citationKey = String(i + 1);
    }
    keySet.add(citationKey);

    const trimmedSourceId = cit.sourceId.trim();
    const chunk = chunkMap.get(trimmedSourceId);
    if (!chunk) {
      return {
        status: 'refusal',
        answer: REFUSAL_MESSAGE,
        citations: [],
        validationFailed: true,
        failureReason: `Citation validation failed: nonexistent sourceId "${cit.sourceId}".`,
      };
    }

    if (!isQuoteSupportedInChunk(cit.excerpt, chunk.text)) {
      return {
        status: 'refusal',
        answer: REFUSAL_MESSAGE,
        citations: [],
        validationFailed: true,
        failureReason: `Citation validation failed: quoted excerpt not found in source "${cit.sourceId}".`,
      };
    }

    verifiedEntries.push({
      citationKey,
      sourceId: trimmedSourceId,
      citation: {
        id: `${chunk.chunkId}_cit_${i + 1}`,
        index: i + 1,
        documentId: chunk.documentId,
        documentName: chunk.documentName,
        pageNumber: chunk.pdfPageNumber,
        printedPageNumber: chunk.printedPageNumber ?? undefined,
        excerpt: cit.excerpt.trim(),
      },
    });
  }

  const keyLookup = new Map(verifiedEntries.map((e) => [e.citationKey, e]));
  const entriesBySourceId = new Map<string, VerifiedCitationEntry[]>();
  for (const entry of verifiedEntries) {
    const arr = entriesBySourceId.get(entry.sourceId) ?? [];
    arr.push(entry);
    entriesBySourceId.set(entry.sourceId, arr);
  }

  const resolveTokenToKey = (token: string): string | null => {
    if (keyLookup.has(token)) {
      return token;
    }
    if (hasAnyKey) {
      const bySource = entriesBySourceId.get(token);
      if (bySource && bySource.length === 1) {
        return bySource[0].citationKey;
      }
    }
    return null;
  };

  // Validate every inline citation marker strictly; never drop invalid markers.
  const inlineTokens = extractInlineCitationTokens(answer);
  for (const token of inlineTokens) {
    if (!resolveTokenToKey(token)) {
      return {
        status: 'refusal',
        answer: REFUSAL_MESSAGE,
        citations: [],
        validationFailed: true,
        failureReason: `Citation validation failed: inline marker [${token}] has no matching verified citation.`,
      };
    }
  }

  const mapped = deduplicateAndNumberCitations(
    answer,
    verifiedEntries,
    resolveTokenToKey
  );

  // Final post-conversion sanity invariant
  for (const num of extractInlineCitationNumbers(mapped.answer)) {
    if (num < 1 || num > mapped.citations.length) {
      return {
        status: 'refusal',
        answer: REFUSAL_MESSAGE,
        citations: [],
        validationFailed: true,
        failureReason: `Citation validation failed: remapped marker [${num}] out of bounds.`,
      };
    }
  }

  return {
    status: 'complete',
    answer: mapped.answer,
    citations: mapped.citations,
    validationFailed: false,
  };
}
