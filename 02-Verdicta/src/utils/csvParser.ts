import {
  ColumnMappingEntry,
  CsvParseSummary,
  ParsedCsvRow,
  VenueType,
} from '../types/review';
import { redactPii } from './piiRedactor';

export const SAMPLE_CSV_CONTENT = `Restaurant,Reviewer,Review,Rating,Metadata,Time,Pictures,review_id,source_ref
Beyond Flavours,Ananya K.,5/5 amazing ambience and courteous staff. The biryani and kebabs were freshly served hot.,5,"12 Reviews , 4 Followers",5/25/2019 15:54,1,ZOM-9011,https://zomato.com/review/9011
Paradise Food Court,Rahul M.,"Good food overall, though waiting time for a table on Sunday evening took 30 minutes.",3,"4 Reviews , 1 Follower",5/26/2019 20:10,0,ZOM-9012,https://zomato.com/review/9012
Flechazo,Meera S.,"Spotless buffet counters, attentive servers, and great dessert selection for the price.",4.5,"8 Reviews",5/27/2019 13:40,2,ZOM-9013,https://zomato.com/review/9013
Shah Ghouse Cafe,Vikram R.,"Ordered takeaway and waited 40 minutes; haleem arrived lukewarm.",2,"2 Reviews",5/28/2019 21:15,0,ZOM-9014,https://zomato.com/review/9014
Chutneys,Priya N.,"Crispy dosas, spotless dining area, and prompt morning service. Reach me at priya.n@example.com for catering feedback.",5,"19 Reviews",5/29/2019 09:30,1,ZOM-9015,https://zomato.com/review/9015
`;

/**
 * RFC-4180 compliant CSV parser supporting multi-line quoted fields,
 * escaped quotes (""), CRLF/LF line endings, and UTF-8 BOM.
 */
function parseCsvRecords(rawInput: string): string[][] {
  const input = rawInput.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') {
        i++;
      }
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        records.push(row);
      }
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        records.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) {
      records.push(row);
    }
  }

  return records;
}

function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
}

export function normalizeReviewFingerprint(text: string, venueName: string): string {
  return `${venueName.toLowerCase().trim()}::${text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()}`;
}

export function slugifyVenueId(venueName: string): string {
  const slug = venueName
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug ? `imported:${slug}` : 'imported:unspecified';
}

function parseRatingValue(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (['none', 'na', 'n/a', 'null', 'new', 'like', '-'].includes(lower)) {
    return null;
  }

  // Handle formats like "4.5", "4/5", "4.5 / 5", "Rated 4.0", "5 stars"
  const slashMatch = trimmed.match(/^(\d+(?:\.\d+)?)\s*\/\s*5$/i);
  if (slashMatch) {
    const val = Number(slashMatch[1]);
    return Number.isFinite(val) ? val : null;
  }

  const ratedMatch = trimmed.match(/(?:rated\s*)?(\d+(?:\.\d+)?)(?:\s*(?:stars?|out of 5))?/i);
  if (ratedMatch && /^[\s\da-z./]+$/i.test(trimmed)) {
    const val = Number(ratedMatch[1]);
    return Number.isFinite(val) ? val : null;
  }

  const direct = Number(trimmed);
  return Number.isFinite(direct) ? direct : null;
}

function normalizeDateValue(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || ['none', 'na', 'n/a', 'null', '-'].includes(trimmed.toLowerCase())) {
    return '';
  }

  // Already YYYY-MM-DD (optionally with timestamp)
  const isoPrefix = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s].*)?$/);
  if (isoPrefix) {
    return isoPrefix[1];
  }

  // Common Zomato timestamp e.g. "5/25/2019 15:54" or "05/25/2019"
  const mdy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+.*)?$/);
  if (mdy) {
    const first = Number(mdy[1]);
    const second = Number(mdy[2]);
    const year = mdy[3];
    // Handle DD/MM/YYYY if first > 12, else MM/DD/YYYY
    const month = first > 12 ? second : first;
    const day = first > 12 ? first : second;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }

  // Preserve original unparsed non-empty date label verbatim without inventing
  return trimmed;
}

const VENUE_ALIASES = [
  'restaurant_name',
  'restaurant',
  'rest_name',
  'hotel_name',
  'venue_name',
  'venue',
  'property_name',
  'property',
  'place_name',
  'outlet',
  'name',
];
const TYPE_ALIASES = ['venue_type', 'industry', 'business_type', 'category', 'type'];
const SOURCE_ALIASES = ['source', 'platform', 'channel', 'portal'];
const REVIEW_ID_ALIASES = ['review_id', 'rev_id', 'zomato_id', 'id'];
const SOURCE_ROW_ALIASES = ['source_row', 'row_number', 'row_id', 'csv_row'];
const SOURCE_REF_ALIASES = ['source_ref', 'ref_id', 'reference', 'review_url', 'url', 'link', 'permalink'];
const RATING_ALIASES = ['rating', 'stars', 'star_rating', 'review_rating', 'score', 'rate'];
const DATE_ALIASES = ['time', 'date', 'review_date', 'created_at', 'timestamp', 'visited', 'posted_at'];
const TEXT_ALIASES = [
  'review_text',
  'review',
  'reviews',
  'comment',
  'comments',
  'feedback',
  'text',
  'body',
  'content',
  'description',
];
const STRIPPED_PII_ALIASES = [
  'reviewer',
  'reviewer_name',
  'author',
  'user',
  'username',
  'user_id',
  'guest',
  'customer',
  'customer_name',
  'email',
  'phone',
  'mobile',
  'metadata',
  'followers',
  'pictures',
  'profile_url',
  'reviewer_url',
];

