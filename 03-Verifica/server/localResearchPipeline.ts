import {
  computeVerificationMetrics,
  deduplicateSources,
  extractNumericalTokens,
  extractQuantityMentions,
  sanitizeBriefBullets,
  sanitizeProseCitations,
  validateBriefCitations,
  verifyClaimDeterministically,
} from '../src/lib/citationEngine';
import type {
  AppSettings,
  BriefBullet,
  ClaimRecord,
  ClaimType,
  KbSearchResult,
  MarketChartPoint,
  PipelineStageState,
  ResearchBrief,
  ResearchErrorPayload,
  ResearchRequestInput,
  SourceAuthorityTier,
  SourceRecord,
} from '../src/types/verifica';
import { DEFAULT_SETTINGS } from './db';
import { evidenceRetriever } from './evidenceRetriever';

export interface LocalPipelineCallbacks {
  signal?: AbortSignal;
  onProgress: (stages: PipelineStageState[], elapsedSeconds: number, sourcesCount: number) => void;
}

export interface LocalPipelineDeps {
  retriever?: Pick<typeof evidenceRetriever, 'retrieve'>;
  fallbackNotice?: string;
}

function classifyLocalPublisherTier(publisher: string): SourceAuthorityTier {
  const p = publisher.toLowerCase();
  if (p.includes('niti aayog') || p.includes('ministry') || p.includes('bee') || p.includes('mop')) {
    return 'Government & Official';
  }
  if (p.includes('iea') || p.includes('international energy agency') || p.includes('wri')) {
    return 'Research Institution';
  }
  return 'Industry Association';
}

function extractConciseTopicKeywords(topic: string): string {
  const filler = new Set([
    'what', 'which', 'how', 'much', 'many', 'does', 'have', 'been', 'were', 'was',
    'are', 'the', 'and', 'for', 'with', 'from', 'into', 'across', 'based', 'available',
    'evidence', 'had', 'share', 'towards', 'between', 'under', 'about', 'support',
  ]);
  return topic
    .trim()
    .replace(/[?.!,;:]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !filler.has(w.toLowerCase()))
    .slice(0, 12)
    .join(' ');
}

function buildSubQueries(topic: string, region: string): string[] {
  const base = topic.trim();
  const concise = extractConciseTopicKeywords(base) || base;
  const regionSuffix = region && region !== 'Global' ? ` ${region}` : '';
  const isEvMobilityTopic =
    /\b(ev|evs|electric|mobility|vehicle|vehicles|charging|charger|chargers|battery|batteries|fame|pm\s*e-?drive|transport|automotive|2\/3-?wheelers?|2\/3w|e-?bus(?:es)?)\b/i.test(
      base
    );

  if (isEvMobilityTopic) {
    const queries = new Set<string>([`${base}${regionSuffix}`, `${concise}${regionSuffix}`]);
    if (/\b(2\/3|two|three|wheeler|sales|share|adoption|penetration|growth)\b/i.test(base)) {
      queries.add(`2/3W sales electric 2024${regionSuffix}`);
    }
    if (/\b(charger|chargers|charging|station|stations|infrastructure|isbt)\b/i.test(base)) {
      queries.add(`new public chargers charging infrastructure 2024${regionSuffix}`);
    }
    if (/\b(investment|committed|ministries|crore|billion|fame|pm\s*e-?drive|pli|incentive|policy|policies)\b/i.test(base)) {
      queries.add(`committed crore ministries FAME PM E-DRIVE PLI${regionSuffix}`);
    }
    if (/\b(state|states|uts|policy|policies)\b/i.test(base)) {
      queries.add(`States UTs active EV policies December 2025${regionSuffix}`);
    }
    if (/\b(2030|target|targets|forecast|outlook|demand|twh|transition)\b/i.test(base)) {
      queries.add(`2030 EV sales target 30% forecast electricity demand TWh${regionSuffix}`);
    }
    if (/\b(challenge|challenges|barrier|barriers|risk|risks|interoperability)\b/i.test(base)) {
      queries.add(`challenges barriers charging interoperability private operators${regionSuffix}`);
    }
    if (queries.size < 3) {
      queries.add(`EV adoption sales charging public policy 2024${regionSuffix}`);
      queries.add(`2030 target forecast challenges${regionSuffix}`);
    }
    return Array.from(queries);
  }

  return Array.from(
    new Set([
      `${base}${regionSuffix}`,
      `${concise}${regionSuffix}`,
      `${concise} market size sales growth revenue`,
      `${concise} policy drivers adoption trends`,
      `${concise} outlook forecast targets`,
    ])
  );
}

const ANAPHORIC_STARTER_REGEX =
  /^(?:this|these|those|that|it|its|they|their|such)\b|^the\s+(?:new|above|latter|former|said)\s+(?:scheme|policy|measure|report|index|figure)\b|^(?:however|moreover|furthermore|additionally|similarly|meanwhile|consequently|therefore|accordingly),?\s+(?:this|these|those|that|it|they|its|the\s+new)\b|^(?:combined|building|along|coupled)\s+with\b|^(?:building|based|depending)\s+on\s+this\b/i;

