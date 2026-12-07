import type { ServerConfig } from '../config';
import type { RetrievedChunk, TextChunk, VectorIndexFile } from '../types';
import { AppError } from '../utils/errors';
import type { EmbeddingClient } from './embeddings';

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'available', 'be', 'between', 'by',
  'can', 'do', 'does', 'followed', 'for', 'from', 'how', 'i', 'if', 'in',
  'into', 'is', 'it', 'its', 'me', 'my', 'of', 'on', 'or', 'our', 'please',
  'tell', 'than', 'that', 'the', 'their', 'them', 'there', 'these', 'they',
  'this', 'to', 'us', 'was', 'we', 'what', 'when', 'where', 'which', 'who',
  'why', 'will', 'with', 'would', 'you', 'your',
]);

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) {
    throw new AppError(
      `Vector dimension mismatch in cosine similarity (${a.length} vs ${b.length}).`,
      500,
      'INTERNAL_ERROR'
    );
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Map common student terminology and campus acronyms without adding policy facts.
const QUERY_SYNONYM_GROUPS: Record<string, string[]> = {
  kjsit: ['kjsit', 'kjsieit'],
  kjsieit: ['kjsieit', 'kjsit'],
  ug: ['ug', 'undergraduate', 'b.tech', 'btech'],
  pg: ['pg', 'postgraduate', 'm.tech', 'mtech'],
  rule: ['rule', 'rules', 'policy', 'policies', 'guidelines', 'regulations', 'compulsory', 'prohibited', 'disciplinary', 'instructions'],
  rules: ['rules', 'rule', 'policy', 'policies', 'guidelines', 'regulations', 'compulsory', 'prohibited', 'disciplinary', 'instructions'],
  facility: ['facility', 'facilities', 'amenities', 'infrastructure', 'library', 'reading', 'digital', 'wifi', 'wi-fi', 'laboratories', 'labs', 'sports', 'nptel'],
  facilities: ['facilities', 'facility', 'amenities', 'infrastructure', 'library', 'reading', 'digital', 'wifi', 'wi-fi', 'laboratories', 'labs', 'sports', 'nptel'],
  college: ['college', 'institute', 'campus'],
  examination: ['examination', 'examinations', 'exam', 'exams', 'assessment', 'ese', 'cbcgs'],
  examinations: ['examinations', 'examination', 'exam', 'exams', 'assessment', 'ese', 'cbcgs'],
  exam: ['exam', 'exams', 'examination', 'examinations', 'assessment', 'ese'],
  grading: ['grading', 'grade', 'grades', 'cbcgs', 'points'],
  grade: ['grade', 'grades', 'grading', 'points'],
  marks: ['marks', 'percentage', 'percent', 'weightage'],
  percentage: ['percentage', 'percent', 'marks'],
};

// Expand common student terminology without adding policy facts.
export function normalizeStudentQuery(query: string): string {
  return query.trim()
    .replace(/\bKJSIT\b/gi, 'KJSIEIT')
    .replace(/\b(\d+(?:\.\d+)?)\s*[- ]?pointers?\b/gi, '$1 grade points')
    .replace(/\bgrade\s+points?\b/gi, 'grade points')
    .replace(/\b([oafbcde])\s+grade\b/gi, 'letter grade $1')
    .replace(/\b(?:attendence|attndance)\b/gi, 'attendance')
    .replace(/\b(?:sem exams?|semester exams?)\b/gi, 'semester examination')
    .replace(/\b(?:min|minimum)\.?\s+/gi, 'minimum ')
    .replace(/%/g, ' percent ')
    .replace(/\s+/g, ' ').trim();
}

export function tokenizeForLexical(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9%.-]+/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
    .filter((t) => (t.length >= 2 || /^[0-9of]$/.test(t)) && !STOP_WORDS.has(t));
}

export function computeLexicalScore(query: string, chunkText: string): number {
  const queryTerms = Array.from(new Set(tokenizeForLexical(query)));
  if (queryTerms.length === 0) return 0;

  const chunkTerms = new Set(
    tokenizeForLexical(
      chunkText
        .replace(/\bk\s+j\s+s\s+i\s+e\s+i\s+t\b/gi, ' kjsieit ')
        .replace(/%/g, ' percent ')
    )
  );

  let matched = 0;
  for (const term of queryTerms) {
    if (chunkTerms.has(term)) {
      matched += 1;
      continue;
    }
    const alternatives = QUERY_SYNONYM_GROUPS[term];
    if (alternatives && alternatives.some((alt) => chunkTerms.has(alt))) {
      matched += 0.85;
    }
  }

  return matched / queryTerms.length;
}

