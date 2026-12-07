import type { DatabaseSync } from 'node:sqlite';
import type { KbPageWarning, KbSearchResponse, KbSearchResult } from '../src/types/verifica';
import { db as defaultDb } from './db';

export interface RetrieveEvidenceOptions {
  query: string;
  topK?: number;
  publisher?: string;
  year?: number;
  publicationYear?: number;
  editionYear?: number;
  reportingPeriodYear?: number;
  geography?: string;
  numericOnly?: boolean;
  docId?: string;
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'and',
  'or', 'not', 'but', 'if', 'into', 'about', 'over', 'under', 'between',
  'what', 'which', 'who', 'whom', 'when', 'where', 'why', 'how', 'much',
  'many', 'does', 'do', 'did', 'has', 'have', 'had', 'will', 'would',
  'could', 'should', 'can', 'may', 'might', 'this', 'that', 'these', 'those',
  'there', 'their', 'its', 'than', 'then', 'such', 'across', 'per', 'vs',
]);

// Generic research/question words that shouldn't alone qualify an unrelated query as "matched"
const GENERIC_QUERY_WORDS = new Set([
  'market', 'report', 'india', 'global', 'data', 'figure', 'figures', 'number',
  'numbers', 'rate', 'share', 'total', 'growth', 'trend', 'trends', 'status',
  'overview', 'year', 'years', '2024', '2025', '2026', '2030', 'policy',
]);

const SYNONYM_GROUPS: string[][] = [
  ['ev', 'evs', 'electric vehicle', 'electric vehicles', 'e-mobility', 'electric mobility', 'bev'],
  ['2w', 'e-2w', 'e2w', 'two-wheeler', 'two-wheelers', 'two wheeler', 'electric scooter'],
  ['3w', 'e-3w', 'e3w', 'three-wheeler', 'three-wheelers', 'three wheeler', 'e-rickshaw'],
  ['4w', 'e-4w', 'e4w', 'four-wheeler', 'four-wheelers', 'electric car', 'electric cars', 'passenger car'],
  ['charging', 'charger', 'chargers', 'charging station', 'charging stations', 'charging point', 'charging infrastructure', 'evse'],
  ['fame', 'fame-ii', 'fame ii', 'pm e-drive', 'pm e drive', 'subsidy', 'subsidies', 'incentive', 'incentives'],
  ['pli', 'acc', 'battery storage', 'cell manufacturing', 'battery swapping'],
  ['forecast', 'forecasts', 'projection', 'projections', 'projected', 'outlook', 'target', 'targets', '2030'],
  ['sales', 'registrations', 'adoption', 'penetration', 'deployment'],
  ['discom', 'discoms', 'grid', 'transformer', 'feeder', 'electricity supply'],
  ['crore', 'lakh', 'billion', 'million'],
];

const GEOGRAPHY_ALIASES: Record<string, string[]> = {
  india: [
    'india', 'indian', 'indian states', 'states and uts', 'state governments',
    'maharashtra', 'delhi', 'karnataka', 'tamil nadu', 'gujarat',
    'niti aayog', 'vahan', 'fame', 'pm e-drive', 'isbt',
  ],
  'united states': ['united states', 'u.s.', 'usa', 'california'],
  europe: ['europe', 'european', 'european union', 'eu27', 'germany', 'france', 'norway', 'united kingdom'],
  china: ['china', 'chinese', 'beijing'],
  global: ['global', 'world', 'worldwide', 'iea', 'international'],
  'asia-pacific': ['asia-pacific', 'asia', 'asean', 'india', 'china', 'japan', 'korea'],
};

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function extractQuotedPhrases(query: string): string[] {
  const matches = query.match(/"([^"]+)"/g) || [];
  return matches
    .map((m) => m.slice(1, -1).trim().toLowerCase())
    .filter((p) => p.length > 1);
}