function splitCleanSentences(passage: string): string[] {
  // Strip leading page numbers & normalize line wraps within sentences
  const normalized = passage
    .replace(/^\d+\s*\n+/, '')
    .replace(/\n+/g, ' ')
    .replace(/\(\s+([^)]+?)\s+\)/g, '($1)')
    .replace(/\s+/g, ' ')
    .trim();

  const rawSentences = normalized.split(/(?<=[.!?])\s+(?=[A-Z0-9₹$])/);
  return rawSentences
    .map((s) =>
      s
        .replace(/^\d+(?:\.\d+)+\s+[A-Z][A-Za-z0-9\s-]{3,42}?(?=(?:The|In|By|A|An|Over|Between|For|To|Under|With|India|Government)\b)/, '')
        .replace(/^(?:\d{1,2}|[ivxlcdm]{1,4})\.\s+/i, '')
        .replace(/^\d+\s+[A-Z0-9\s-]{6,}(?=[A-Z][a-z])/, '')
        .replace(/\s+[ivxlcdm]{1,4}\.?$/i, '')
        .trim()
    )
    .filter((s) => {
      if (s.length < 42 || s.length > 340) return false;
      if (!/^["'“‘(]?[A-Z0-9₹$]/.test(s)) return false; // Reject mid-sentence lowercase fragments
      if (!/[.!?]$/.test(s)) return false; // Exclude truncated mid-chunk fragments
      if (ANAPHORIC_STARTER_REGEX.test(s)) return false; // Reject context-dependent fragments
      if (
        /^(?:however|moreover|furthermore|additionally|meanwhile|consequently|therefore|nonetheless|similarly|accordingly|for example|in contrast|as a result)\b[,:\s]/i.test(
          s
        )
      ) {
        return false; // Reject incomplete discourse-connective follow-up sentences
      }
      if (
        !/\b(?:is|are|was|were|be|been|has|have|had|can|could|will|would|must|should|may|grew|rose|fell|dropped|reached|crossed|surpassed|expanded|increased|decreased|declined|doubled|tripled|accounted|accounts|stood|stands|remains|remain|remained|targets|targeted|aims|aimed|seeks|projected|forecasts|led|leads|drives|supports|supported|launched|enabled|enables|provides|provided|faces|face|faced|shows|showed|indicates|indicated|achieved|deployed|recorded|registered|installed|allocated|sanctioned|subsidised|subsidized|exceeded)\b/i.test(
          s
        )
      ) {
        return false; // Require a finite/auxiliary verb to drop incomplete comma/colon list fragments
      }
      if (/\.{4,}/.test(s)) return false; // Skip TOC dot-leaders
      if (/^(figure|table|box|source|page\s*\|)\b/i.test(s)) return false;
      if (/^formula\s+to\s+calculate\b/i.test(s)) return false;
      if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u0300-\u036F]/.test(s)) {
        return false; // Reject PDF custom-font shifted-ASCII control bytes & combining diacritic garble
      }
      if (
        /\b(?:selection process aims|the indicators are selected|designed as a simple and transparent|tracks and evaluates|fair and evidence-\s*based assessment|based on the data’s availability|based on the data's availability)\b/i.test(
          s
        )
      ) {
        return false; // Skip index methodology descriptions that do not report market evidence
      }
      if ((s.match(/\uFFFD/g) || []).length > 2) return false;
      const alphaWords = (s.match(/[A-Za-z]{3,}/g) || []).length;
      return alphaWords >= 6;
    });
}

function inferClaimSection(sentence: string): ClaimRecord['section'] {
  const lower = sentence.toLowerCase();
  if (
    /\b(by 203\d|by 204\d|by 2070|2030|projected|projection|forecast|forecasts|outlook|expected\s+to|set\s+to|seeks?\s+to|target\s+of\s+\d|ambitious\s+target)\b/.test(
      lower
    )
  ) {
    return 'outlook';
  }
  if (
    /\b(challenge|challenges|barrier|barriers|risk|risks|bottleneck|bottlenecks|inadequacy|lag|poorly|difficulties|constraint|constraints|shortfall|shortage|slow|lack\s+of|interoperability|do\s+not\s+permit|reliance\s+on|high\s+cost)\b/.test(
      lower
    )
  ) {
    return 'challenges';
  }
  const hasQuantifiedDeploymentOrSales =
    /\b\d[\d.,]*\s*(?:new\s+)?(?:public\s+)?(?:charging\s+(?:points?|stations?)|chargers)\b/.test(
      lower
    ) && /\b(new|deployed|installed|operational|added|public)\b/.test(lower);
  const hasMarketDeploymentOrSalesSignal =
    hasQuantifiedDeploymentOrSales ||
    /\b(billion|million|crore|lakh|trillion|penetration|market\s+size|market\s+share|sales\s+share|ev\s+sales|vehicles?\s+sold|registrations?|registered|stock|fleet|electrified|growth|cagr)\b/.test(
      lower
    ) ||
    (/\b\d+(?:\.\d+)?\s*(?:%|percent)\b/.test(lower) &&
      /\b(sales|share|penetration|growth|adoption|market|evs|registrations|stock|2\/3w|e-?2w|e-?3w|e-?4w|buses)\b/.test(
        lower
      ));
  const isPureTechnicalHardwareSpec =
    /\b(power\s+rating|power\s+level|on-?board\s+chargers?|single-?phase|three-?phase|battery\s+capacit|high-?voltage|electricity\s+distribution\s+network|connector|socket)\b/.test(
      lower
    ) &&
    !/\b(sales|registrations|market\s+size|penetration|deployed|installed|operational|billion|million|crore|lakh)\b/.test(
      lower
    );

  if (hasMarketDeploymentOrSalesSignal && !isPureTechnicalHardwareSpec) {
    return 'market_size';
  }
  if (
    /\b(fame|pm e-drive|pm-ebus|pli|subsidy|subsidies|incentive|incentives|policy|policies|scheme|schemes|mandate|guidelines|waiver|interoperability)\b/.test(
      lower
    )
  ) {
    return 'drivers';
  }
  return 'takeaways';
}

