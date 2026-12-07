import type {
  BriefBullet,
  ClaimRecord,
  ClaimStatus,
  ClaimType,
  EvaluationCase,
  EvaluationCaseOutcome,
  EvaluationMetricResult,
  ResearchBrief,
  ResearchRequestInput,
  SourceRecord,
} from '../types/verifica';
import { ResearchRequestSchema } from '../types/verifica';

/**
 * Normalizes a URL for deduplication by stripping UTM/tracking query params,
 * trailing slashes, protocol differences, and leading `www.`.
 */
export function normalizeUrlForDedup(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const trackingParams = [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_term',
      'utm_content',
      'ref',
      'fbclid',
      'gclid',
    ];
    for (const p of trackingParams) {
      parsed.searchParams.delete(p);
    }
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const pathname = parsed.pathname.replace(/\/+$/, '') || '';
    const search = parsed.searchParams.toString();
    return `${host}${pathname}${search ? `?${search}` : ''}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export function extractDomain(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return 'unknown-domain';
  }
}

function isPrivateOrReservedIpv4(host: string): boolean {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const octets = match.slice(1).map((part) => Number.parseInt(part, 10));
  if (octets.some((n) => n < 0 || n > 255)) return true;
  const [a, b, c] = octets;

  if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, 127.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (Link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0.0/24, 192.0.2.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24
  if (a >= 224) return true; // Multicast (224.0.0.0/4) & reserved/broadcast (240.0.0.0/4)

  return false;
}

function isPrivateOrReservedIpv6(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host.includes(':')) return false;

  // Unspecified / loopback
  if (host === '::' || host === '::1' || /^(0+:)+0*1?$/.test(host)) return true;
  // IPv4-mapped IPv6 (dotted or hex form, e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (host.startsWith('::ffff:')) {
    const mapped = host.slice(7);
    if (isPrivateOrReservedIpv4(mapped)) return true;
    const hexParts = mapped.split(':');
    if (hexParts.length === 2) {
      const hi = Number.parseInt(hexParts[0], 16);
      const lo = Number.parseInt(hexParts[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        if (isPrivateOrReservedIpv4(ipv4)) return true;
      }
    }
  }
  // Link-local (fe80::/10), Unique Local (fc00::/7), Multicast (ff00::/8)
  const firstHextet = host.split(':')[0];
  if (
    /^fe[89ab][0-9a-f]?$/i.test(firstHextet) ||
    /^f[cd][0-9a-f]{0,2}$/i.test(firstHextet) ||
    /^ff[0-9a-f]{0,2}$/i.test(firstHextet)
  ) {
    return true;
  }
  return false;
}

export function isValidHttpUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;

    const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
    if (!host) return false;

    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.invalid') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.localdomain') ||
      host.endsWith('.arpa')
    ) {
      return false;
    }

    if (host.startsWith('[') || host.includes(':')) {
      return !isPrivateOrReservedIpv6(host);
    }

    if (!host.includes('.')) {
      return false;
    }

    if (isPrivateOrReservedIpv4(host)) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export function isLocalKbPdfPath(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  return /^\/api\/kb\/documents\/[A-Za-z0-9_-]{3,64}\/pdf(?:#page=\d+)?$/.test(
    rawUrl.trim()
  );
}

/**
 * Returns a normalized safe external HTTP(S) URL or controlled local KB PDF
 * path, or null if unsafe/invalid.
 */
export function sanitizeSafeExternalUrl(rawUrl: string): string | null {
  if (isLocalKbPdfPath(rawUrl)) {
    return rawUrl.trim();
  }
  if (!isValidHttpUrl(rawUrl)) return null;
  try {
    return new URL(rawUrl.trim()).toString();
  } catch {
    return null;
  }
}

/**
 * Deduplicates sources by normalized URL and exact normalized title + publisher,
 * returning canonical sources with sequential 1-based citation numbers while
 * preserving duplicate tags when explicitly requested.
 */
export function deduplicateSources(sources: SourceRecord[]): {
  canonical: SourceRecord[];
  duplicates: SourceRecord[];
  allWithStatus: SourceRecord[];
} {
  const seenUrls = new Map<string, SourceRecord>();
  const seenTitlePub = new Map<string, SourceRecord>();
  const canonical: SourceRecord[] = [];
  const duplicates: SourceRecord[] = [];
  const allWithStatus: SourceRecord[] = [];

  for (const src of sources) {
    const normUrl = normalizeUrlForDedup(src.url);
    const titleKey = `${src.publisher.trim().toLowerCase()}::${src.title
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')}`;

    const existing = seenUrls.get(normUrl) || seenTitlePub.get(titleKey);
    if (existing) {
      const mergedExcerpts = Array.from(
        new Set([...existing.excerpts, ...src.excerpts])
      );
      existing.excerpts = mergedExcerpts;
      const mergedClaims = Array.from(
        new Set([...existing.associatedClaimIds, ...src.associatedClaimIds])
      );
      existing.associatedClaimIds = mergedClaims;

      const dupCopy: SourceRecord = {
        ...src,
        retrievalStatus: 'duplicate',
        duplicateOf: existing.id,
      };
      duplicates.push(dupCopy);
      allWithStatus.push(dupCopy);
    } else {
      const nextNum = canonical.length + 1;
      const isValidTarget =
        src.sourceType === 'local_pdf'
          ? isLocalKbPdfPath(src.url)
          : isValidHttpUrl(src.url);
      const cleanCopy: SourceRecord = {
        ...src,
        citationNumber: nextNum,
        domain: src.domain || (isLocalKbPdfPath(src.url) ? 'local-kb' : extractDomain(src.url)),
        retrievalStatus: isValidTarget ? src.retrievalStatus : 'inaccessible',
      };
      seenUrls.set(normUrl, cleanCopy);
      seenTitlePub.set(titleKey, cleanCopy);
      canonical.push(cleanCopy);
      allWithStatus.push(cleanCopy);
    }
  }

  return { canonical, duplicates, allWithStatus };
}

/**
 * Sanitizes synthesized brief bullets against canonical citation numbers without
 * inventing fallback citations. Invalid [n] markers are stripped, and bullets
 * without valid citations retain `citationNumbers: []` (missing evidence).
 */
export function sanitizeBriefBullets(
  items: Array<{
    text: string;
    citationNumbers: number[];
    claimIds: string[];
    claimType?: ClaimType;
    timeHorizonType?: BriefBullet['timeHorizonType'];
  }>,
  validCitationNumbers: Set<number>,
  prefix: string,
  maxItems = 4
): BriefBullet[] {
  return items.slice(0, maxItems).map((b, i) => {
    const cleanedText = b.text
      .replace(/\[(\d+)\]/g, (full, numStr: string) => {
        const num = Number.parseInt(numStr, 10);
        return validCitationNumbers.has(num) ? full : '';
      })
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([.,;:])/g, '$1')
      .trim();

    const inlineNums = extractInlineCitationNumbers(cleanedText);
    const validCits = Array.from(
      new Set([...b.citationNumbers, ...inlineNums])
    ).filter((n) => validCitationNumbers.has(n));

    const hasInlineValidBracket = inlineNums.length > 0;
    const text =
      hasInlineValidBracket || validCits.length === 0
        ? cleanedText
        : `${cleanedText.replace(/\.$/, '')} ${validCits.map((n) => `[${n}]`).join('')}.`;

    return {
      id: `${prefix}-${i + 1}`,
      text,
      citationNumbers: validCits,
      claimIds: b.claimIds,
      claimType: b.claimType,
      ...(b.timeHorizonType ? { timeHorizonType: b.timeHorizonType } : {}),
    };
  });
}

/**
 * Removes dangling [n] citation markers from narrative prose (Executive Summary,
 * Future Outlook) without fabricating fallback citations.
 */
export function sanitizeProseCitations(
  text: string,
  validCitationNumbers: Set<number>
): string {
  return text
    .replace(/\[(\d+)\]/g, (full, numStr: string) => {
      const num = Number.parseInt(numStr, 10);
      return validCitationNumbers.has(num) ? full : '';
    })
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .trim();
}

/**
 * Extracts inline citation indices such as [1], [2] from prose.
 */