export interface ParseCsvOptions {
  defaultVenueType?: VenueType;
  fileName?: string;
  existingFingerprints?: Set<string>;
  existingReviewIds?: Set<string>;
}

export function parseReviewsCsv(
  csvText: string,
  options: ParseCsvOptions = {}
): CsvParseSummary {
  const {
    defaultVenueType = 'restaurant',
    fileName = '',
    existingFingerprints = new Set<string>(),
    existingReviewIds = new Set<string>(),
  } = options;

  const records = parseCsvRecords(csvText);

  if (records.length === 0) {
    return {
      rows: [],
      totalRows: 0,
      validCount: 0,
      duplicateCount: 0,
      missingDataCount: 0,
      totalPiiRedacted: 0,
      rowsWithPrivacyFlags: 0,
      privacyCategoryCounts: {},
      detectedZomatoFormat: false,
      columnMappings: [],
      strippedIdentifierColumns: [],
    };
  }

  const rawHeaders = records[0];
  const normalizedHeaders = rawHeaders.map(normalizeHeader);

  const hasHeader = normalizedHeaders.some(
    (h) =>
      TEXT_ALIASES.includes(h) ||
      RATING_ALIASES.includes(h) ||
      VENUE_ALIASES.includes(h) ||
      DATE_ALIASES.includes(h) ||
      REVIEW_ID_ALIASES.includes(h)
  );

  const effectiveHeaders = hasHeader
    ? normalizedHeaders
    : ['venue_name', 'venue_type', 'source', 'source_ref', 'reviewer', 'rating', 'date', 'review_text'];
  const displayHeaders = hasHeader ? rawHeaders : effectiveHeaders;
  const dataRows = hasHeader ? records.slice(1) : records;

  const usedIndices = new Set<number>();

  // Exact match first, then safe partial match excluding PII columns
  const findCol = (aliases: string[], excludeSet: Set<number> = usedIndices): number => {
    for (const alias of aliases) {
      const exactIdx = effectiveHeaders.findIndex((h, idx) => !excludeSet.has(idx) && h === alias);
      if (exactIdx >= 0) {
        usedIndices.add(exactIdx);
        return exactIdx;
      }
    }
    for (const alias of aliases) {
      if (alias.length < 4) continue;
      const partialIdx = effectiveHeaders.findIndex(
        (h, idx) =>
          !excludeSet.has(idx) &&
          !STRIPPED_PII_ALIASES.includes(h) &&
          h.includes(alias)
      );
      if (partialIdx >= 0) {
        usedIndices.add(partialIdx);
        return partialIdx;
      }
    }
    return -1;
  };

  // Identify & mark stripped PII / unneeded identifier columns first so `reviewer` never collides with `review`
  const strippedIdentifierColumns: string[] = [];
  const columnMappings: ColumnMappingEntry[] = [];

  effectiveHeaders.forEach((h, idx) => {
    if (STRIPPED_PII_ALIASES.some((p) => h === p || h.startsWith(`${p}_`) || h.endsWith(`_${p}`))) {
      usedIndices.add(idx);
      const label = displayHeaders[idx] || h;
      strippedIdentifierColumns.push(label);
      columnMappings.push({
        csvHeader: label,
        mappedField: 'Removed (Privacy / Unneeded)',
        status: 'stripped_pii',
      });
    }
  });

  const idxVenue = findCol(VENUE_ALIASES);
  const idxText = findCol(TEXT_ALIASES);
  const idxRating = findCol(RATING_ALIASES);
  const idxDate = findCol(DATE_ALIASES);
  const idxReviewId = findCol(REVIEW_ID_ALIASES);
  const idxSourceRow = findCol(SOURCE_ROW_ALIASES);
  const idxSourceRef = findCol(SOURCE_REF_ALIASES);
  const idxSource = findCol(SOURCE_ALIASES);
  const idxType = findCol(TYPE_ALIASES);

  const registerMap = (idx: number, mappedField: string) => {
    if (idx >= 0) {
      columnMappings.push({
        csvHeader: displayHeaders[idx] || effectiveHeaders[idx],
        mappedField,
        status: 'mapped',
      });
    }
  };

  registerMap(idxVenue, 'Restaurant / Property');
  registerMap(idxReviewId, 'Review ID');
  registerMap(idxSourceRow, 'Source Row');
  registerMap(idxText, 'Review Text');
  registerMap(idxRating, 'Rating');
  registerMap(idxDate, 'Date');
  registerMap(idxSource, 'Source');
  registerMap(idxSourceRef, 'Source Reference');
  registerMap(idxType, 'Industry Type');

  const detectedZomatoFormat =
    fileName.toLowerCase().includes('zomato') ||
    effectiveHeaders.some((h) => h.includes('zomato')) ||
    (effectiveHeaders.includes('restaurant') &&
      (effectiveHeaders.includes('time') ||
        effectiveHeaders.includes('metadata') ||
        effectiveHeaders.includes('pictures')));

  const defaultSource = detectedZomatoFormat ? 'Zomato' : 'CSV Import';
  const effectiveDefaultType: VenueType = detectedZomatoFormat ? 'restaurant' : defaultVenueType;

  const seenFingerprints = new Set<string>(existingFingerprints);
  const seenReviewIds = new Set<string>(existingReviewIds);
  const rows: ParsedCsvRow[] = [];
  const privacyCategoryCounts: Record<string, number> = {};

  dataRows.forEach((cells, index) => {
    const get = (idx: number) => (idx >= 0 && idx < cells.length ? cells[idx].trim() : '');

    // Preserve original restaurant/property name if present; NEVER assign to a fictional default property
    const venueName = get(idxVenue);
    const rawType = get(idxType).toLowerCase();
    const venueType: VenueType =
      rawType === 'hotel'
        ? 'hotel'
        : rawType === 'restaurant'
        ? 'restaurant'
        : effectiveDefaultType;

    const rawSource = get(idxSource);
    const source = rawSource || defaultSource;
    const originalReviewId = get(idxReviewId) || undefined;
    const rawSourceRow = get(idxSourceRow);
    const sourceRow: string | number = rawSourceRow
      ? /^\d+$/.test(rawSourceRow)
        ? Number(rawSourceRow)
        : rawSourceRow
      : index + 1;
    const rawSourceRef = get(idxSourceRef);
    const sourceRef = rawSourceRef || originalReviewId || undefined;

    const rawRating = get(idxRating);
    const parsedRating = parseRatingValue(rawRating);
    const date = normalizeDateValue(get(idxDate));

    const rawText = idxText >= 0 ? get(idxText) : cells[cells.length - 1] || '';
    const redaction = redactPii(rawText, {
      preserveTerms: venueName ? [venueName] : [],
    });
    const text = redaction.sanitizedText;
    for (const [cat, catCount] of Object.entries(redaction.categoryCounts)) {
      privacyCategoryCounts[cat] = (privacyCategoryCounts[cat] ?? 0) + catCount;
    }

    const issues: string[] = [];
    if (!text || text.length < 5) {
      issues.push('Empty or too-short review text');
    }
    if (parsedRating === null || Number.isNaN(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      issues.push(
        rawRating
          ? `Invalid rating ("${rawRating}" — must be 1–5)`
          : 'Missing rating (must be 1–5)'
      );
    }

    const fingerprint = normalizeReviewFingerprint(text, venueName);
    const normalizedId = originalReviewId?.trim().toLowerCase();
    const isDuplicateById = Boolean(normalizedId && seenReviewIds.has(normalizedId));
    const isDuplicateByText = text.length >= 5 && seenFingerprints.has(fingerprint);
    const isDuplicate = isDuplicateById || isDuplicateByText;

    if (isDuplicate) {
      issues.push(isDuplicateById ? 'Duplicate review ID detected' : 'Duplicate review detected');
    } else {
      if (text.length >= 5) {
        seenFingerprints.add(fingerprint);
      }
      if (normalizedId) {
        seenReviewIds.add(normalizedId);
      }
    }

    const isValid = issues.length === 0;
    rows.push({
      rowNumber: index + 1,
      sourceRow,
      originalReviewId,
      venueName,
      venueType,
      source,
      sourceRef,
      reviewerLabel: 'Anonymous Guest',
      rating: parsedRating !== null && !Number.isNaN(parsedRating) ? parsedRating : null,
      date,
      text,
      piiRedactedCount: redaction.redactedCount,
      privacyCategories: redaction.categories,
      issues,
      isDuplicate,
      isValid,
    });
  });

  return {
    rows,
    totalRows: rows.length,
    validCount: rows.filter((r) => r.isValid).length,
    duplicateCount: rows.filter((r) => r.isDuplicate).length,
    missingDataCount: rows.filter((r) => !r.isDuplicate && !r.isValid).length,
    totalPiiRedacted: rows.reduce((sum, r) => sum + r.piiRedactedCount, 0),
    rowsWithPrivacyFlags: rows.filter((r) => r.piiRedactedCount > 0).length,
    privacyCategoryCounts,
    detectedZomatoFormat,
    columnMappings,
    strippedIdentifierColumns,
  };
}