function inferHorizonType(
  sentence: string,
  claimType: ClaimType
): BriefBullet['timeHorizonType'] {
  if (claimType === 'estimate') return 'estimate';
  if (claimType === 'projection') {
    if (
      /\b(target|targets|ambitious\s+target|aims?\s+to|vision|pledge|mandate|seeks?\s+to|goal)\b/i.test(
        sentence
      )
    ) {
      return 'policy_target';
    }
    return 'forecast';
  }
  return 'historical';
}

function inferClaimType(sentence: string): ClaimType {
  const lower = sentence.toLowerCase();
  if (
    /\b(by 203\d|by 204\d|by 2070|2030|projected|projection|forecast|forecasts|target|targets|aims?\s+to|vision|pledge|seeks?\s+to|expected\s+to|set\s+to|by 202[789])\b/.test(
      lower
    )
  ) {
    return 'projection';
  }
  if (/\b(approximately|about|around|roughly|nearly|estimated|close to|~)\b/.test(lower)) {
    return 'estimate';
  }
  return 'fact';
}

function inferUnit(sentence: string): string | null {
  if (/\b(?:percentage\s+points?|pp)\b/i.test(sentence)) return 'percentage points';
  if (/\b(?:usd|\$)\s*\d[\d.,]*\s*(?:bn|billion)\b/i.test(sentence)) return 'USD Billion';
  if (/\b(?:usd|\$)\s*\d[\d.,]*\s*(?:mn|million)\b/i.test(sentence)) return 'USD Million';
  if (/\b(?:inr|₹)\s*[\d.,]+\s*crore\b|\bcrores?\b/i.test(sentence)) return 'INR Crore';
  if (/\b(?:inr|₹)\s*[\d.,]+\s*lakh\b|\blakhs?\b/i.test(sentence)) return 'INR Lakh';
  if (/\b\d+(?:\.\d+)?\s*%|\bpercent\b/i.test(sentence)) return '%';
  if (/\bgwh\b/i.test(sentence)) return 'GWh';
  if (/\bmwh\b/i.test(sentence)) return 'MWh';
  if (/\bkwh\b/i.test(sentence)) return 'kWh';
  if (/\bgw\b/i.test(sentence)) return 'GW';
  if (/\bmw\b/i.test(sentence)) return 'MW';
  if (/\bkw\b/i.test(sentence)) return 'kW';
  if (/\bmillion\b/i.test(sentence)) return 'Million';
  return null;
}

function inferGeography(sentence: string, fallbackRegion: string): string {
  const lower = sentence.toLowerCase();
  if (/\b(india|indian|indian\s+states|states\s+and\s+uts|\buts\b|delhi|maharashtra|karnataka|niti aayog|fame|pm e-drive)\b/.test(lower)) {
    return 'India';
  }
  if (/\b(united states|u\.s\.)\b/.test(lower)) return 'United States';
  if (/\b(china|chinese)\b/.test(lower)) return 'China';
  if (/\b(europe|european|eu|germany|france|norway|sweden|united kingdom|uk|italy|netherlands|belgium|afir)\b/.test(lower)) return 'Europe';
  if (/\b(japan|korea|indonesia|brazil|canada|australia)\b/.test(lower)) return 'Other International';
  if (/\b(global|globally|worldwide)\b/.test(lower)) return 'Global';
  return fallbackRegion;
}

function inferTimePeriod(sentence: string, fallbackPeriod: string): string {
  const years = sentence.match(/\b(20\d{2}(?:-\d{2})?)\b/g);
  if (years && years.length > 0) {
    return Array.from(new Set(years)).slice(0, 2).join('–');
  }
  return fallbackPeriod;
}

function scoreSentenceForTopic(sentence: string, topicTokens: string[]): number {
  const lower = sentence.toLowerCase();
  let score = 0;
  for (const t of topicTokens) {
    if (lower.includes(t)) score += 1.6;
  }
  if (/\d/.test(sentence)) score += 3.0;
  if (/(?:%|billion|million|crore|twh|fame|pm e-drive|pli|sales|registrations|penetration|market\s+share|deployed|installed|operational|charging\s+stations|e-2w|e-3w|e-bus|2030)/i.test(sentence)) {
    score += 2.8;
  }
  if (/\b(?:power\s+rating|power\s+level|single-?phase|three-?phase|on-?board\s+chargers?|high-?voltage|electricity\s+distribution\s+network)\b/i.test(lower)) {
    score -= 2.8;
  }
  if (/^(?:however|moreover|furthermore|additionally),/i.test(sentence)) {
    score -= 2.0;
  }
  if (/\b(?:tracks and evaluates|designed as a simple|selection process aims|allowing for adaptation|comparative analysis between|the indicators are selected|fair and evidence-\s*based assessment)\b/i.test(lower)) {
    score -= 4.5;
  }
  return score;
}