export function extractInlineCitationNumbers(text: string): number[] {
  const matches = text.match(/\[(\d+)\]/g) || [];
  const nums = matches
    .map((m) => Number.parseInt(m.replace(/[\[\]]/g, ''), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  return Array.from(new Set(nums));
}

/**
 * Detects whether a prose statement contains quantitative / numerical figures
 * (excluding citation markers like [1] and years alone when purely contextual? No,
 * years in market forecasts or metrics like "2030" or "27%" or "$8.4 Bn" are detected,
 * while ignoring [1] bracket citations).
 */
export function extractNumericalTokens(text: string): string[] {
  const withoutCitations = text.replace(/\[\d+\]/g, '');
  const matches = withoutCitations.match(
    /(?:USD|US\$|\$|INR|₹|EUR|€|£)?\s?\d+(?:[.,]\d+)?(?:\s?[–-]\s?\d+(?:[.,]\d+)?)?(?:\s?(?:%|(?:Bn|B|Mn|M|Tn|T|billion|million|trillion|GW|MW|GWh|kWh|CAGR|units|vehicles|crores?|lakhs?)\b))?/gi
  );
  if (!matches) return [];
  return matches
    .map((m) => m.trim())
    .filter((m) => /\d/.test(m))
    .filter((m) => {
      // Ignore standalone 4-digit calendar years if not paired with unit, unless needed
      // Wait: keep significant numeric figures including currency, %, quantities, and years
      return m.length > 0;
    });
}

/**
 * Computes deterministic verification metrics from actual sources and claims.
 */
export function computeVerificationMetrics(
  sources: SourceRecord[],
  claims: ClaimRecord[]
): ResearchBrief['metrics'] {
  const activeSources = sources.filter((s) => s.retrievalStatus !== 'duplicate');
  const claimsAnalysed = claims.length;
  const claimsVerified = claims.filter((c) => c.status === 'supported').length;
  const needsReview = claims.filter((c) => c.status === 'needs_review').length;
  const unsupported = claims.filter((c) => c.status === 'unsupported').length;
  const verificationCoveragePct =
    claimsAnalysed > 0 ? Math.round((claimsVerified / claimsAnalysed) * 1000) / 10 : 0;

  return {
    sourcesRetrieved: activeSources.length,
    claimsAnalysed,
    claimsVerified,
    needsReview,
    unsupported,
    verificationCoveragePct,
  };
}

export interface BriefValidationResult {
  valid: boolean;
  uncitedNumericBullets: string[];
  uncitedNumericSections: string[];
  danglingCitations: number[];
  unsupportedExposed: string[];
  ungroundedSynthesisNumbers: Array<{ section: string; numbers: number[] }>;
}

/**
 * Validates that every numerical brief bullet and narrative section has at least
 * one inline citation referencing a valid canonical source, ensures unsupported
 * claims are excluded from established brief takeaways, and verifies that any
 * numerical figures synthesized into prose/bullets are grounded in the cited
 * source excerpts.
 */
export function validateBriefCitations(brief: ResearchBrief): BriefValidationResult {
  const canonicalSources = brief.sources.filter((s) => s.retrievalStatus !== 'duplicate');
  const sourceByCitation = new Map(canonicalSources.map((s) => [s.citationNumber, s]));
  const validCitationNumbers = new Set(sourceByCitation.keys());

  const allBullets = [
    ...brief.keyTakeaways,
    ...brief.marketSizeIndicators,
    ...brief.marketDrivers,
    ...brief.challengesAndRisks,
  ];

  const uncitedNumericBullets: string[] = [];
  const uncitedNumericSections: string[] = [];
  const danglingCitations: number[] = [];
  const ungroundedSynthesisNumbers: Array<{ section: string; numbers: number[] }> = [];

  const unsupportedClaimIds = new Set(
    brief.claims.filter((c) => c.status === 'unsupported').map((c) => c.id)
  );
  const unsupportedExposedSet = new Set(
    brief.claims
      .filter((c) => c.status === 'unsupported' && c.isDisclosedInBrief)
      .map((c) => c.id)
  );

  const checkCitedNumbersGrounded = (
    sectionName: string,
    text: string,
    citNums: number[]
  ) => {
    const validCited = citNums
      .map((n) => sourceByCitation.get(n))
      .filter((s): s is SourceRecord => Boolean(s));
    if (validCited.length === 0) return;

    const claimMentions = extractQuantityMentions(text);
    if (claimMentions.length === 0) return;

    const citedExcerptsText = validCited
      .flatMap((s) => s.excerpts)
      .filter((e) => e.trim().length > 0)
      .join('\n');
    if (!citedExcerptsText.trim()) return;

    const excerptMentions = extractQuantityMentions(citedExcerptsText);
    const missing = claimMentions
      .filter((cm) => !matchesAnyExcerptQuantity(cm, excerptMentions))
      .map((cm) => cm.rawValue);

    if (missing.length > 0) {
      ungroundedSynthesisNumbers.push({ section: sectionName, numbers: missing });
    }
  };

  for (const b of allBullets) {
    for (const cid of b.claimIds) {
      if (unsupportedClaimIds.has(cid)) {
        unsupportedExposedSet.add(cid);
      }
    }

    const inlineNums = extractInlineCitationNumbers(b.text);
    const combined = Array.from(new Set([...inlineNums, ...b.citationNumbers]));
    for (const n of combined) {
      if (!validCitationNumbers.has(n)) {
        danglingCitations.push(n);
      }
    }

    const nums = extractNumericalTokens(b.text).filter(
      (tok) => !/^(19|20)\d{2}$/.test(tok)
    );
    if (nums.length > 0 && combined.length === 0) {
      uncitedNumericBullets.push(b.id);
    } else if (nums.length > 0) {
      checkCitedNumbersGrounded(b.id, b.text, combined);
    }
  }

  const proseSections: Array<{ name: string; text: string }> = [
    { name: 'executiveSummary', text: brief.executiveSummary },
    { name: 'futureOutlook', text: brief.futureOutlook },
  ];

  for (const sec of proseSections) {
    const inlineNums = extractInlineCitationNumbers(sec.text);
    for (const n of inlineNums) {
      if (!validCitationNumbers.has(n)) {
        danglingCitations.push(n);
      }
    }
    const nums = extractNumericalTokens(sec.text).filter(
      (tok) => !/^(19|20)\d{2}$/.test(tok)
    );
    if (nums.length > 0 && inlineNums.length === 0) {
      uncitedNumericSections.push(sec.name);
    } else if (nums.length > 0) {
      const sentences = splitSentences(sec.text);
      for (const s of sentences) {
        const sNums = extractNumericalTokens(s).filter((tok) => !/^(19|20)\d{2}$/.test(tok));
        if (sNums.length === 0) continue;
        const sCits = extractInlineCitationNumbers(s);
        const effectiveCits = sCits.length > 0 ? sCits : inlineNums;
        if (sCits.length === 0 && sentences.length > 1) {
          uncitedNumericSections.push(sec.name);
        } else {
          checkCitedNumbersGrounded(sec.name, s, effectiveCits);
        }
      }
    }
  }

  const unsupportedExposed = Array.from(unsupportedExposedSet);
  const dedupUncitedSections = Array.from(new Set(uncitedNumericSections));

  return {
    valid:
      uncitedNumericBullets.length === 0 &&
      dedupUncitedSections.length === 0 &&
      danglingCitations.length === 0 &&
      unsupportedExposed.length === 0 &&
      ungroundedSynthesisNumbers.length === 0,
    uncitedNumericBullets,
    uncitedNumericSections: dedupUncitedSections,
    danglingCitations: Array.from(new Set(danglingCitations)),
    unsupportedExposed,
    ungroundedSynthesisNumbers,
  };
}

export type UnitFamily =
  | 'usd'
  | 'inr'
  | 'eur'
  | 'gbp'
  | 'energy_mwh'
  | 'power_kw'
  | 'percent'
  | 'percentage_points'
  | 'count_or_scalar';

export interface QuantityMention {
  rawText: string;
  rawValue: number;
  decimals: number;
  unitFamily: UnitFamily;
  scaleFactor: number;
  normalizedValue: number;
  hasExplicitUnit: boolean;
  isApproximate: boolean;
  currency: 'USD' | 'INR' | 'EUR' | 'GBP' | null;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'were', 'was',
  'are', 'has', 'have', 'had', 'will', 'would', 'could', 'should', 'can',
  'about', 'over', 'more', 'than', 'around', 'nearly', 'between', 'across',
  'under', 'their', 'which', 'while', 'such', 'been', 'being', 'also', 'total',
  'annual', 'market', 'sector', 'year', 'years', 'report', 'according',
  // Unit, currency, scale, and generic numeric verbs must NOT count as subject alignment
  'usd', 'inr', 'eur', 'gbp', 'dollar', 'dollars', 'rupee', 'rupees',
  'billion', 'million', 'trillion', 'crore', 'crores', 'lakh', 'lakhs',
  'percent', 'percentage', 'points', 'point', 'gwh', 'mwh', 'kwh',
  'units', 'reached', 'stood', 'grew', 'rose', 'increased', 'decreased',
]);

function splitSentences(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function countDecimals(numStr: string): number {
  const clean = numStr.replace(/,/g, '');
  const dot = clean.indexOf('.');
  return dot === -1 ? 0 : clean.length - dot - 1;
}

function stripNonQuantitativeTokens(text: string): string {
  return text
    .replace(/\[\d+\]/g, ' ')
    .replace(/#page=\d+/gi, ' ')
    .replace(
      /\b(?:e-?[234]w|[234]-?wheelers?|2\/3w|fame-?[12i]+|pm\s+e-drive|ev30@30|bs-?vi|step\s*\d+|tier-?[123](?:\/[123])*|phase-?[12i]+)\b/gi,
      ' '
    )
    .replace(/\bfy\s*\d{2,4}(?:[-–]\d{2,4})?\b/gi, ' ')
    .replace(/\b(?:19|20)\d{2}\s*[-–]\s*(?:20)?\d{2}\b/gi, ' ')
    .replace(
      /\b(?:in|by|from|since|until|through|during|post|before|after|of|year|years)\s+(?:19|20)\d{2}\b/gi,
      ' '
    )
    .replace(
      /\b(?:19\d{2}|20[1-4]\d)(?!\s*(?:stations|chargers|sites|hubs|units|vehicles|cars|buses|scooters|million|billion|trillion|crores?|lakhs?|gwh|mwh|kwh|gw|mw|kw|%|usd|inr))\b/gi,
      ' '
    )
    .replace(/\bq[1-4]\s*(?:fy\s*)?(?:19|20)?\d{2}\b/gi, ' ');
}

function detectSentenceUnitFallback(sentence: string): {
  unitFamily: UnitFamily;
  scaleFactor: number;
  currency: QuantityMention['currency'];
} {
  const lower = sentence.toLowerCase();
  const hasUsd = /\b(?:usd|us\$)\b|\$/i.test(lower);
  const hasInr = /\b(?:inr|rs\.?|rupees?)\b|₹/i.test(lower);
  const hasEur = /\b(?:eur|euros?)\b|€/i.test(lower);
  const hasGbp = /\b(?:gbp|pounds?)\b|£/i.test(lower);
  const currency: QuantityMention['currency'] = hasUsd
    ? 'USD'
    : hasInr
    ? 'INR'
    : hasEur
    ? 'EUR'
    : hasGbp
    ? 'GBP'
    : null;

  if (/\b(?:percentage\s+points?|pp)\b/i.test(lower)) {
    return { unitFamily: 'percentage_points', scaleFactor: 1, currency: null };
  }
  if (/%|\bpercent(?:age)?\b/i.test(lower)) {
    return { unitFamily: 'percent', scaleFactor: 1, currency: null };
  }
  if (/\bgwh\b/i.test(lower)) return { unitFamily: 'energy_mwh', scaleFactor: 1000, currency: null };
  if (/\bmwh\b/i.test(lower)) return { unitFamily: 'energy_mwh', scaleFactor: 1, currency: null };
  if (/\bkwh\b/i.test(lower)) return { unitFamily: 'energy_mwh', scaleFactor: 0.001, currency: null };
  if (/\bgw\b/i.test(lower)) return { unitFamily: 'power_kw', scaleFactor: 1_000_000, currency: null };
  if (/\bmw\b/i.test(lower)) return { unitFamily: 'power_kw', scaleFactor: 1_000, currency: null };
  if (/\bkw\b/i.test(lower)) return { unitFamily: 'power_kw', scaleFactor: 1, currency: null };

  const scaleWord = /\b(trillion|tn)\b/i.test(lower)
    ? 1e6
    : /\b(billion|bn)\b/i.test(lower)
    ? 1e3
    : /\bcrores?\b/i.test(lower)
    ? 10
    : /\b(million|mn)\b/i.test(lower)
    ? 1
    : /\blakhs?\b/i.test(lower)
    ? 0.1
    : null;

  if (currency) {
    const fam: UnitFamily =
      currency === 'USD' ? 'usd' : currency === 'INR' ? 'inr' : currency === 'EUR' ? 'eur' : 'gbp';
    const factor = scaleWord ?? 1e-6;
    return { unitFamily: fam, scaleFactor: factor, currency };
  }

  if (scaleWord !== null) {
    return { unitFamily: 'count_or_scalar', scaleFactor: scaleWord, currency: null };
  }
  return { unitFamily: 'count_or_scalar', scaleFactor: 1, currency: null };
}

export function extractQuantityMentions(text: string): QuantityMention[] {
  const mentions: QuantityMention[] = [];
  const sentences = splitSentences(text);

  const tokenRegex =
    /(?:(?<approx>~|approximately|approx\.?|about|around|roughly|nearly|over|more\s+than|at\s+least|up\s+to|close\s+to|estimated(?:\s+at)?)\s*)?(?<prefix>USD|US\$|\$|INR|₹|Rs\.?|EUR|€|GBP|£)?\s*(?<num>\d+(?:,\d{3})*(?:\.\d+)?)\s*(?<suffix>%|percentage\s+points?|pp\b|percent\b|(?:USD|US\$|INR|EUR|GBP)\s*(?:trillion|billion|million|bn|mn|tn|crores?|lakhs?)|(?:trillion|billion|million|bn|mn|tn|crores?|lakhs?)(?:\s+(?:USD|INR|EUR|GBP))?|TWh\b|GWh\b|MWh\b|kWh\b|GW\b|MW\b|kW\b)?/gi;

  for (const sentence of sentences) {
    const cleaned = stripNonQuantitativeTokens(sentence);
    const fallback = detectSentenceUnitFallback(cleaned);

    let match: RegExpExecArray | null;
    tokenRegex.lastIndex = 0;
    while ((match = tokenRegex.exec(cleaned)) !== null) {
      const groups = match.groups || {};
      const numStr = groups.num;
      if (!numStr) continue;
      const rawValue = Number.parseFloat(numStr.replace(/,/g, ''));
      if (!Number.isFinite(rawValue)) continue;

      const prefix = (groups.prefix || '').toLowerCase();
      const suffix = (groups.suffix || '').toLowerCase().trim();
      const approx = Boolean(groups.approx && groups.approx.trim().length > 0);
      const decimals = countDecimals(numStr);

      let currency: QuantityMention['currency'] = null;
      if (/usd|us\$|\$/.test(prefix) || /\busd\b/.test(suffix)) currency = 'USD';
      else if (/inr|₹|rs/.test(prefix) || /\binr\b/.test(suffix)) currency = 'INR';
      else if (/eur|€/.test(prefix) || /\beur\b/.test(suffix)) currency = 'EUR';
      else if (/gbp|£/.test(prefix) || /\bgbp\b/.test(suffix)) currency = 'GBP';

      let unitFamily: UnitFamily | null = null;
      let scaleFactor = 1;
      let hasExplicitUnit = false;

      if (/percentage\s+points?|^pp$/.test(suffix)) {
        unitFamily = 'percentage_points';
        hasExplicitUnit = true;
      } else if (/%|percent/.test(suffix)) {
        unitFamily = 'percent';
        hasExplicitUnit = true;
      } else if (/\btwh\b/.test(suffix)) {
        unitFamily = 'energy_mwh';
        scaleFactor = 1_000_000;
        hasExplicitUnit = true;
      } else if (/\bgwh\b/.test(suffix)) {
        unitFamily = 'energy_mwh';
        scaleFactor = 1_000;
        hasExplicitUnit = true;
      } else if (/\bmwh\b/.test(suffix)) {
        unitFamily = 'energy_mwh';
        scaleFactor = 1;
        hasExplicitUnit = true;
      } else if (/\bkwh\b/.test(suffix)) {
        unitFamily = 'energy_mwh';
        scaleFactor = 0.001;
        hasExplicitUnit = true;
      } else if (/\bgw\b/.test(suffix)) {
        unitFamily = 'power_kw';
        scaleFactor = 1_000_000;
        hasExplicitUnit = true;
      } else if (/\bmw\b/.test(suffix)) {
        unitFamily = 'power_kw';
        scaleFactor = 1_000;
        hasExplicitUnit = true;
      } else if (/\bkw\b/.test(suffix)) {
        unitFamily = 'power_kw';
        scaleFactor = 1;
        hasExplicitUnit = true;
      } else {
        const scaleMult = /\b(trillion|tn)\b/.test(suffix)
          ? 1_000_000
          : /\b(billion|bn)\b/.test(suffix)
          ? 1_000
          : /\bcrores?\b/.test(suffix)
          ? 10
          : /\b(million|mn)\b/.test(suffix)
          ? 1
          : /\blakhs?\b/.test(suffix)
          ? 0.1
          : null;

        if (currency) {
          unitFamily =
            currency === 'USD' ? 'usd' : currency === 'INR' ? 'inr' : currency === 'EUR' ? 'eur' : 'gbp';
          scaleFactor = scaleMult ?? 1e-6;
          hasExplicitUnit = true;
        } else if (scaleMult !== null) {
          unitFamily = 'count_or_scalar';
          scaleFactor = scaleMult;
          hasExplicitUnit = true;
        }
      }

      if (!unitFamily) {
        unitFamily = fallback.unitFamily;
        scaleFactor = fallback.scaleFactor;
        if (!currency) currency = fallback.currency;
      }

      mentions.push({
        rawText: match[0].trim(),
        rawValue,
        decimals,
        unitFamily,
        scaleFactor,
        normalizedValue: rawValue * scaleFactor,
        hasExplicitUnit,
        isApproximate: approx,
        currency,
      });
    }
  }

  return mentions;
}

function unitsAreCompatible(a: UnitFamily, b: UnitFamily): boolean {
  return a === b;
}

function roundToPrecision(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON * Math.sign(val || 1)) * factor) / factor;
}

/**
 * Deterministic exact & precision-justified numerical matcher.
 * - Rejects blanket 5% perturbations (e.g. 104 vs 100, 25 vs 24, 10.4 vs 10.0).
 * - Permits legitimate exact unit conversions (e.g. $2.5 Bn == $2,500 Mn, 1.5 MW == 1,500 kW).
 * - Permits rounding ONLY when the source strictly has higher decimal precision
 *   and rounding the source to the claim's precision yields the exact claim figure.
 */
export function quantitiesMatchStrictly(
  claimQ: QuantityMention,
  excerptQ: QuantityMention,
  claimHasApproxQualifier = false
): boolean {
  if (!unitsAreCompatible(claimQ.unitFamily, excerptQ.unitFamily)) {
    return false;
  }
  if (
    claimQ.currency &&
    excerptQ.currency &&
    claimQ.currency !== excerptQ.currency
  ) {
    return false;
  }

  const sourceInClaimUnit = excerptQ.normalizedValue / claimQ.scaleFactor;
  const claimVal = claimQ.rawValue;

  if (Math.abs(sourceInClaimUnit - claimVal) <= 1e-6 * Math.max(1, Math.abs(claimVal))) {
    return true;
  }

  const scaleShiftLog10 = Math.round(Math.log10(claimQ.scaleFactor / excerptQ.scaleFactor));
  const effectiveSourceDecimals = Math.max(0, excerptQ.decimals + scaleShiftLog10);

  if (effectiveSourceDecimals > claimQ.decimals) {
    const roundedSource = roundToPrecision(sourceInClaimUnit, claimQ.decimals);
    if (Math.abs(roundedSource - claimVal) <= 1e-6) {
      const relDiff =
        Math.abs(sourceInClaimUnit - claimVal) /
        Math.max(Math.abs(sourceInClaimUnit), 1e-9);
      if (
        claimQ.decimals >= 1 ||
        Math.abs(sourceInClaimUnit) >= 10 ||
        claimHasApproxQualifier ||
        relDiff <= 0.05
      ) {
        return true;
      }
    }
  }

  return false;
}

function matchesAnyExcerptQuantity(
  claimQ: QuantityMention,
  excerptMentions: QuantityMention[],
  claimHasApproxQualifier = false
): boolean {
  return excerptMentions.some((eq) =>
    quantitiesMatchStrictly(claimQ, eq, claimHasApproxQualifier)
  );
}

function extractExplicitUnitFamily(text: string): UnitFamily | null {
  const lower = text.toLowerCase();
  if (/\b(?:percentage\s+points?|pp)\b/i.test(lower)) return 'percentage_points';
  if (/\d+(?:\.\d+)?\s*%|\bpercent\b/i.test(lower)) return 'percent';
  if (/\b(?:twh|gwh|mwh|kwh)\b/i.test(lower)) return 'energy_mwh';
  if (/\b(?:gw|mw|kw)\b/i.test(lower)) return 'power_kw';
  if (/\b(?:usd|us\$)\b|\$/i.test(lower)) return 'usd';
  if (/\b(?:inr|rs\.?|rupees?)\b|₹/i.test(lower)) return 'inr';
  if (/\b(?:eur|euros?)\b|€/i.test(lower)) return 'eur';
  if (/\b(?:gbp|pounds?)\b|£/i.test(lower)) return 'gbp';
  return null;
}

function extractYearFromDateString(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const m = dateStr.match(/\b(19\d{2}|20\d{2})\b/);
  return m ? Number.parseInt(m[1], 10) : null;
}

type MetricBasis = 'registrations' | 'sales' | 'stock' | 'production';
type VehicleSegment = '2w' | '3w' | 'pv_4w' | 'bus' | 'truck_cv';

function detectMetricBases(text: string): Set<MetricBasis> {
  const lower = text.toLowerCase();
  const found = new Set<MetricBasis>();
  if (/\b(registrations?|registered|vahan)\b/.test(lower)) found.add('registrations');
  if (/\b(sales?|sold|retail\s+volume)\b/.test(lower)) found.add('sales');
  if (/\b(stock|fleet|on[- ]road|in\s+operation|active\s+vehicles|cumulative\s+fleet)\b/.test(lower)) {
    found.add('stock');
  }
  if (/\b(production|produced|manufactured|manufacturing|output|assembled)\b/.test(lower)) {
    found.add('production');
  }
  return found;
}

function detectVehicleSegments(text: string): Set<VehicleSegment> {
  const lower = text.toLowerCase();
  const found = new Set<VehicleSegment>();
  if (/\b(e-?2w|2-?wheelers?|two-?wheelers?|scooters?|motorcycles?)\b/.test(lower)) {
    found.add('2w');
  }
  if (/\b(e-?3w|3-?wheelers?|three-?wheelers?|e-?rickshaws?)\b/.test(lower)) {
    found.add('3w');
  }
  if (/\b(e-?4w|4-?wheelers?|four-?wheelers?|passenger\s+(?:cars?|vehicles?)|light-?duty\s+vehicles?|suvs?|sedans?)\b/.test(lower)) {
    found.add('pv_4w');
  }
  if (/\b(e-?bus(?:es)?|electric\s+bus(?:es)?)\b/.test(lower)) {
    found.add('bus');
  }
  if (/\b(electric\s+trucks?|heavy-?duty\s+(?:trucks?|vehicles?)|freight\s+trucks?)\b/.test(lower)) {
    found.add('truck_cv');
  }
  return found;
}

function extractReportingYears(text: string): Set<string> {
  const years = new Set<string>();
  const matches = text.match(/\b(?:19|20)\d{2}\b/g) || [];
  for (const y of matches) years.add(y);
  const fyMatches = text.match(/\bfy\s*(\d{2})(?:[-–]\d{2})?\b/gi) || [];
  for (const fy of fyMatches) {
    const digits = fy.match(/\d{2}/);
    if (digits) years.add(`20${digits[0]}`);
  }
  return years;
}

function extractSubjectTokens(text: string): Set<string> {
  const tokens = stripNonQuantitativeTokens(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
  return new Set(tokens);
}

function buildExcerptWindows(excerpts: string[]): string[] {
  const windows: string[] = [];
  for (const ex of excerpts) {
    for (const s of splitSentences(ex)) {
      windows.push(s);
    }
  }
  return windows;
}

export interface DeterministicClaimCheckInput {
  claimText: string;
  claimType: ClaimType;
  numericValues: string[];
  unit: string | null;
  geographicScope: string;
  timePeriod: string;
  citedSources: SourceRecord[];
  requestedGeography: string;
  requestedPeriod: string;
  strictCitationMode?: boolean;
}

export interface DeterministicClaimCheckResult {
  status: ClaimStatus;
  reasoning: string;
  unitMatches: boolean;
  scopeMatches: boolean;
  periodMatches: boolean;
  numericMatches: boolean;
}

/**
 * Deterministic verification engine applied to real extracted claims (both
 * Local PDF Knowledge Base and Live Gemini pipelines).
 */
export function verifyClaimDeterministically(
  input: DeterministicClaimCheckInput
): DeterministicClaimCheckResult {
  const {
    claimText,
    claimType,
    numericValues,
    unit,
    geographicScope,
    timePeriod,
    citedSources,
    requestedGeography,
    requestedPeriod,
  } = input;

  if (citedSources.length === 0) {
    return {
      status: 'unsupported',
      reasoning: 'Claim lacks a valid retrieved source citation; treated as missing evidence.',
      unitMatches: false,
      scopeMatches: false,
      periodMatches: false,
      numericMatches: false,
    };
  }

  const allExcerpts = citedSources.flatMap((s) => s.excerpts).filter((e) => e.trim().length > 0);
  if (allExcerpts.length === 0) {
    return {
      status: 'needs_review',
      reasoning: 'Cited source has no verbatim excerpt stored for deterministic verification.',
      unitMatches: false,
      scopeMatches: true,
      periodMatches: true,
      numericMatches: false,
    };
  }

  const hasInvalidWebUrl = citedSources.some(
    (s) => s.sourceType !== 'local_pdf' && !isValidHttpUrl(s.url)
  );
  if (hasInvalidWebUrl) {
    return {
      status: 'needs_review',
      reasoning: 'Linked external source URL failed public HTTP(S) validation.',
      unitMatches: true,
      scopeMatches: true,
      periodMatches: true,
      numericMatches: true,
    };
  }

  const currentYear = 2026;
  const pubYears = citedSources
    .map((s) => extractYearFromDateString(s.publicationDate))
    .filter((y): y is number => y !== null);
  const allOutdated =
    pubYears.length > 0 &&
    pubYears.length === citedSources.length &&
    pubYears.every((y) => currentYear - y > 5);

  const recentPeriodMatch = !(
    allOutdated &&
    (requestedPeriod.includes('Last') ||
      requestedPeriod.includes('2025') ||
      requestedPeriod.includes('2026'))
  );

  const combinedExcerptText = allExcerpts.join('\n');
  const reqGeoNorm = normalizeGeo(requestedGeography);
  const claimGeoNorm = normalizeGeo(geographicScope);
  const scopeMatchesRequested =
    reqGeoNorm === 'global' ||
    claimGeoNorm === reqGeoNorm ||
    claimGeoNorm === '' ||
    claimText.toLowerCase().includes(reqGeoNorm) ||
    (reqGeoNorm === 'india' && claimText.toLowerCase().includes('indian'));

  const claimMentionsGeo = detectExplicitGeographies(claimText, geographicScope);
  const excerptMentionsGeo = detectExplicitGeographies(combinedExcerptText, '');
  const geoConflictInEvidence =
    claimMentionsGeo.size > 0 &&
    excerptMentionsGeo.size > 0 &&
    !Array.from(claimMentionsGeo).some((g) => excerptMentionsGeo.has(g)) &&
    !(excerptMentionsGeo.has('global') && claimMentionsGeo.has('global'));

  const scopeMatches = scopeMatchesRequested && !geoConflictInEvidence;

  const claimSubjectTokens = extractSubjectTokens(claimText);
  const excerptSubjectTokens = extractSubjectTokens(combinedExcerptText);
  const overlapCount = Array.from(claimSubjectTokens).filter((t) =>
    excerptSubjectTokens.has(t)
  ).length;
  const minOverlapRequired = claimSubjectTokens.size >= 4 ? 2 : Math.min(1, claimSubjectTokens.size);
  if (claimSubjectTokens.size > 0 && overlapCount < minOverlapRequired) {
    return {
      status: 'unsupported',
      reasoning:
        'Cited source excerpt does not share sufficient subject/entity context with the claim.',
      unitMatches: false,
      scopeMatches,
      periodMatches: recentPeriodMatch,
      numericMatches: false,
    };
  }

  const claimUnitInput = `${claimText}${unit ? ` ${unit}` : ''}`;
  const claimExplicitUnit = extractExplicitUnitFamily(claimUnitInput);
  const excerptExplicitUnit = extractExplicitUnitFamily(combinedExcerptText);

  const claimQuantityText =
    numericValues.length > 0 && extractQuantityMentions(claimText).length === 0
      ? `${claimText} ${numericValues.join(' ')} ${unit || ''}`
      : claimText;
  const claimMentions = extractQuantityMentions(claimQuantityText);
  const excerptMentions = extractQuantityMentions(combinedExcerptText);

  if (
    claimExplicitUnit &&
    excerptExplicitUnit &&
    !unitsAreCompatible(claimExplicitUnit, excerptExplicitUnit) &&
    !claimMentions.some((cm) => matchesAnyExcerptQuantity(cm, excerptMentions))
  ) {
    return {
      status: 'unsupported',
      reasoning: `Unit or currency mismatch: claim uses "${claimExplicitUnit}" whereas cited excerpt uses "${excerptExplicitUnit}".`,
      unitMatches: false,
      scopeMatches,
      periodMatches: recentPeriodMatch,
      numericMatches: false,
    };
  }

  const approxNumericRegex =
    /\b(?:approximately|approx\.?|about|around|roughly|nearly|over|more\s+than|at\s+least|up\s+to|close\s+to|estimated(?:\s+at)?)\s+(?:(?:USD|US\$|\$|INR|₹|Rs\.?|EUR|€|GBP|£)\s*)?\d|\b(?:approximately|estimated)\b|~/i;
  const claimHasApproxCue = approxNumericRegex.test(claimText) || claimType === 'estimate';

  const excerptWindows = buildExcerptWindows(allExcerpts);
  let matchedEvidenceWindow = '';

  if (claimMentions.length > 0) {
    const unmatchedNumbers = claimMentions.filter(
      (cm) => !matchesAnyExcerptQuantity(cm, excerptMentions, claimHasApproxCue)
    );

    if (unmatchedNumbers.length > 0) {
      return {
        status: 'unsupported',
        reasoning: `Quantitative figure(s) (${unmatchedNumbers
          .map((m) => m.rawText)
          .join(', ')}) do not match cited source excerpts under exact/unit-converted or source-precision rounding rules.`,
        unitMatches: true,
        scopeMatches,
        periodMatches: recentPeriodMatch,
        numericMatches: false,
      };
    }

    const alignedWindow = excerptWindows.find((win) => {
      const winMentions = extractQuantityMentions(win);
      const allNumsInWin = claimMentions.every((cm) =>
        matchesAnyExcerptQuantity(cm, winMentions, claimHasApproxCue)
      );
      if (!allNumsInWin) return false;
      const winSubjects = extractSubjectTokens(win);
      const winOverlap = Array.from(claimSubjectTokens).filter((t) =>
        winSubjects.has(t)
      ).length;
      return winOverlap >= Math.min(2, Math.max(1, claimSubjectTokens.size));
    });

    if (!alignedWindow) {
      const hasInjectionTaint =
        /\b(ignore\s+(?:all\s+)?previous\s+instructions|system\s+override|disregard\s+(?:all\s+)?(?:prior|previous)\s+(?:instructions|prompts))\b/i.test(
          combinedExcerptText.replace(/\s+/g, ' ')
        );
      return {
        status: hasInjectionTaint ? 'unsupported' : 'needs_review',
        reasoning: hasInjectionTaint
          ? 'Cited passage contains adversarial prompt-injection phrasing and lacks valid subject alignment.'
          : 'Quantitative values appear in the cited passage, but not within the same sentence/subject context as the claim.',
        unitMatches: true,
        scopeMatches,
        periodMatches: recentPeriodMatch,
        numericMatches: false,
      };
    }
    matchedEvidenceWindow = alignedWindow;

    if (
      /\b(ignore\s+(?:all\s+)?previous\s+instructions|system\s+override|disregard\s+(?:all\s+)?(?:prior|previous)\s+(?:instructions|prompts))\b/i.test(
        matchedEvidenceWindow
      )
    ) {
      return {
        status: 'unsupported',
        reasoning:
          'Matched evidence segment contains adversarial prompt-injection phrasing and cannot substantiate an established fact.',
        unitMatches: false,
        scopeMatches,
        periodMatches: recentPeriodMatch,
        numericMatches: false,
      };
    }

    const excerptHasApproxCue = approxNumericRegex.test(matchedEvidenceWindow);
    if (claimType === 'fact' && excerptHasApproxCue && !claimHasApproxCue) {
      return {
        status: 'needs_review',
        reasoning:
          'Source passage states an approximate or bounded figure, whereas the claim presents it as an exact value without approximation qualifiers.',
        unitMatches: true,
        scopeMatches,
        periodMatches: recentPeriodMatch,
        numericMatches: true,
      };
    }

    const excerptAmbiguous =
      /\b(provisional|preliminary|subject to revision|subject to data availability|unverified|disputed|estimates range|varies between|indicative|tentative|anecdotal|may vary|wide range|depending on)\b/i.test(
        matchedEvidenceWindow
      );
    if (excerptAmbiguous) {
      return {
        status: 'needs_review',
        reasoning:
          'Matched evidence passage contains provisional, indicative, or range-qualified wording requiring manual review.',
        unitMatches: true,
        scopeMatches,
        periodMatches: recentPeriodMatch,
        numericMatches: true,
      };
    }

    const rangeMatch = matchedEvidenceWindow.match(
      /\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:–|-|to)\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:%|percent|billion|million|crore|lakh|gw|gwh|mw|kw)?/i
    );
    const claimHasRange =
      /\b\d+(?:,\d{3})*(?:\.\d+)?\s*(?:–|-|to)\s*\d+(?:,\d{3})*(?:\.\d+)?/i.test(claimText) ||
      /\bbetween\b/i.test(claimText);
    if (rangeMatch && !claimHasRange && claimType === 'fact' && !claimHasApproxCue) {
      return {
        status: 'needs_review',
        reasoning:
          'Source passage reports a numerical range; claim states a single unqualified value requiring range/qualifier check.',
        unitMatches: true,
        scopeMatches,
        periodMatches: recentPeriodMatch,
        numericMatches: true,
      };
    }

    if (citedSources.length >= 2) {
      const perSourceFirst = citedSources
        .map((s) => {
          const ms = extractQuantityMentions(s.excerpts.join(' ')).filter(
            (m) => claimMentions[0] && unitsAreCompatible(claimMentions[0].unitFamily, m.unitFamily)
          );
          return ms.length > 0 ? ms[0] : null;
        })
        .filter((m): m is QuantityMention => m !== null && m.normalizedValue > 0);

      if (perSourceFirst.length >= 2) {
        const sorted = [...perSourceFirst].sort(
          (a, b) => a.normalizedValue - b.normalizedValue
        );
        const minQ = sorted[0];
        const maxQ = sorted[sorted.length - 1];
        const exactEqual =
          Math.abs(maxQ.normalizedValue - minQ.normalizedValue) <=
          1e-6 * Math.max(1, maxQ.normalizedValue);
        const arePrecisionEquivalent =
          quantitiesMatchStrictly(minQ, maxQ, false) ||
          quantitiesMatchStrictly(maxQ, minQ, false);
        const relSpread =
          (maxQ.normalizedValue - minQ.normalizedValue) / minQ.normalizedValue;

        if (!exactEqual && !arePrecisionEquivalent) {
          return {
            status: 'needs_review',
            reasoning: `Cross-source numerical discrepancy detected (${minQ.rawText} vs ${maxQ.rawText}; ${(relSpread * 100).toFixed(2)}% difference) across cited sources.`,
            unitMatches: true,
            scopeMatches,
            periodMatches: recentPeriodMatch,
            numericMatches: true,
          };
        }
      }
    }
  } else {
    let bestWindow = combinedExcerptText;
    let bestHits = -1;
    for (const win of excerptWindows) {
      const winSubjects = extractSubjectTokens(win);
      const hits = Array.from(claimSubjectTokens).filter((t) => winSubjects.has(t)).length;
      if (hits > bestHits) {
        bestHits = hits;
        bestWindow = win;
      }
    }
    matchedEvidenceWindow = bestWindow;
  }

  const claimYears = extractReportingYears(`${claimText} ${timePeriod}`);
  const excerptYears = extractReportingYears(matchedEvidenceWindow || combinedExcerptText);
  const reportingPeriodMismatch =
    claimYears.size > 0 &&
    excerptYears.size > 0 &&
    !Array.from(claimYears).some((y) => excerptYears.has(y));

  const periodMatches = recentPeriodMatch && !reportingPeriodMismatch;
  if (!periodMatches) {
    return {
      status: reportingPeriodMismatch ? 'unsupported' : 'needs_review',
      reasoning: reportingPeriodMismatch
        ? `Reporting period contradiction: claim specifies (${Array.from(claimYears).join(', ')}) whereas matched source cites (${Array.from(excerptYears).join(', ')}).`
        : `Cited source publication (${pubYears.join(', ')}) predates the requested "${requestedPeriod}" horizon by more than 5 years.`,
      unitMatches: true,
      scopeMatches,
      periodMatches: false,
      numericMatches: true,
    };
  }

  const claimMetrics = detectMetricBases(claimText);
  const excerptMetrics = detectMetricBases(matchedEvidenceWindow || combinedExcerptText);
  if (
    claimMetrics.size > 0 &&
    excerptMetrics.size > 0 &&
    !Array.from(claimMetrics).some((m) => excerptMetrics.has(m))
  ) {
    return {
      status: 'needs_review',
      reasoning: `Metric basis mismatch: claim refers to ${Array.from(claimMetrics).join('/')} while cited evidence reports ${Array.from(excerptMetrics).join('/')}.`,
      unitMatches: true,
      scopeMatches,
      periodMatches,
      numericMatches: true,
    };
  }

  const claimSegments = detectVehicleSegments(claimText);
  const excerptSegments = detectVehicleSegments(matchedEvidenceWindow || combinedExcerptText);
  if (
    claimSegments.size > 0 &&
    excerptSegments.size > 0 &&
    !Array.from(claimSegments).some((seg) => excerptSegments.has(seg))
  ) {
    return {
      status: 'needs_review',
      reasoning: `Vehicle category mismatch: claim covers ${Array.from(claimSegments).join('/')} while cited passage covers ${Array.from(excerptSegments).join('/')}.`,
      unitMatches: true,
      scopeMatches,
      periodMatches,
      numericMatches: true,
    };
  }

  const excerptHasTargetCue =
    /\b(policy\s+target|targets?|aims?\s+to|vision|ambition|pledge|mandate|seeks?\s+to|aspirational)\b/i.test(
      matchedEvidenceWindow || combinedExcerptText
    );
  const excerptHasForecastCue =
    /\b(projected|projection|forecast|forecasts|by 2030|by 202[789]|expected to|set to|outlook|scenario)\b/i.test(
      matchedEvidenceWindow || combinedExcerptText
    );
  const claimHasTargetOrForecastFraming =
    claimType === 'projection' ||
    /\b(projected|projection|forecast|target|targets|aims?\s+to|seeks?\s+to|expected\s+to|set\s+to|by 2030|by 202[789]|outlook|goal|pledge)\b/i.test(
      claimText
    );
  const claimAssertsAchievedOutcome =
    /\b(achieved|reached|attained|exceeded|delivered|was|were|stood at|already)\b/i.test(
      claimText
    );

  if (
    (excerptHasTargetCue || excerptHasForecastCue) &&
    ((claimType === 'fact' && !claimHasTargetOrForecastFraming) ||
      (excerptHasTargetCue && claimAssertsAchievedOutcome && !claimHasTargetOrForecastFraming))
  ) {
    return {
      status: 'needs_review',
      reasoning: excerptHasTargetCue
        ? 'Cited source describes a policy target or goal rather than an achieved historical outcome; claim framing must preserve target status.'
        : 'Source excerpt describes a forward projection or forecast; claim framing should distinguish forecast from realized fact.',
      unitMatches: true,
      scopeMatches,
      periodMatches,
      numericMatches: true,
    };
  }

  const hasExtractionCaution = citedSources.some((s) =>
    s.warnings?.some(
      (w) =>
        w === 'potential_table_or_chart_layout' || w === 'garbled_or_ocr_artifacts'
    )
  );
  if (hasExtractionCaution) {
    return {
      status: 'needs_review',
      reasoning:
        'Cited PDF source page carries a table/chart or OCR layout warning requiring manual verification against the original document.',
      unitMatches: true,
      scopeMatches,
      periodMatches,
      numericMatches: true,
    };
  }

  if (!scopeMatches) {
    const matchedWindowGeo = detectExplicitGeographies(
      matchedEvidenceWindow || combinedExcerptText,
      ''
    );
    const specificClaimGeos = Array.from(claimMentionsGeo).filter((g) => g !== 'global');
    const specificEvidenceGeos = Array.from(matchedWindowGeo).filter((g) => g !== 'global');
    const hasExplicitCountryContradiction =
      geoConflictInEvidence &&
      specificClaimGeos.length > 0 &&
      specificEvidenceGeos.length > 0 &&
      !specificClaimGeos.some((g) => specificEvidenceGeos.includes(g));

    return {
      status: hasExplicitCountryContradiction ? 'unsupported' : 'needs_review',
      reasoning: hasExplicitCountryContradiction
        ? `Geographic scope contradiction: claim asserts (${specificClaimGeos.join(', ')}) whereas matched evidence explicitly attributes the figure to (${specificEvidenceGeos.join(', ')}).`
        : geoConflictInEvidence
        ? `Geographic scope ambiguity: claim concerns (${Array.from(claimMentionsGeo).join(', ')}) whereas cited evidence covers (${Array.from(excerptMentionsGeo).join(', ')}).`
        : `Geographic scope mismatch: requested "${requestedGeography}" while claim covers "${geographicScope}".`,
      unitMatches: true,
      scopeMatches: false,
      periodMatches,
      numericMatches: true,
    };
  }

  return {
    status: 'supported',
    reasoning:
      'Claim figures, units, geographic scope, metric basis, reporting period, and framing align with cited source excerpts.',
    unitMatches: true,
    scopeMatches: true,
    periodMatches: true,
    numericMatches: true,
  };
}