function tokenizeQueryTerms(query: string): string[] {
  const cleaned = query
    .toLowerCase()
    .replace(/"/g, ' ')
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/(\d)\s+(?=\d{3}\b)/g, '$1')
    .replace(/[^\p{L}\p{N}\-\/]/gu, ' ');

  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  const expandedSubtokens: string[] = [];

  for (const tok of rawTokens) {
    if (tok.length <= 1 || STOPWORDS.has(tok)) continue;
    expandedSubtokens.push(tok);
    if (tok.includes('-') || tok.includes('/')) {
      for (const part of tok.split(/[\-/]/)) {
        if (part.length > 1 && !STOPWORDS.has(part)) {
          expandedSubtokens.push(part);
        }
      }
    }
  }

  return Array.from(new Set(expandedSubtokens));
}

export function expandDomainSynonyms(query: string, baseTerms: string[]): string[] {
  const lowerQuery = query.toLowerCase();
  const expanded = new Set<string>();

  for (const group of SYNONYM_GROUPS) {
    const triggered = group.some((syn) => {
      if (syn.includes(' ') || syn.includes('-')) {
        return lowerQuery.includes(syn);
      }
      return baseTerms.includes(syn);
    });

    if (triggered) {
      for (const candidate of group) {
        if (candidate.includes(' ')) {
          for (const part of candidate.split(/\s+/)) {
            if (part.length > 1 && !STOPWORDS.has(part)) expanded.add(part);
          }
        } else if (!STOPWORDS.has(candidate)) {
          expanded.add(candidate);
        }
      }
    }
  }

  for (const t of baseTerms) {
    expanded.delete(t);
  }
  return Array.from(expanded);
}

function buildFts5Query(baseTerms: string[], expandedTerms: string[], phrases: string[]): string {
  const escapeFtsToken = (t: string) => `"${t.replace(/"/g, '')}"`;
  const allTokens = Array.from(new Set([...baseTerms, ...expandedTerms])).slice(0, 22);
  const clauses: string[] = [];

  for (const phrase of phrases) {
    clauses.push(escapeFtsToken(phrase));
  }
  for (const tok of allTokens) {
    if (/^[\p{L}\p{N}\-]+$/u.test(tok)) {
      clauses.push(escapeFtsToken(tok));
    }
  }

  return clauses.join(' OR ');
}

function matchesGeographyFilter(passage: string, title: string, geography: string): boolean {
  const g = geography.trim().toLowerCase();
  const haystack = `${title} ${passage}`.toLowerCase();
  const passageLower = passage.toLowerCase();
  const aliases = GEOGRAPHY_ALIASES[g] || [g];
  const matched = aliases.some((a) => haystack.includes(a));
  if (!matched) return false;

  // For specific country queries (e.g. India), ensure the passage itself isn't exclusively about another country
  if (g === 'india') {
    const passageHasIndia = aliases.some((a) => passageLower.includes(a));
    if (!passageHasIndia) return false;
  }
  return true;
}