function buildTitleFromTopic(topic: string, region: string): string {
  // Strip trailing methodology clauses like ", based on the available 2024–2025 evidence."
  let core = topic
    .trim()
    .replace(/[.?!]+$/, '')
    .replace(/,?\s*based on\b.*$/i, '')
    .replace(/\s*\([^)]*evidence[^)]*\)$/i, '')
    .trim();

  // Extract headline phrase before ':' when concise and descriptive
  const colonIdx = core.indexOf(':');
  if (colonIdx >= 18) {
    core = core.slice(0, colonIdx).trim();
  }

  // Normalize Title Case cleanly without capitalizing letters after apostrophes (e.g. India's, not India'S)
  const titleCased = core.replace(/(^|[\s\-/])([a-z])/g, (_m, sep: string, ch: string, offset: number) => {
    const minorWords = new Set(['and', 'or', 'of', 'in', 'on', 'the', 'for', 'to', 'with', 'by']);
    const startIdx = offset + sep.length;
    const word = core.slice(startIdx).split(/[\s\-/]+/)[0].toLowerCase();
    if (startIdx > 0 && minorWords.has(word)) return `${sep}${ch}`;
    return `${sep}${ch.toUpperCase()}`;
  });

  if (
    /outlook/i.test(topic) &&
    !/\b(outlook|brief|analysis|report|index)\b/i.test(titleCased)
  ) {
    return `${titleCased} Outlook`;
  }
  if (titleCased.length <= 76) {
    return titleCased;
  }
  // Drop trailing clause gracefully at punctuation or conjunction without mid-word '...'
  const commaCut = titleCased.lastIndexOf(',', 74);
  if (commaCut >= 28) {
    return titleCased.slice(0, commaCut).trim();
  }
  const spaceCut = titleCased.lastIndexOf(' ', 74);
  return spaceCut >= 28 ? titleCased.slice(0, spaceCut).trim() : `${region} Market Research Brief`;
}

function inferComparableSeriesKey(sentence: string, unit: string): string {
  const lower = sentence.toLowerCase();
  const segment = /\b(e-?2w|2-?wheelers?|2\/3w|two-?wheelers?)\b/.test(lower)
    ? '2w_3w'
    : /\b(e-?bus(?:es)?|electric\s+bus(?:es)?)\b/.test(lower)
    ? 'ebus'
    : /\b(e-?4w|passenger\s+cars?|passenger\s+vehicles?)\b/.test(lower)
    ? 'pv'
    : /\b(charging|chargers|stations)\b/.test(lower)
    ? 'charging'
    : 'overall';
  return `${unit}::${segment}`;
}

function extractChartPointsFromClaims(
  claims: ClaimRecord[],
  sources: SourceRecord[]
): { points: MarketChartPoint[]; unit: string; note: string } {
  // Only build a chart if >= 2 claims share BOTH the exact same unit AND same vehicle/metric segment
  const bySeries = new Map<string, MarketChartPoint[]>();
  const srcById = new Map(sources.map((s) => [s.id, s]));

  for (const c of claims) {
    if (c.status === 'unsupported' || !c.isDisclosedInBrief || !c.unit) continue;
    const yearMatch = c.text.match(/\b(201[5-9]|202[0-9]|203[0-5])\b/);
    if (!yearMatch) continue;
    const year = Number.parseInt(yearMatch[1], 10);
    const mentions = extractQuantityMentions(c.text);
    const matchingMention = mentions.find((m) => m.hasExplicitUnit) || mentions[0];
    if (!matchingMention || !Number.isFinite(matchingMention.rawValue) || matchingMention.rawValue === year) continue;
    const val = matchingMention.rawValue;
    const citNum = c.citationNumbers[0];
    const srcId = c.sourceIds[0];
    if (!citNum || !srcId || !srcById.has(srcId)) continue;

    const seriesKey = inferComparableSeriesKey(c.text, c.unit);
    const list = bySeries.get(seriesKey) || [];
    if (!list.some((pt) => pt.period.startsWith(String(year)))) {
      const isForecast = year > 2025 || c.claimType === 'projection';
      list.push({
        period: isForecast ? `${year} (Proj.)` : String(year),
        value: val,
        seriesType: isForecast ? 'forecast' : 'historical',
        label: `${year} (${c.claimType})`,
        unit: c.unit,
        citationNumber: citNum,
        sourceId: srcId,
      });
      bySeries.set(seriesKey, list);
    }
  }

  for (const [seriesKey, pts] of bySeries.entries()) {
    if (pts.length >= 2) {
      const unit = seriesKey.split('::')[0];
      pts.sort((a, b) => Number.parseInt(a.period, 10) - Number.parseInt(b.period, 10));
      return {
        points: pts.slice(0, 6),
        unit,
        note: `Sourced comparable ${unit} observations from local PDFs; intermediate unreported years are omitted without interpolation.`,
      };
    }
  }

  return {
    points: [],
    unit: 'N/A',
    note: 'Insufficient comparable same-unit, same-segment dated observations in verified claims to plot an empirical trend chart without mixing heterogeneous metrics or interpolating.',
  };
}

/**
 * Runs a 100% offline, deterministic 5-stage research & fact-checking pipeline
 * over the local SQLite FTS5 PDF knowledge base (₹0 cost, zero Gemini API calls).
 */