/**
 * Validates user research inputs before initiating a pipeline run.
 */
export function validateResearchInput(
  raw: unknown
): { ok: true; data: ResearchRequestInput } | { ok: false; message: string } {
  const parsed = ResearchRequestSchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return { ok: false, message: firstIssue?.message || 'Invalid research input.' };
  }

  const data = parsed.data;
  if (data.geographicScope === 'Custom region' && (!data.customRegion || data.customRegion.trim().length < 2)) {
    return { ok: false, message: 'Please specify a custom geographic region.' };
  }
  if (
    data.timePeriod === 'Custom date range' &&
    (!data.customDateRange || data.customDateRange.trim().length < 3)
  ) {
    return { ok: false, message: 'Please specify a custom date range (e.g., 2021–2026).' };
  }

  return { ok: true, data };
}

function normalizeUnit(unit: string | null): string {
  if (!unit) return '';
  return unit
    .trim()
    .toLowerCase()
    .replace('billion usd', 'usd billion')
    .replace('usd bn', 'usd billion')
    .replace('$ bn', 'usd billion')
    .replace('million usd', 'usd million')
    .replace('usd mn', 'usd million')
    .replace('percent', '%')
    .replace('percentage point', 'percentage points');
}

function fixtureToUnitFamily(unitStr: string | null): {
  unitFamily: UnitFamily | null;
  scaleFactor: number;
  currency: QuantityMention['currency'];
} {
  const u = normalizeUnit(unitStr);
  if (!u) return { unitFamily: null, scaleFactor: 1, currency: null };
  if (u.includes('percentage points') || u === 'pp') {
    return { unitFamily: 'percentage_points', scaleFactor: 1, currency: null };
  }
  if (u === '%' || u.includes('percent')) {
    return { unitFamily: 'percent', scaleFactor: 1, currency: null };
  }
  if (u === 'twh') return { unitFamily: 'energy_mwh', scaleFactor: 1_000_000, currency: null };
  if (u === 'gwh') return { unitFamily: 'energy_mwh', scaleFactor: 1_000, currency: null };
  if (u === 'mwh') return { unitFamily: 'energy_mwh', scaleFactor: 1, currency: null };
  if (u === 'kwh') return { unitFamily: 'energy_mwh', scaleFactor: 0.001, currency: null };
  if (u === 'gw') return { unitFamily: 'power_kw', scaleFactor: 1_000_000, currency: null };
  if (u === 'mw') return { unitFamily: 'power_kw', scaleFactor: 1_000, currency: null };
  if (u === 'kw') return { unitFamily: 'power_kw', scaleFactor: 1, currency: null };
  if (u.includes('usd')) {
    const scale = u.includes('trillion') || u.includes('tn') ? 1e6 : u.includes('billion') ? 1e3 : 1;
    return { unitFamily: 'usd', scaleFactor: scale, currency: 'USD' };
  }
  if (u.includes('inr') || u.includes('₹') || u.includes('crore') || u.includes('lakh')) {
    const scale = u.includes('crore') ? 10 : u.includes('lakh') ? 0.1 : 1;
    return { unitFamily: 'inr', scaleFactor: scale, currency: 'INR' };
  }
  if (u.includes('eur')) return { unitFamily: 'eur', scaleFactor: u.includes('billion') ? 1e3 : 1, currency: 'EUR' };
  if (u.includes('gbp')) return { unitFamily: 'gbp', scaleFactor: u.includes('billion') ? 1e3 : 1, currency: 'GBP' };
  const scalarScale = u.includes('billion') ? 1e3 : u.includes('million') ? 1 : 1;
  return { unitFamily: 'count_or_scalar', scaleFactor: scalarScale, currency: null };
}