function computeTextFingerprint(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3)
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const tok of a) {
    if (b.has(tok)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function tokenizeHaystack(text: string): Set<string> {
  const normalized = text
    .toLowerCase()
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/(\d)\s+(?=\d{3}\b)/g, '$1');
  const tokens = normalized
    .replace(/[^\p{L}\p{N}\-\/]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const out = new Set<string>();
  for (const tok of tokens) {
    out.add(tok);
    if (tok.includes('-') || tok.includes('/')) {
      for (const part of tok.split(/[\-/]/)) {
        if (part.length > 1) out.add(part);
      }
    }
  }
  return out;
}

function hasTokenOrPhrase(hayLower: string, hayTokens: Set<string>, term: string): boolean {
  if (term.includes(' ') || term.includes('-')) {
    return hayLower.includes(term);
  }
  return hayTokens.has(term);
}

export function createEvidenceRetriever(db: DatabaseSync) {
  function hasFtsTable(): boolean {
    const row = db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type='table' AND name='kb_chunks_fts'`
      )
      .get() as { name?: string } | undefined;
    return Boolean(row?.name);
  }

  function retrieve(options: RetrieveEvidenceOptions): KbSearchResponse {
    const startMs = Date.now();
    const topK = Math.min(Math.max(options.topK ?? 5, 1), 25);
    const query = options.query.trim();
    const phrases = extractQuotedPhrases(query);
    const baseTerms = tokenizeQueryTerms(query);
    const expandedTerms = expandDomainSynonyms(query, baseTerms);

    if (baseTerms.length === 0 && phrases.length === 0) {
      return {
        query,
        expandedTerms: [],
        topK,
        latencyMs: Math.max(1, Date.now() - startMs),
        noEvidence: true,
        message: 'Please enter specific search keywords to query the local knowledge base.',
        results: [],
      };
    }

    const filterClauses: string[] = [];
    const filterParams: Array<string | number> = [];

    if (options.publisher && options.publisher.trim()) {
      filterClauses.push(`LOWER(d.publisher) LIKE ?`);
      filterParams.push(`%${options.publisher.trim().toLowerCase()}%`);
    }
    if (typeof options.publicationYear === 'number') {
      filterClauses.push(`d.publication_year = ?`);
      filterParams.push(options.publicationYear);
    }
    if (typeof options.editionYear === 'number') {
      filterClauses.push(`d.report_edition_year = ?`);
      filterParams.push(options.editionYear);
    }
    if (typeof options.reportingPeriodYear === 'number') {
      filterClauses.push(`c.original_passage LIKE ?`);
      filterParams.push(`%${options.reportingPeriodYear}%`);
    }
    if (typeof options.year === 'number') {
      filterClauses.push(
        `(d.publication_year = ? OR d.report_edition_year = ? OR c.original_passage LIKE ?)`
      );
      filterParams.push(options.year, options.year, `%${options.year}%`);
    }
    if (options.docId && options.docId.trim()) {
      filterClauses.push(`d.doc_id = ?`);
      filterParams.push(options.docId.trim());
    }
    if (options.numericOnly) {
      filterClauses.push(`c.has_numeric = 1`);
    }

    const extraWhere =
      filterClauses.length > 0 ? `AND ${filterClauses.join(' AND ')}` : '';

    interface RawCandidate {
      evidence_id: string;
      doc_id: string;
      title: string;
      publisher: string;
      publication_year: number | null;
      report_edition_year: number | null;
      publication_date: string;
      official_url: string;
      overlap_note: string | null;
      page_number: number;
      page_label: string | null;
      original_passage: string;
      searchable_text: string;
      has_numeric: number;
      warnings_json: string;
      bm25_raw: number;
    }

    let candidates: RawCandidate[] = [];
    const ftsQuery = buildFts5Query(baseTerms, expandedTerms, phrases);

    if (hasFtsTable() && ftsQuery) {
      try {
        candidates = db
          .prepare(
            `SELECT
              c.evidence_id,
              c.doc_id,
              d.title,
              d.publisher,
              d.publication_year,
              d.report_edition_year,
              d.publication_date,
              d.official_url,
              d.overlap_note,
              c.page_number,
              c.page_label,
              c.original_passage,
              c.searchable_text,
              c.has_numeric,
              c.warnings_json,
              bm25(kb_chunks_fts, 0.0, 0.0, 1.6, 1.0, 3.0, 2.5) AS bm25_raw
            FROM kb_chunks_fts
            JOIN kb_chunks c ON c.evidence_id = kb_chunks_fts.evidence_id
            JOIN kb_documents d ON d.doc_id = c.doc_id
            WHERE kb_chunks_fts MATCH ?
            ${extraWhere}
            ORDER BY bm25_raw ASC
            LIMIT 80`
          )
          .all(ftsQuery, ...filterParams) as unknown as RawCandidate[];
      } catch {
        candidates = [];
      }
    }

    // Lexical fallback if FTS5 is disabled or MATCH failed on special tokens
    if (candidates.length === 0 && !hasFtsTable()) {
      const whereSql = filterClauses.length > 0 ? `WHERE ${filterClauses.join(' AND ')}` : '';
      const allRows = db
        .prepare(
          `SELECT
            c.evidence_id, c.doc_id, d.title, d.publisher, d.publication_year,
            d.report_edition_year, d.publication_date, d.official_url, d.overlap_note,
            c.page_number, c.page_label, c.original_passage, c.searchable_text,
            c.has_numeric, c.warnings_json, -1.0 AS bm25_raw
          FROM kb_chunks c
          JOIN kb_documents d ON d.doc_id = c.doc_id
          ${whereSql}`
        )
        .all(...filterParams) as unknown as RawCandidate[];

      candidates = allRows.filter((row) =>
        [...baseTerms, ...expandedTerms].some((t) => row.searchable_text.includes(t))
      );
    }

    // Identify non-generic core terms so unrelated queries return explicit no-evidence
    const specificTerms = baseTerms.filter((t) => !GENERIC_QUERY_WORDS.has(t));
    const lowerQuery = query.toLowerCase();
    const numericIntent =
      Boolean(options.numericOnly) ||
      /\b(how many|how much|percent|%|cagr|billion|million|crore|lakh|gw|gwh|mw|kw|sales|target|share|price|cost|number|figure|growth|2030)\b/i.test(
        lowerQuery
      );

    const scored: Array<KbSearchResult & { _fp: Set<string>; _baseHits: number }> = [];

    for (const row of candidates) {
      if (
        options.geography &&
        options.geography.trim() &&
        !matchesGeographyFilter(row.original_passage, row.title, options.geography)
      ) {
        continue;
      }

      const hay = `${row.title.toLowerCase()} ${row.searchable_text}`
        .replace(/(\d),(?=\d{3}\b)/g, '$1')
        .replace(/(\d)\s+(?=\d{3}\b)/g, '$1');
      const hayTokens = tokenizeHaystack(hay);
      const matchedBase = baseTerms.filter((t) => hasTokenOrPhrase(hay, hayTokens, t));
      const matchedExp = expandedTerms.filter((t) => hasTokenOrPhrase(hay, hayTokens, t));
      const phraseMatch = phrases.some((p) => hay.includes(p));

      // Guard against false positives when specific terms are missing or coverage is too low
      let specificCoverage = 1;
      if (specificTerms.length > 0) {
        const matchedSpecific = specificTerms.filter(
          (t) =>
            hasTokenOrPhrase(hay, hayTokens, t) ||
            expandedTerms.some(
              (syn) =>
                hasTokenOrPhrase(hay, hayTokens, syn) &&
                SYNONYM_GROUPS.some((g) => g.includes(t) && g.includes(syn))
            )
        );
        if (matchedSpecific.length === 0) {
          continue;
        }
        specificCoverage = matchedSpecific.length / specificTerms.length;
        if (specificTerms.length >= 3 && !phraseMatch && (matchedSpecific.length < 2 || specificCoverage < 0.45)) {
          continue;
        }
      } else if (matchedBase.length === 0 && matchedExp.length === 0) {
        continue;
      }

      const bm25Positive = Math.max(0.1, -Number(row.bm25_raw));
      const coverageRatio =
        baseTerms.length > 0 ? matchedBase.length / baseTerms.length : 0.5;
      const phraseBoost = phrases.reduce(
        (acc, p) => (hay.includes(p) ? acc + 4.0 : acc),
        0
      );
      const numericBoost = numericIntent && row.has_numeric === 1 ? 1.5 : 0;
      const expandedBoost = Math.min(matchedExp.length * 0.6, 2.4);

      const leadSnippet = row.original_passage.slice(0, 260).toLowerCase();
      const queryWantsReferenceSection = /\b(abbreviations?|glossary|table of contents|acronyms?)\b/.test(
        lowerQuery
      );
      const isFrontMatterBoilerplate =
        !queryWantsReferenceSection &&
        (/\b(list of abbreviations|table of contents|list of figures|list of tables)\b/.test(
          leadSnippet
        ) ||
          /^\s*\d+\s*glossary\b|\bglossary\s+[a-z0-9-]+:\s/i.test(leadSnippet) ||
          /^[A-Z0-9]{2,5}\s+[A-Z][a-z]+.*\n[A-Z0-9]{2,5}\s+[A-Z][a-z]+/.test(
            row.original_passage.slice(0, 260)
          ));
      const frontMatterPenalty = isFrontMatterBoilerplate ? -8.0 : 0;

      const finalScore =
        Math.round(
          (bm25Positive +
            coverageRatio * 9.5 +
            specificCoverage * 4.0 +
            phraseBoost +
            numericBoost +
            expandedBoost +
            frontMatterPenalty) *
            100
        ) / 100;

      if (finalScore < 4.5 && !phraseMatch) {
        continue;
      }

      scored.push({
        evidenceId: row.evidence_id,
        docId: row.doc_id,
        documentTitle: row.title,
        publisher: row.publisher,
        publicationYear: row.publication_year,
        reportEditionYear: row.report_edition_year ?? null,
        publicationDate: row.publication_date,
        officialUrl: row.official_url,
        pageNumber: row.page_number,
        pageLabel: row.page_label,
        originalPassage: row.original_passage,
        retrievalScore: finalScore,
        matchedTerms: Array.from(new Set([...matchedBase, ...matchedExp])),
        hasNumeric: row.has_numeric === 1,
        warnings: safeJsonParse<KbPageWarning[]>(row.warnings_json, []),
        overlapNote: row.overlap_note || undefined,
        _fp: computeTextFingerprint(row.original_passage),
        _baseHits: matchedBase.length,
      });
    }

    scored.sort((a, b) => {
      if (b.retrievalScore !== a.retrievalScore) {
        return b.retrievalScore - a.retrievalScore;
      }
      return b._baseHits - a._baseHits;
    });

    // Deduplicate overlapping chunks from same page or near-identical passages
    const deduplicated: KbSearchResult[] = [];
    const seenSamePage = new Set<string>();
    const acceptedFingerprints: Set<string>[] = [];

    for (const item of scored) {
      const pageKey = `${item.docId}:${item.pageNumber}`;
      if (seenSamePage.has(pageKey)) {
        // Skip secondary chunk from exact same page to maximize distinct page coverage
        continue;
      }
      const isNearDup = acceptedFingerprints.some(
        (fp) => jaccardSimilarity(fp, item._fp) >= 0.82
      );
      if (isNearDup) {
        continue;
      }

      seenSamePage.add(pageKey);
      acceptedFingerprints.push(item._fp);
      const { _fp, _baseHits, ...cleanResult } = item;
      deduplicated.push(cleanResult);

      if (deduplicated.length >= topK) break;
    }

    const latencyMs = Math.max(1, Date.now() - startMs);
    if (deduplicated.length === 0) {
      return {
        query,
        expandedTerms,
        topK,
        latencyMs,
        noEvidence: true,
        message:
          'No matching evidence passages were found in the indexed local PDFs for this query and filter combination.',
        results: [],
      };
    }

    return {
      query,
      expandedTerms,
      topK,
      latencyMs,
      noEvidence: false,
      message: `Retrieved ${deduplicated.length} relevant passage(s) using local lexical BM25 ranking (relevance score indicates lexical match, not factual verification).`,
      results: deduplicated,
    };
  }

  return { retrieve };
}

export const evidenceRetriever = createEvidenceRetriever(defaultDb);