export async function runLocalKbResearchPipeline(
  input: ResearchRequestInput,
  settings: AppSettings = DEFAULT_SETTINGS,
  callbacks: LocalPipelineCallbacks,
  deps?: LocalPipelineDeps
): Promise<{
  brief?: ResearchBrief;
  error?: ResearchErrorPayload;
  stages: PipelineStageState[];
  elapsedSeconds: number;
}> {
  const startTime = Date.now();
  const elapsed = () => Math.max(1, Math.round((Date.now() - startTime) / 1000));
  const retriever = deps?.retriever || evidenceRetriever;

  const stages: PipelineStageState[] = [
    { id: 'interpret', label: 'Interpreting research request', status: 'pending' },
    { id: 'retrieve', label: 'Retrieving relevant sources', status: 'pending' },
    { id: 'analyse', label: 'Analysing and extracting key facts', status: 'pending' },
    { id: 'fact_check', label: 'Fact-checking claims', status: 'pending' },
    { id: 'generate', label: 'Generating market brief', status: 'pending' },
  ];

  let sourcesCount = 0;
  const emit = () =>
    callbacks.onProgress(
      stages.map((s) => ({ ...s })),
      elapsed(),
      sourcesCount
    );

  const checkAborted = () => {
    if (callbacks.signal?.aborted) {
      throw new Error('Client disconnected');
    }
  };

  const effectiveRegion =
    input.geographicScope === 'Custom region' && input.customRegion
      ? input.customRegion.trim()
      : input.geographicScope;
  const effectivePeriod =
    input.timePeriod === 'Custom date range' && input.customDateRange
      ? input.customDateRange.trim()
      : input.timePeriod;

  try {
    checkAborted();

    // STAGE 1: Interpret request
    stages[0].status = 'in_progress';
    stages[0].detail = deps?.fallbackNotice
      ? 'Structuring local PDF queries (offline fallback)'
      : 'Structuring local PDF knowledge base queries';
    emit();

    const queries = buildSubQueries(input.topic, effectiveRegion);
    stages[0].status = 'completed';
    stages[0].detail = `${queries.length} local KB queries planned`;
    emit();
    checkAborted();

    // STAGE 2: Retrieve relevant PDF passages
    stages[1].status = 'in_progress';
    stages[1].detail = 'Searching indexed local PDFs (FTS5 BM25)';
    emit();

    const collected = new Map<string, KbSearchResult>();
    for (const q of queries) {
      const resp = retriever.retrieve({
        query: q,
        topK: 4,
        geography: effectiveRegion !== 'Global' ? effectiveRegion : undefined,
      });
      for (const r of resp.results) {
        const key = `${r.docId}:${r.pageNumber}`;
        const prev = collected.get(key);
        if (!prev || r.retrievalScore > prev.retrievalScore) {
          collected.set(key, r);
        }
      }
    }

    // Broaden without geography filter if regional filter yielded too few results
    if (collected.size < 2 && effectiveRegion !== 'Global') {
      const broad = retriever.retrieve({ query: input.topic, topK: 5 });
      for (const r of broad.results) {
        const key = `${r.docId}:${r.pageNumber}`;
        if (!collected.has(key)) collected.set(key, r);
      }
    }

    const rankedResults = Array.from(collected.values())
      .sort((a, b) => b.retrievalScore - a.retrievalScore)
      .slice(0, 12);

    const retrievalDate = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    const rawSources: SourceRecord[] = rankedResults.map((r, idx) => ({
      id: `SRC-${String(idx + 1).padStart(3, '0')}`,
      citationNumber: idx + 1,
      title: `${r.documentTitle} (PDF p. ${r.pageNumber}${
        r.pageLabel && r.pageLabel !== String(r.pageNumber) ? `, label ${r.pageLabel}` : ''
      })`,
      publisher: r.publisher,
      domain: 'local-kb',
      url: `/api/kb/documents/${encodeURIComponent(r.docId)}/pdf#page=${r.pageNumber}`,
      publicationDate:
        r.publicationDate !== 'unknown'
          ? r.publicationDate
          : r.publicationYear
          ? String(r.publicationYear)
          : null,
      retrievalDate,
      category: classifyLocalPublisherTier(r.publisher),
      excerpts: [r.originalPassage],
      associatedClaimIds: [],
      retrievalStatus: r.warnings.length > 0 ? 'partial' : 'verified',
      sourceType: 'local_pdf',
      docId: r.docId,
      pageNumber: r.pageNumber,
      pageLabel: r.pageLabel,
      evidenceId: r.evidenceId,
      officialUrl: r.officialUrl !== 'unknown' ? r.officialUrl : undefined,
      warnings: r.warnings,
    }));

    const { canonical: canonicalSources, allWithStatus } = deduplicateSources(rawSources);
    sourcesCount = canonicalSources.length;

    const TOPIC_STOPWORDS = new Set([
      'what', 'when', 'where', 'which', 'with', 'from', 'that', 'this', 'these', 'those',
      'have', 'much', 'many', 'does', 'more', 'less', 'about', 'across', 'under', 'into',
      'between', 'among', 'over', 'year', 'years', 'last', 'evidence', 'based', 'available',
      'market', 'research', 'trends', 'trend', 'policy', 'policies', 'driver', 'drivers',
      'challenge', 'challenges', 'growth', 'outlook', 'future', 'report', 'sector', 'industry',
      'share', 'rate', 'rates', 'total', 'level', 'india', 'indian', 'global', 'world',
      'europe', 'united', 'states', '2021', '2022', '2023', '2024', '2025', '2026', '2030',
      'electricity', 'tariff', 'tariffs', 'regulation', 'regulations', 'power', 'energy',
      'fuel', 'fuels', 'commercial', 'mandate', 'price', 'prices', 'cost', 'costs', 'tax',
      'infrastructure', 'system', 'network', 'demand', 'supply', 'investment', 'subsidy',
      'subsidies', 'incentive', 'incentives', 'target', 'targets', 'penetration', 'adoption',
      'transition', 'scheme', 'program', 'was', 'has', 'had', 'were', 'how',
    ]);
    const domainAnchorTokens = Array.from(
      new Set(
        input.topic
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 4 && !TOPIC_STOPWORDS.has(t))
      )
    );
    const retrievedCorpusText = canonicalSources
      .map((s) => `${s.title} ${s.excerpts.join(' ')}`)
      .join(' ')
      .toLowerCase();
    const matchedDomainAnchors = domainAnchorTokens.filter((tok) =>
      retrievedCorpusText.includes(tok)
    );
    const domainAligned =
      domainAnchorTokens.length === 0 ||
      matchedDomainAnchors.length / domainAnchorTokens.length >= 0.5;

    if (canonicalSources.length === 0 || !domainAligned) {
      stages[1].status = 'failed';
      stages[1].error = 'No matching passages found in the local PDF knowledge base.';
      emit();
      return {
        error: {
          code: 'NO_SOURCES_FOUND',
          message:
            'No matching evidence passages were found in the local PDF knowledge base for this topic. Try EV adoption, charging infrastructure, or state policy queries.',
          retryable: true,
          stage: 'retrieve',
        },
        stages,
        elapsedSeconds: elapsed(),
      };
    }

    stages[1].status = 'completed';
    stages[1].detail = `${canonicalSources.length} PDF page sources retrieved`;
    emit();
    checkAborted();

    // STAGE 3: Deterministic sentence & claim extraction
    stages[2].status = 'in_progress';
    stages[2].detail = 'Extracting verifiable statements from PDF passages';
    emit();

    const topicTokens = input.topic
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 2);

    interface CandidateFact {
      statement: string;
      source: SourceRecord;
      score: number;
      section: ClaimRecord['section'];
      claimType: ClaimType;
    }

    const candidateFacts: CandidateFact[] = [];
    const seenStatements = new Set<string>();

    for (const src of canonicalSources) {
      const passage = src.excerpts.join(' ');
      const sentences = splitCleanSentences(passage);
      for (const sentence of sentences) {
        const sentenceGeo = inferGeography(sentence, effectiveRegion);
        if (
          effectiveRegion !== 'Global' &&
          sentenceGeo.toLowerCase() !== effectiveRegion.toLowerCase()
        ) {
          // Skip sentences explicitly belonging to unrelated geographies (e.g., China/US in India brief)
          continue;
        }
        const key = sentence.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 72);
        if (seenStatements.has(key)) continue;
        seenStatements.add(key);

        candidateFacts.push({
          statement: sentence,
          source: src,
          score: scoreSentenceForTopic(sentence, topicTokens),
          section: inferClaimSection(sentence),
          claimType: inferClaimType(sentence),
        });
      }
    }

    candidateFacts.sort((a, b) => b.score - a.score);
    // Ensure balanced source AND section diversity across top 12 claims
    const selectedFacts: CandidateFact[] = [];
    const selectedKeys = new Set<string>();
    const perSourceCount = new Map<string, number>();

    const pushFact = (cf: CandidateFact) => {
      const k = cf.statement;
      if (selectedKeys.has(k)) return false;
      selectedKeys.add(k);
      selectedFacts.push(cf);
      perSourceCount.set(cf.source.id, (perSourceCount.get(cf.source.id) || 0) + 1);
      return true;
    };

    // First ensure representation across all core sections when available in corpus
    for (const targetSec of ['market_size', 'drivers', 'challenges', 'outlook', 'takeaways'] as const) {
      const topForSec = candidateFacts.filter(
        (cf) =>
          cf.section === targetSec &&
          !selectedKeys.has(cf.statement) &&
          (effectiveRegion === 'Global' ||
            inferGeography(cf.statement, effectiveRegion) === effectiveRegion)
      );
      for (const cf of topForSec.slice(0, 2)) {
        if (selectedFacts.length < 16) {
          pushFact(cf);
        }
      }
    }

    for (const cf of candidateFacts) {
      const cnt = perSourceCount.get(cf.source.id) || 0;
      if (cnt >= 3 && selectedFacts.length >= 8) continue;
      pushFact(cf);
      if (selectedFacts.length >= 16) break;
    }

    stages[2].status = 'completed';
    stages[2].detail = `${selectedFacts.length} claims extracted`;
    emit();
    checkAborted();

    // STAGE 4: Deterministic Claim Verification
    stages[3].status = 'in_progress';
    stages[3].detail = 'Auditing numbers, units, scope & layout warnings';
    emit();

    const claims: ClaimRecord[] = selectedFacts.map((cf, idx) => {
      const id = `CLM-${String(idx + 1).padStart(3, '0')}`;
      const numericValues = extractNumericalTokens(cf.statement).filter(
        (tok) => !/^(19|20)\d{2}$/.test(tok)
      );
      const unit = inferUnit(cf.statement);
      const geographicScope = inferGeography(cf.statement, effectiveRegion);
      const timePeriod = inferTimePeriod(cf.statement, effectivePeriod);

      const check = verifyClaimDeterministically({
        claimText: cf.statement,
        claimType: cf.claimType,
        numericValues,
        unit,
        geographicScope,
        timePeriod,
        citedSources: [cf.source],
        requestedGeography: effectiveRegion,
        requestedPeriod: effectivePeriod,
        strictCitationMode: settings.strictCitationMode,
      });

      if (!cf.source.associatedClaimIds.includes(id)) {
        cf.source.associatedClaimIds.push(id);
      }

      // Separate Needs Review & Unsupported claims from established findings
      const isDisclosedInBrief = check.status === 'supported';

      return {
        id,
        text: cf.statement,
        section: cf.section,
        claimType: cf.claimType,
        numericValues,
        unit,
        geographicScope,
        timePeriod,
        citationNumbers: [cf.source.citationNumber],
        sourceIds: [cf.source.id],
        status: check.status,
        reasoning: check.reasoning,
        isDisclosedInBrief,
      };
    });

    const supportedCount = claims.filter((c) => c.status === 'supported').length;
    stages[3].status = 'completed';
    stages[3].detail = `${supportedCount}/${claims.length} claims verified`;
    emit();
    checkAborted();

    // STAGE 5: Synthesize One-Page Cited Market Brief
    stages[4].status = 'in_progress';
    stages[4].detail = 'Synthesizing cited brief from verified passages';
    emit();

    const validCitationNums = new Set(canonicalSources.map((s) => s.citationNumber));
    const sourceByCitNum = new Map(canonicalSources.map((s) => [s.citationNumber, s]));
    // Established findings include ONLY verified ('supported') regionally matching claims;
    // Needs Review and Unsupported claims are kept separate in `claims` and `limitations`.
    const usableClaims = claims.filter((c) => {
      if (c.status !== 'supported') return false;
      if (
        effectiveRegion !== 'Global' &&
        c.geographicScope.toLowerCase() !== effectiveRegion.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
    const insufficient = usableClaims.length < 2;

    const extractOriginalVintage = (c: ClaimRecord): string => {
      const inlineReportYear = c.text.match(/\((?:as\s+per\s+)?(?:a\s+)?(20\d{2}|19\d{2})\s+[^)]+\)/i)?.[1];
      if (inlineReportYear) return `Forecast · ${inlineReportYear} source`;
      const src = sourceByCitNum.get(c.citationNumbers[0]);
      const srcYear = src?.publicationDate?.match(/\b(20\d{2})\b/)?.[1];
      const horizon = inferHorizonType(c.text, c.claimType);
      if (horizon === 'policy_target') {
        return srcYear ? `Policy Target · ${srcYear} report` : 'Policy Target';
      }
      return srcYear ? `Forecast · ${srcYear} report` : 'Forecast';
    };

    const toBulletInput = (list: ClaimRecord[]) =>
      list.map((c) => ({
        text: `${c.text.replace(/\.$/, '')} ${c.citationNumbers.map((n) => `[${n}]`).join('')}.`,
        citationNumbers: c.citationNumbers,
        claimIds: [c.id],
        claimType: c.claimType,
        timeHorizonType: inferHorizonType(c.text, c.claimType),
      }));

    // Enforce zero duplicate claims across Executive Summary & bullet sections whenever enough claims exist
    const usedClaimIds = new Set<string>();
    const allowReuseForTinyCorpus = usableClaims.length < 7;

    const takeUnusedForSection = (
      sec: ClaimRecord['section'] | null,
      max: number,
      excludeOutlook = true
    ): ClaimRecord[] => {
      const matches = usableClaims.filter((c) => {
        if (usedClaimIds.has(c.id)) return false;
        if (sec && c.section !== sec) return false;
        if (excludeOutlook && c.section === 'outlook') return false;
        return true;
      });
      const picked = matches.slice(0, max);
      for (const c of picked) usedClaimIds.add(c.id);
      return picked;
    };

    // Select Executive Summary FIRST using headline macro findings (adoption + policy/infrastructure)
    // so the lead narrative is never relegated to leftover low-priority fragments.
    const leadSummaryClaims: ClaimRecord[] = [];
    const summaryPriority = [
      ...usableClaims.filter((c) => c.section === 'market_size' && c.numericValues.length > 0),
      ...usableClaims.filter((c) => c.section === 'drivers' && c.numericValues.length > 0),
      ...usableClaims.filter((c) => c.section === 'takeaways' && c.numericValues.length > 0),
      ...usableClaims.filter((c) => c.section !== 'outlook'),
    ];
    for (const c of summaryPriority) {
      if (leadSummaryClaims.length >= 2) break;
      if (usedClaimIds.has(c.id)) continue;
      // Avoid taking two claims from the exact same category/source when diverse claims exist
      if (
        leadSummaryClaims.length === 1 &&
        leadSummaryClaims[0].section === c.section &&
        summaryPriority.some((alt) => !usedClaimIds.has(alt.id) && alt.section !== c.section)
      ) {
        continue;
      }
      usedClaimIds.add(c.id);
      leadSummaryClaims.push(c);
    }

    // Reserve Outlook (distinguishing forecasts from official targets)
    const pickedOutlook = usableClaims.filter((c) => c.section === 'outlook' || c.claimType === 'projection');
    pickedOutlook.slice(0, 3).forEach((c) => usedClaimIds.add(c.id));

    // Fill dedicated sections from remaining unused verified claims (zero duplication when corpus >= 7)
    const pickedTakeaways = takeUnusedForSection('takeaways', 3);
    const pickedMarketSize = takeUnusedForSection('market_size', 3);
    const pickedDrivers = takeUnusedForSection('drivers', 3);
    const pickedChallenges = takeUnusedForSection('challenges', 3);

    if (pickedTakeaways.length < 2) {
      const needed = (allowReuseForTinyCorpus ? 2 : 3) - pickedTakeaways.length;
      const unusedOthers = usableClaims
        .filter((c) => !usedClaimIds.has(c.id) && c.section !== 'outlook')
        .slice(0, needed);
      unusedOthers.forEach((c) => usedClaimIds.add(c.id));
      pickedTakeaways.push(...unusedOthers);
      if (pickedTakeaways.length === 0 && allowReuseForTinyCorpus) {
        pickedTakeaways.push(...usableClaims.filter((c) => c.section !== 'outlook').slice(0, 2));
      }
    }

    const keyTakeaways = sanitizeBriefBullets(toBulletInput(pickedTakeaways), validCitationNums, 'tk', 3);
    const marketSizeIndicators = sanitizeBriefBullets(toBulletInput(pickedMarketSize), validCitationNums, 'ms', 3);
    const marketDrivers = sanitizeBriefBullets(toBulletInput(pickedDrivers), validCitationNums, 'dr', 3);
    const challengesAndRisks = sanitizeBriefBullets(toBulletInput(pickedChallenges), validCitationNums, 'ch', 3);

    const rawExecSummary =
      leadSummaryClaims.length > 0
        ? leadSummaryClaims
            .map((c) => `${c.text.replace(/\.$/, '')} ${c.citationNumbers.map((n) => `[${n}]`).join('')}.`)
            .join(' ')
        : 'Insufficient verified passages were retrieved from the local PDF knowledge base to summarize this topic.';

    const rawOutlook =
      pickedOutlook.length > 0
        ? pickedOutlook
            .slice(0, 3)
            .map((c) => {
              const label = `[${extractOriginalVintage(c)}]`;
              return `${label} ${c.text.replace(/\.$/, '')} ${c.citationNumbers.map((n) => `[${n}]`).join('')}.`;
            })
            .join(' ')
        : 'No verified forward forecasts or official targets met citation criteria in the retrieved PDF passages.';

    const executiveSummary = sanitizeProseCitations(rawExecSummary, validCitationNums);
    const futureOutlook = sanitizeProseCitations(rawOutlook, validCitationNums);

    const chartInfo = extractChartPointsFromClaims(usableClaims, canonicalSources);
    const metrics = computeVerificationMetrics(allWithStatus, claims);

    const uniqueDocsCount = new Set(
      canonicalSources.map((s) => s.docId || s.url)
    ).size;

    const limitations: string[] = [
      ...(deps?.fallbackNotice ? [deps.fallbackNotice] : []),
      `Synthesized offline (INR 0) across ${canonicalSources.length} retrieved PDF page(s) drawn from ${uniqueDocsCount} unique indexed document(s) without live web search or Gemini API calls.`,
      `Verifier support rate (${metrics.verificationCoveragePct}%, ${metrics.claimsVerified}/${metrics.claimsAnalysed} claims) reflects deterministic rule classification against retrieved passages, not measured ground-truth factual accuracy.`,
    ];
    if (metrics.needsReview > 0) {
      limitations.push(
        `${metrics.needsReview} claim(s) flagged "Needs Review" (due to table/chart warnings, forecast framing, or scope differences) are excluded from established findings.`
      );
    }
    if (marketSizeIndicators.length === 0 && !insufficient) {
      limitations.push(
        'No verified EV sales, adoption-rate, market-size, or charging deployment figures met market-indicator criteria in retrieved passages; technical hardware specifications were excluded from Market Size & Indicators.'
      );
    }
    if (metrics.unsupported > 0) {
      limitations.push(
        `${metrics.unsupported} extracted claim(s) failed deterministic source verification and were excluded.`
      );
    }

    const brief: ResearchBrief = {
      id: `BRF-${Date.now()}`,
      title: buildTitleFromTopic(input.topic, effectiveRegion),
      subtitle: `Offline Local Knowledge Base synthesis (${canonicalSources.length} PDF page citations across ${uniqueDocsCount} unique reports) · ${effectiveRegion} · ${effectivePeriod}.`,
      topic: input.topic,
      category: input.category,
      geographicScope: effectiveRegion,
      timePeriod: effectivePeriod,
      generatedAt: retrievalDate,
      elapsedSeconds: elapsed(),
      isDemo: false,
      researchMode: 'local_kb',
      completionStatus: insufficient
        ? 'insufficient_evidence'
        : metrics.needsReview > 0 || metrics.unsupported > 0
        ? 'partial'
        : 'completed',
      executiveSummary,
      keyTakeaways,
      marketSizeIndicators,
      marketDrivers,
      challengesAndRisks,
      futureOutlook,
      limitations,
      chartTitle:
        chartInfo.points.length >= 2
          ? `${effectiveRegion} ${input.category} Trend (${chartInfo.unit})`
          : 'Market Trajectory Visualization',
      chartUnit: chartInfo.unit,
      chartNote: chartInfo.note,
      chartData: chartInfo.points,
      sources: allWithStatus,
      claims,
      metrics,
    };

    const citValidation = validateBriefCitations(brief);
    if (!citValidation.valid) {
      const badBulletIds = new Set([
        ...citValidation.uncitedNumericBullets,
        ...citValidation.ungroundedSynthesisNumbers.map((u) => u.section),
      ]);
      const filterSafeBullets = (bullets: typeof brief.keyTakeaways) =>
        bullets.filter(
          (b) =>
            !badBulletIds.has(b.id) &&
            !b.claimIds.some((cid) => citValidation.unsupportedExposed.includes(cid))
        );
      brief.keyTakeaways = filterSafeBullets(brief.keyTakeaways);
      brief.marketSizeIndicators = filterSafeBullets(brief.marketSizeIndicators);
      brief.marketDrivers = filterSafeBullets(brief.marketDrivers);
      brief.challengesAndRisks = filterSafeBullets(brief.challengesAndRisks);

      brief.completionStatus = 'partial';
      brief.limitations.push(
        `Citation & numerical audit flagged ${citValidation.uncitedNumericBullets.length} uncited bullet(s), ${citValidation.uncitedNumericSections.length} uncited section(s), and ${citValidation.ungroundedSynthesisNumbers.length} ungrounded synthesis number group(s).`
      );
    }

    stages[4].status = 'completed';
    stages[4].detail = 'Offline local-KB brief ready';
    emit();

    return { brief, stages, elapsedSeconds: elapsed() };
  } catch (err) {
    const failedStage = stages.find((s) => s.status === 'in_progress') || stages[0];
    failedStage.status = 'failed';
    failedStage.error = err instanceof Error ? err.message : 'Local pipeline error';
    emit();
    return {
      error: {
        code: 'PIPELINE_ERROR',
        message: failedStage.error,
        retryable: true,
        stage: failedStage.id,
      },
      stages,
      elapsedSeconds: elapsed(),
    };
  }
}