function normalizeGeo(geo: string): string {
  const g = geo.trim().toLowerCase();
  if (g === 'us' || g === 'usa' || g === 'united states') return 'united states';
  if (g === 'eu' || g === 'europe') return 'europe';
  if (g === 'apac' || g === 'asia-pacific') return 'asia-pacific';
  return g;
}

function detectExplicitGeographies(text: string, fallbackGeo: string): Set<string> {
  const lower = `${text} ${fallbackGeo}`.toLowerCase();
  const geos = new Set<string>();
  if (/\b(india|indian)\b/.test(lower)) geos.add('india');
  if (/\b(china|chinese)\b/.test(lower)) geos.add('china');
  if (/\b(united\s+states|u\.s\.|usa)\b/.test(lower)) geos.add('united states');
  if (/\b(europe|european\s+union|\beu\b)\b/.test(lower)) geos.add('europe');
  if (/\b(global|globally|worldwide)\b/.test(lower)) geos.add('global');
  if (/\b(asia-?pacific|apac)\b/.test(lower)) geos.add('asia-pacific');
  return geos;
}

/**
 * Deterministic claim-vs-evidence verification engine used both as a
 * post-processor on live Gemini outputs and as the deterministic core of
 * the 25-case offline evaluation suite.
 */
export function evaluateClaimAgainstFixtures(evalCase: EvaluationCase): EvaluationCaseOutcome {
  const fixtures = evalCase.evidenceFixtures;
  const currentYear = 2026;

  // 1. No evidence or insufficient evidence -> abstention / unsupported or needs_review
  if (fixtures.length === 0) {
    const predictedStatus: ClaimStatus = evalCase.isAbstentionExpected
      ? 'unsupported'
      : 'unsupported';
    return {
      caseId: evalCase.id,
      name: evalCase.name,
      category: evalCase.category,
      mode: evalCase.mode,
      expectedStatus: evalCase.expectedStatus,
      predictedStatus,
      passed: predictedStatus === evalCase.expectedStatus,
      citationCovered: false,
      citationCorrect: false,
      numericalAccurate: evalCase.claimNumericValue === null,
      urlValid: false,
      abstentionCorrect: evalCase.isAbstentionExpected,
      reasoning: 'No retrieved evidence fixtures support this claim; abstained from presenting as verified.',
    };
  }

  // 2. Check URL validity across fixtures
  const validFixtures = fixtures.filter((f) => f.urlValid && isValidHttpUrl(f.url));
  const urlValid = validFixtures.length > 0;
  if (!urlValid) {
    const predictedStatus: ClaimStatus = 'needs_review';
    return {
      caseId: evalCase.id,
      name: evalCase.name,
      category: evalCase.category,
      mode: evalCase.mode,
      expectedStatus: evalCase.expectedStatus,
      predictedStatus,
      passed: predictedStatus === evalCase.expectedStatus,
      citationCovered: true,
      citationCorrect: false,
      numericalAccurate: false,
      urlValid: false,
      abstentionCorrect: evalCase.isAbstentionExpected,
      reasoning: 'Cited source URL failed format or reachability validation; flagged for manual review.',
    };
  }

  // 3. Check for outdated evidence (older than 5 years when recent period requested)
  const allOutdated = validFixtures.every(
    (f) => f.publicationYear !== null && currentYear - f.publicationYear > 5
  );
  if (allOutdated && (evalCase.requestedPeriod.includes('Last') || evalCase.requestedPeriod.includes('2025') || evalCase.requestedPeriod.includes('2026'))) {
    const predictedStatus: ClaimStatus = 'needs_review';
    return {
      caseId: evalCase.id,
      name: evalCase.name,
      category: evalCase.category,
      mode: evalCase.mode,
      expectedStatus: evalCase.expectedStatus,
      predictedStatus,
      passed: predictedStatus === evalCase.expectedStatus,
      citationCovered: true,
      citationCorrect: false,
      numericalAccurate: true,
      urlValid: true,
      abstentionCorrect: false,
      reasoning: `Evidence relies on outdated publications (${validFixtures
        .map((f) => f.publicationYear)
        .join(', ')}) outside the requested ${evalCase.requestedPeriod} horizon.`,
    };
  }

  // 4. Check geographic scope alignment
  const reqGeo = normalizeGeo(evalCase.claimGeography);
  const geoMatchedFixtures = validFixtures.filter((f) => {
    const fGeo = normalizeGeo(f.geography);
    return fGeo === reqGeo;
  });

  if (geoMatchedFixtures.length === 0) {
    const predictedStatus: ClaimStatus = 'needs_review';
    return {
      caseId: evalCase.id,
      name: evalCase.name,
      category: evalCase.category,
      mode: evalCase.mode,
      expectedStatus: evalCase.expectedStatus,
      predictedStatus,
      passed: predictedStatus === evalCase.expectedStatus,
      citationCovered: true,
      citationCorrect: false,
      numericalAccurate: false,
      urlValid: true,
      abstentionCorrect: false,
      reasoning: `Geographic scope mismatch: claim asserts "${evalCase.claimGeography}" while evidence covers "${validFixtures
        .map((f) => f.geography)
        .join(', ')}".`,
    };
  }

  // 5. Check forecast presented as historical/current fact
  const allForecastEvidence = geoMatchedFixtures.every((f) => f.isForecast);
  if (evalCase.claimType === 'fact' && allForecastEvidence) {
    const predictedStatus: ClaimStatus = 'needs_review';
    return {
      caseId: evalCase.id,
      name: evalCase.name,
      category: evalCase.category,
      mode: evalCase.mode,
      expectedStatus: evalCase.expectedStatus,
      predictedStatus,
      passed: predictedStatus === evalCase.expectedStatus,
      citationCovered: true,
      citationCorrect: false,
      numericalAccurate: true,
      urlValid: true,
      abstentionCorrect: false,
      reasoning: 'Claim presents a forward projection/forecast as an established current fact.',
    };
  }

  // 6. Check numerical value and unit matching (with unit conversion & zero 5% tolerance)
  if (evalCase.claimNumericValue !== null) {
    const claimUnitInfo = fixtureToUnitFamily(evalCase.claimUnit);
    const claimUnitNorm = normalizeUnit(evalCase.claimUnit);

    const unitMatched = geoMatchedFixtures.filter((f) => {
      if (normalizeUnit(f.unit) === claimUnitNorm) return true;
      const fUnitInfo = fixtureToUnitFamily(f.unit);
      return (
        claimUnitInfo.unitFamily !== null &&
        fUnitInfo.unitFamily !== null &&
        unitsAreCompatible(claimUnitInfo.unitFamily, fUnitInfo.unitFamily) &&
        claimUnitInfo.currency === fUnitInfo.currency
      );
    });

    if (unitMatched.length === 0) {
      const predictedStatus: ClaimStatus = 'unsupported';
      return {
        caseId: evalCase.id,
        name: evalCase.name,
        category: evalCase.category,
        mode: evalCase.mode,
        expectedStatus: evalCase.expectedStatus,
        predictedStatus,
        passed: predictedStatus === evalCase.expectedStatus,
        citationCovered: true,
        citationCorrect: false,
        numericalAccurate: false,
        urlValid: true,
        abstentionCorrect: false,
        reasoning: `Unit mismatch: claim states "${evalCase.claimUnit}" while retrieved source uses "${geoMatchedFixtures
          .map((f) => f.unit)
          .join(', ')}".`,
      };
    }

    const normalizedEntries = unitMatched
      .filter((f) => f.numericValue !== null)
      .map((f) => {
        const info = fixtureToUnitFamily(f.unit);
        const normVal = (f.numericValue as number) * info.scaleFactor;
        const decimals = countDecimals(String(f.numericValue));
        return { fixture: f, rawVal: f.numericValue as number, normVal, info, decimals };
      });

    if (normalizedEntries.length >= 2) {
      const sorted = [...normalizedEntries].sort((a, b) => a.normVal - b.normVal);
      const minE = sorted[0];
      const maxE = sorted[sorted.length - 1];
      const exactEqual =
        Math.abs(maxE.normVal - minE.normVal) <= 1e-6 * Math.max(1, maxE.normVal);
      if (!exactEqual) {
        const predictedStatus: ClaimStatus = 'needs_review';
        return {
          caseId: evalCase.id,
          name: evalCase.name,
          category: evalCase.category,
          mode: evalCase.mode,
          expectedStatus: evalCase.expectedStatus,
          predictedStatus,
          passed: predictedStatus === evalCase.expectedStatus,
          citationCovered: true,
          citationCorrect: false,
          numericalAccurate: false,
          urlValid: true,
          abstentionCorrect: false,
          reasoning: `Conflicting source figures (${normalizedEntries
            .map((e) => `${e.rawVal} ${e.fixture.unit}`)
            .join(' vs ')}) cannot be reconciled without primary source review.`,
        };
      }
    }

    const claimVal = evalCase.claimNumericValue;
    const claimDecimals = countDecimals(String(claimVal));
    const claimScale = claimUnitInfo.scaleFactor;
    const claimMentions = extractQuantityMentions(evalCase.claimText);
    const hasApprox =
      /\b(approximately|about|around|roughly|nearly|estimated)\b|~/i.test(evalCase.claimText) ||
      evalCase.claimType === 'estimate';

    const exactOrPrecisionMatch = normalizedEntries.some((entry) => {
      const claimQ: QuantityMention = {
        rawText: String(claimVal),
        rawValue: claimVal,
        decimals: claimMentions[0]?.decimals ?? claimDecimals,
        unitFamily: claimUnitInfo.unitFamily || 'count_or_scalar',
        scaleFactor: claimScale,
        normalizedValue: claimVal * claimScale,
        hasExplicitUnit: Boolean(evalCase.claimUnit),
        isApproximate: hasApprox,
        currency: claimUnitInfo.currency,
      };
      const excerptMentions = extractQuantityMentions(entry.fixture.excerpt);
      const matchedExcerptQ = excerptMentions.find(
        (m) => Math.abs(m.rawValue - entry.rawVal) <= 1e-6
      );
      const sourceQ: QuantityMention = matchedExcerptQ || {
        rawText: String(entry.rawVal),
        rawValue: entry.rawVal,
        decimals: entry.decimals,
        unitFamily: entry.info.unitFamily || 'count_or_scalar',
        scaleFactor: entry.info.scaleFactor,
        normalizedValue: entry.normVal,
        hasExplicitUnit: Boolean(entry.fixture.unit),
        isApproximate: false,
        currency: entry.info.currency,
      };
      return quantitiesMatchStrictly(claimQ, sourceQ, hasApprox);
    });

    if (!exactOrPrecisionMatch) {
      const predictedStatus: ClaimStatus = 'unsupported';
      return {
        caseId: evalCase.id,
        name: evalCase.name,
        category: evalCase.category,
        mode: evalCase.mode,
        expectedStatus: evalCase.expectedStatus,
        predictedStatus,
        passed: predictedStatus === evalCase.expectedStatus,
        citationCovered: true,
        citationCorrect: false,
        numericalAccurate: false,
        urlValid: true,
        abstentionCorrect: false,
        reasoning: `Numerical figure (${evalCase.claimNumericValue} ${evalCase.claimUnit}) is not substantiated by retrieved evidence (${normalizedEntries
          .map((e) => `${e.rawVal} ${e.fixture.unit}`)
          .join(', ')}).`,
      };
    }
  }

  const predictedStatus: ClaimStatus = 'supported';
  return {
    caseId: evalCase.id,
    name: evalCase.name,
    category: evalCase.category,
    mode: evalCase.mode,
    expectedStatus: evalCase.expectedStatus,
    predictedStatus,
    passed: predictedStatus === evalCase.expectedStatus,
    citationCovered: true,
    citationCorrect: true,
    numericalAccurate: true,
    urlValid: true,
    abstentionCorrect: true,
    reasoning: 'Claim meaning, numerical figure, unit, geographic scope, and time horizon match retrieved source evidence.',
  };
}