// Identify structural cover or table-of-contents chunks purely by text patterns
// (never blindly by page number, since some documents have policy content on page 2).
export function isStructuralCoverOrTocChunk(chunk: TextChunk): boolean {
  const text = chunk.text;
  const hasTocHeaders =
    /\bsr\.?\s*no\.?\b/i.test(text) && /\bpage\s*no\.?\b/i.test(text);
  const dashedPageRefs = (text.match(/\b\d{1,2}-\d{1,2}\b/g) || []).length;
  if (hasTocHeaders || dashedPageRefs >= 5) {
    return true;
  }

  const hasCoverBanner =
    /\bSION,\s*MUMBAI\b/i.test(text) || /\bExamination\s+Manual\s+Part\b/i.test(text);
  const hasNarrativeSentences = /[.?!]\s+[A-Z][a-z]{2,}/.test(text);
  if (hasCoverBanner && chunk.tokenEstimate <= 80 && !hasNarrativeSentences) {
    return true;
  }

  return false;
}

export interface RetrievalParams {
  query: string;
  chunks: TextChunk[];
  vectorIndex: VectorIndexFile;
  embeddingClient: EmbeddingClient;
  config: ServerConfig;
  documentIds?: string[];
}

export interface RetrievalResult {
  chunks: RetrievedChunk[];
  filteredDocCount: number;
  candidateChunksChecked: number;
  vectorsEvaluated: number;
}

export function rankChunksByVectorsAndKeywords(params: {
  query: string;
  queryVector: number[];
  chunks: TextChunk[];
  vectorIndex: VectorIndexFile;
  documentIds?: string[];
  topK: number;
  minSemanticScore: number;
  minCombinedScore: number;
  expectedDimensions: number;
}): RetrievalResult {
  const {
    query,
    queryVector,
    chunks,
    vectorIndex,
    documentIds,
    topK,
    minSemanticScore,
    minCombinedScore,
    expectedDimensions,
  } = params;

  const allowedDocIds =
    documentIds && documentIds.length > 0 ? new Set(documentIds) : null;

  const candidateChunks = allowedDocIds
    ? chunks.filter((c) => allowedDocIds.has(c.documentId))
    : chunks;

  const scored: RetrievedChunk[] = [];
  let vectorsEvaluated = 0;

  for (const chunk of candidateChunks) {
    const rec = vectorIndex.vectors[chunk.chunkId];
    if (
      !rec ||
      rec.textHash !== chunk.textHash ||
      rec.dimensions !== expectedDimensions ||
      rec.vector.length !== expectedDimensions
    ) {
      continue;
    }

    vectorsEvaluated += 1;
    const semanticScore = cosineSimilarity(queryVector, rec.vector);
    const lexicalScore = computeLexicalScore(query, chunk.text);
    const rawCombinedScore = 0.78 * semanticScore + 0.22 * lexicalScore;

    if (
      semanticScore >= minSemanticScore &&
      rawCombinedScore >= minCombinedScore
    ) {
      const combinedScore = isStructuralCoverOrTocChunk(chunk)
        ? rawCombinedScore * 0.88
        : rawCombinedScore;
      scored.push({
        chunk,
        semanticScore,
        lexicalScore,
        combinedScore,
      });
    }
  }

  scored.sort((a, b) => b.combinedScore - a.combinedScore);

  // Cap redundant overlapping chunks from the exact same PDF page in the primary pass
  // so multi-page queries (e.g. UG vs PG grading or library rules) keep diverse coverage.
  const MAX_CHUNKS_PER_PAGE = 2;
  const selected: RetrievedChunk[] = [];
  const overflow: RetrievedChunk[] = [];
  const pageCounts = new Map<string, number>();

  for (const item of scored) {
    if (selected.length >= topK) break;
    const pageKey = `${item.chunk.documentId}:${item.chunk.pdfPageNumber}`;
    const count = pageCounts.get(pageKey) ?? 0;
    if (count < MAX_CHUNKS_PER_PAGE) {
      selected.push(item);
      pageCounts.set(pageKey, count + 1);
    } else {
      overflow.push(item);
    }
  }

  for (const item of overflow) {
    if (selected.length >= topK) break;
    selected.push(item);
  }

  return {
    chunks: selected,
    filteredDocCount: allowedDocIds ? allowedDocIds.size : 0,
    candidateChunksChecked: candidateChunks.length,
    vectorsEvaluated,
  };
}

export async function retrieveRelevantChunks(
  params: RetrievalParams
): Promise<RetrievalResult> {
  const normalized = normalizeStudentQuery(params.query);
  const [queryVector] = await params.embeddingClient.embedTexts(
    [normalized],
    'RETRIEVAL_QUERY'
  );

  return rankChunksByVectorsAndKeywords({
    query: normalized,
    queryVector,
    chunks: params.chunks,
    vectorIndex: params.vectorIndex,
    documentIds: params.documentIds,
    topK: params.config.retrievalTopK,
    minSemanticScore: params.config.minSemanticScore,
    minCombinedScore: params.config.minCombinedScore,
    expectedDimensions: params.config.geminiEmbeddingDimensions,
  });
}