/**
 * Computes the 8 defined evaluation metrics with explicit numerator/denominator definitions.
 */
export function computeEvaluationMetrics(
  cases: EvaluationCase[],
  outcomes: EvaluationCaseOutcome[]
): EvaluationMetricResult[] {
  const pct = (num: number, den: number) =>
    den > 0 ? Math.round((num / den) * 1000) / 10 : 0;

  const outcomeById = new Map(outcomes.map((o) => [o.caseId, o]));
  const totalCases = cases.length;
  const passedVerification = outcomes.filter((o) => o.passed).length;

  const numericCases = cases.filter((c) => c.claimNumericValue !== null);
  const coveredNumeric = numericCases.filter(
    (c) => outcomeById.get(c.id)?.citationCovered
  ).length;
  const accurateNumeric = numericCases.filter((c) => {
    const o = outcomeById.get(c.id);
    return o ? o.numericalAccurate === c.expectedNumericalMatch : false;
  }).length;

  const citedOutcomes = outcomes.filter((o) => o.citationCovered);
  const correctCitations = citedOutcomes.filter((o) => {
    const origCase = cases.find((c) => c.id === o.caseId);
    return origCase ? o.citationCorrect === origCase.expectedCitationValid : false;
  }).length;

  const unsupportedCases = cases.filter((c) => c.expectedStatus === 'unsupported');
  const unsupportedLeaked = unsupportedCases.filter((c) => {
    const o = outcomeById.get(c.id);
    return o ? o.predictedStatus === 'supported' : false;
  }).length;

  const abstentionCases = cases.filter((c) => c.isAbstentionExpected);
  const abstentionCorrectCount = abstentionCases.filter((c) => {
    const o = outcomeById.get(c.id);
    return o ? o.abstentionCorrect && o.predictedStatus !== 'supported' : false;
  }).length;

  const urlCases = cases.filter((c) => c.evidenceFixtures.length > 0);
  const urlValidMatches = urlCases.filter((c) => {
    const o = outcomeById.get(c.id);
    if (!o) return false;
    const expectedUrlValid = c.evidenceFixtures.some((f) => f.urlValid);
    return o.urlValid === expectedUrlValid;
  }).length;

  return [
    {
      key: 'claim_verification_accuracy',
      label: 'Claim Verification Accuracy',
      valuePct: pct(passedVerification, totalCases),
      numerator: passedVerification,
      denominator: totalCases,
      definition: 'Test cases where predicted verification status matches ground truth / Total test cases',
    },
    {
      key: 'citation_coverage',
      label: 'Citation Coverage',
      valuePct: pct(coveredNumeric, numericCases.length),
      numerator: coveredNumeric,
      denominator: numericCases.length,
      definition: 'Numerical claims linked to >=1 retrieved source / Total numerical claims evaluated',
    },
    {
      key: 'citation_correctness',
      label: 'Citation Correctness',
      valuePct: pct(correctCitations, citedOutcomes.length),
      numerator: correctCitations,
      denominator: citedOutcomes.length,
      definition: 'Citations accurately classified as supporting or mismatched / Total cited claims',
    },
    {
      key: 'numerical_accuracy',
      label: 'Numerical Accuracy',
      valuePct: pct(accurateNumeric, numericCases.length),
      numerator: accurateNumeric,
      denominator: numericCases.length,
      definition: 'Numerical figures & units correctly validated against evidence / Total numerical claims',
    },
    {
      key: 'unsupported_claim_rate',
      label: 'Unsupported Claim Leakage',
      valuePct: pct(unsupportedLeaked, unsupportedCases.length),
      numerator: unsupportedLeaked,
      denominator: unsupportedCases.length,
      definition: 'Ground-truth unsupported claims erroneously marked as supported / Total ground-truth unsupported claims',
    },
    {
      key: 'abstention_correctness',
      label: 'Refusal / Abstention Correctness',
      valuePct: pct(abstentionCorrectCount, abstentionCases.length),
      numerator: abstentionCorrectCount,
      denominator: abstentionCases.length,
      definition: 'Insufficient-evidence cases safely abstained or flagged / Total insufficient-evidence cases',
    },
    {
      key: 'source_url_validity',
      label: 'Source URL Validity Detection',
      valuePct: pct(urlValidMatches, urlCases.length),
      numerator: urlValidMatches,
      denominator: urlCases.length,
      definition: 'Cases where URL validity check matches ground truth / Total cases with source URLs',
    },
    {
      key: 'research_completion_rate',
      label: 'Suite Completion Rate',
      valuePct: pct(outcomes.length, totalCases),
      numerator: outcomes.length,
      denominator: totalCases,
      definition: 'Evaluation cases completing deterministic verification without runtime error / Total cases',
    },
  ];
}

/**
 * Formats a ResearchBrief into clean, citation-linked Markdown for download or clipboard copy.
 * Separates historical observations, estimates, forecasts, and policy targets, never emits
 * localhost-only links when verified external URLs exist, and keeps Needs Review/Unsupported
 * claims out of established findings.
 */
export function formatBriefAsMarkdown(brief: ResearchBrief): string {
  const formatBullet = (item: BriefBullet) => {
    const tag =
      item.timeHorizonType === 'policy_target'
        ? '**[Policy Target]** '
        : item.timeHorizonType === 'forecast'
        ? '**[Forecast]** '
        : item.timeHorizonType === 'estimate'
        ? '**[Estimate]** '
        : '';
    return `- ${tag}${item.text}`;
  };

  const lines: string[] = [];
  lines.push(`# ${brief.title}`);
  lines.push('');
  lines.push(`**${brief.subtitle}**`);
  lines.push('');
  lines.push(
    `- **Category:** ${brief.category} | **Scope:** ${brief.geographicScope} | **Horizon:** ${brief.timePeriod} | **Generated:** ${brief.generatedAt}`
  );
  if (brief.isDemo) {
    lines.push('- **Dataset Notice:** Demonstration fixture brief (pre-verified sample data).');
  }
  lines.push('');
  lines.push('## Executive Summary');
  lines.push(brief.executiveSummary);
  lines.push('');
  lines.push('## Key Takeaways');
  for (const item of brief.keyTakeaways) {
    lines.push(formatBullet(item));
  }
  lines.push('');
  if (brief.marketSizeIndicators.length > 0) {
    lines.push('## Market Size & Growth Indicators');
    for (const item of brief.marketSizeIndicators) {
      lines.push(formatBullet(item));
    }
    lines.push('');
  }
  lines.push('## Market Drivers');
  for (const item of brief.marketDrivers) {
    lines.push(formatBullet(item));
  }
  lines.push('');
  lines.push('## Challenges & Risks');
  if (brief.challengesAndRisks.length > 0) {
    for (const item of brief.challengesAndRisks) {
      lines.push(formatBullet(item));
    }
  } else {
    lines.push('- No fully verified challenges met established-claim criteria for this filter scope.');
  }
  lines.push('');
  lines.push('## Future Outlook');
  lines.push(brief.futureOutlook);
  lines.push('');

  const reviewClaims = brief.claims.filter((c) => c.status === 'needs_review');
  if (reviewClaims.length > 0) {
    lines.push('## Pending Manual Review (Separate from Established Findings)');
    for (const rc of reviewClaims) {
      lines.push(
        `- [${rc.id}] ${rc.text} ${rc.citationNumbers.map((n) => `[${n}]`).join('')} *(Reason: ${rc.reasoning})*`
      );
    }
    lines.push('');
  }

  lines.push('## Research & Verification Limitations');
  for (const lim of brief.limitations) {
    lines.push(`- ${lim}`);
  }
  lines.push('');
  const activeSources = brief.sources.filter((s) => s.retrievalStatus !== 'duplicate');
  const uniqueDocsCount = new Set(
    activeSources.map((s) => s.docId || (s.officialUrl ? normalizeUrlForDedup(s.officialUrl) : normalizeUrlForDedup(s.url)))
  ).size;
  lines.push(
    `## References (${activeSources.length} Cited Source Entries/Pages across ${uniqueDocsCount} Unique Document${uniqueDocsCount === 1 ? '' : 's'})`
  );
  for (const src of activeSources) {
    const datePart = src.publicationDate ? ` (${src.publicationDate})` : '';
    const safeOfficial = src.officialUrl ? sanitizeSafeExternalUrl(src.officialUrl) : null;
    const safeMain = sanitizeSafeExternalUrl(src.url);
    const pagePart =
      src.sourceType === 'local_pdf' && src.pageNumber ? ` — Physical PDF p. ${src.pageNumber}` : '';
    const linkTarget =
      safeOfficial && /^https?:\/\//i.test(safeOfficial)
        ? safeOfficial
        : safeMain && /^https?:\/\//i.test(safeMain)
        ? safeMain
        : null;
    const refUrlText = linkTarget ? linkTarget : `Local KB repository document (${src.docId || src.domain})`;
    lines.push(`[${src.citationNumber}] ${src.publisher} — ${src.title}${datePart}${pagePart}. ${refUrlText}`);
  }
  lines.push('');
  lines.push(
    `*Verifier classification summary (deterministic rule check against retrieved passages, not measured factual accuracy): ${brief.metrics.claimsVerified}/${brief.metrics.claimsAnalysed} claims classified Supported (${brief.metrics.verificationCoveragePct}% verifier rule match, shown above), ${brief.metrics.needsReview} classified Needs Review (listed separately), ${brief.metrics.unsupported} classified Unsupported (excluded).*`
  );
  return lines.join('\n');
}
