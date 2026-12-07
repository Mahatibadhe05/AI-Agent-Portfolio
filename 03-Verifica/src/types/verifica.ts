import { z } from 'zod';

export type ResearchCategory =
  | 'Market Research'
  | 'Industry Analysis'
  | 'Competitive Intelligence'
  | 'Technology Trends'
  | 'Consumer Trends'
  | 'Economic Research';

export const ResearchCategorySchema = z.enum([
  'Market Research',
  'Industry Analysis',
  'Competitive Intelligence',
  'Technology Trends',
  'Consumer Trends',
  'Economic Research',
]);

export type GeographicScope =
  | 'Global'
  | 'India'
  | 'United States'
  | 'Europe'
  | 'Asia-Pacific'
  | 'Custom region';

export const GeographicScopeSchema = z.enum([
  'Global',
  'India',
  'United States',
  'Europe',
  'Asia-Pacific',
  'Custom region',
]);

export type TimePeriod =
  | 'Last year'
  | 'Last 3 years'
  | 'Last 5 years'
  | 'Custom date range';

export const TimePeriodSchema = z.enum([
  'Last year',
  'Last 3 years',
  'Last 5 years',
  'Custom date range',
]);

export type StageStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

export type PipelineStageId =
  | 'interpret'
  | 'retrieve'
  | 'analyse'
  | 'fact_check'
  | 'generate';

export interface PipelineStageState {
  id: PipelineStageId;
  label: string;
  status: StageStatus;
  detail?: string;
  error?: string;
}

export type ClaimStatus = 'supported' | 'needs_review' | 'unsupported';
export type ClaimType = 'fact' | 'estimate' | 'projection';

export type SourceAuthorityTier =
  | 'Government & Official'
  | 'Research Institution'
  | 'Industry Association'
  | 'Financial & Market Intelligence'
  | 'News & Trade Media';

export type SourceRetrievalStatus = 'verified' | 'partial' | 'inaccessible' | 'duplicate';

export interface SourceRecord {
  id: string; // e.g., SRC-001
  citationNumber: number; // 1-based display index for inline [n]
  title: string;
  publisher: string;
  domain: string;
  url: string;
  publicationDate: string | null;
  retrievalDate: string;
  category: SourceAuthorityTier;
  excerpts: string[];
  associatedClaimIds: string[];
  retrievalStatus: SourceRetrievalStatus;
  duplicateOf?: string;
  sourceType?: 'web' | 'local_pdf';
  docId?: string;
  pageNumber?: number;
  pageLabel?: string | null;
  evidenceId?: string;
  officialUrl?: string;
  warnings?: KbPageWarning[];
}

export interface ClaimRecord {
  id: string; // e.g., CLM-001
  text: string;
  section: 'takeaways' | 'market_size' | 'drivers' | 'challenges' | 'outlook';
  claimType: ClaimType;
  numericValues: string[];
  unit: string | null;
  geographicScope: string;
  timePeriod: string;
  citationNumbers: number[];
  sourceIds: string[];
  status: ClaimStatus;
  reasoning: string;
  isDisclosedInBrief: boolean;
}

export interface MarketChartPoint {
  period: string; // e.g., '2024', '2025', '2030 (Proj.)'
  value: number;
  seriesType: 'historical' | 'forecast';
  label: string;
  unit: string;
  citationNumber: number;
  sourceId: string;
}

export interface BriefBullet {
  id: string;
  text: string;
  citationNumbers: number[];
  claimIds: string[];
  claimType?: ClaimType;
  timeHorizonType?: 'historical' | 'estimate' | 'forecast' | 'policy_target';
}

export type BriefCompletionStatus =
  | 'completed'
  | 'partial'
  | 'insufficient_evidence'
  | 'failed';

export interface ResearchBrief {
  id: string;
  title: string;
  subtitle: string;
  topic: string;
  category: ResearchCategory;
  geographicScope: string;
  timePeriod: string;
  generatedAt: string;
  elapsedSeconds: number;
  isDemo: boolean;
  researchMode?: 'local_kb' | 'live_gemini' | 'hybrid';
  completionStatus: BriefCompletionStatus;
  executiveSummary: string;
  keyTakeaways: BriefBullet[];
  marketSizeIndicators: BriefBullet[];
  marketDrivers: BriefBullet[];
  challengesAndRisks: BriefBullet[];
  futureOutlook: string;
  limitations: string[];
  chartTitle: string;
  chartUnit: string;
  chartNote: string;
  chartData: MarketChartPoint[];
  sources: SourceRecord[];
  claims: ClaimRecord[];
  metrics: {
    sourcesRetrieved: number;
    claimsAnalysed: number;
    claimsVerified: number;
    needsReview: number;
    unsupported: number;
    verificationCoveragePct: number;
  };
}

export type ResearchRequestMode = 'auto' | 'local_kb' | 'live_gemini';

export const ResearchRequestSchema = z.object({
  topic: z
    .string()
    .trim()
    .min(12, 'Please enter a specific research topic (at least 12 characters).')
    .max(300, 'Research topic must be 300 characters or fewer.'),
  category: ResearchCategorySchema,
  geographicScope: z.string().trim().min(2).max(80),
  customRegion: z.string().trim().max(80).optional(),
  timePeriod: z.string().trim().min(2).max(80),
  customDateRange: z.string().trim().max(80).optional(),
  researchMode: z.enum(['auto', 'local_kb', 'live_gemini']).optional(),
});

export type ResearchRequestInput = z.infer<typeof ResearchRequestSchema>;

export interface ResearchErrorPayload {
  code:
    | 'VALIDATION_ERROR'
    | 'MISSING_API_KEY'
    | 'INVALID_API_KEY'
    | 'RATE_LIMITED'
    | 'REQUEST_BUDGET_EXCEEDED'
    | 'NO_SOURCES_FOUND'
    | 'NETWORK_ERROR'
    | 'PIPELINE_ERROR';
  message: string;
  retryable: boolean;
  stage?: PipelineStageId;
}

export type ResearchSSEEvent =
  | {
      type: 'stage';
      stages: PipelineStageState[];
      elapsedSeconds: number;
      sourcesCount: number;
    }
  | {
      type: 'complete';
      brief: ResearchBrief;
      stages: PipelineStageState[];
      elapsedSeconds: number;
    }
  | {
      type: 'error';
      error: ResearchErrorPayload;
      stages: PipelineStageState[];
      elapsedSeconds: number;
      partialBrief?: ResearchBrief;
    };

export type NavSection =
  | 'workspace'
  | 'briefs'
  | 'sources'
  | 'fact-checks'
  | 'evaluations'
  | 'settings'
  | 'help';

export const AppSettingsSchema = z.object({
  defaultCategory: ResearchCategorySchema,
  defaultGeography: GeographicScopeSchema,
  defaultTimePeriod: TimePeriodSchema,
  strictCitationMode: z.boolean(),
  showDemoBanner: z.boolean(),
  excludeUnsupportedFromBrief: z.boolean(),
  exportIncludeLimitations: z.boolean(),
});

export const AppSettingsPatchSchema = AppSettingsSchema.partial().strict();

export const EvaluationRunRequestSchema = z.object({
  mode: z.enum(['offline_fixture', 'live_gemini']).default('offline_fixture'),
});

export interface AppSettings {
  defaultCategory: ResearchCategory;
  defaultGeography: GeographicScope;
  defaultTimePeriod: TimePeriod;
  strictCitationMode: boolean;
  showDemoBanner: boolean;
  excludeUnsupportedFromBrief: boolean;
  exportIncludeLimitations: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'success' | 'warning' | 'error' | 'info';
  createdAt: string;
  read: boolean;
  briefId?: string;
}

export type EvalFailureMode =
  | 'correct_numerical_citation'
  | 'incorrect_numerical_claim'
  | 'missing_evidence'
  | 'conflicting_sources'
  | 'outdated_information'
  | 'ambiguous_geographic_scope'
  | 'incorrect_units'
  | 'forecast_as_fact'
  | 'invalid_url'
  | 'insufficient_evidence';

export interface EvaluationCase {
  id: string;
  name: string;
  category: EvalFailureMode;
  mode: 'offline_fixture' | 'live_compatible';
  promptTopic: string;
  requestedScope: string;
  requestedPeriod: string;
  claimText: string;
  claimNumericValue: number | null;
  claimUnit: string | null;
  claimGeography: string;
  claimPeriod: string;
  claimType: ClaimType;
  isAbstentionExpected: boolean;
  evidenceFixtures: Array<{
    sourceId: string;
    title: string;
    publisher: string;
    url: string;
    urlValid: boolean;
    publicationYear: number | null;
    excerpt: string;
    numericValue: number | null;
    unit: string | null;
    geography: string;
    period: string;
    isForecast: boolean;
  }>;
  expectedStatus: ClaimStatus;
  expectedCitationValid: boolean;
  expectedNumericalMatch: boolean;
}

export interface EvaluationCaseOutcome {
  caseId: string;
  name: string;
  category: EvalFailureMode;
  mode: 'offline_fixture' | 'live_compatible';
  expectedStatus: ClaimStatus;
  predictedStatus: ClaimStatus;
  passed: boolean;
  citationCovered: boolean;
  citationCorrect: boolean;
  numericalAccurate: boolean;
  urlValid: boolean;
  abstentionCorrect: boolean;
  reasoning: string;
}

export interface EvaluationMetricResult {
  key: string;
  label: string;
  valuePct: number;
  numerator: number;
  denominator: number;
  definition: string;
}

export interface EvaluationRunSummary {
  runId: string;
  mode: 'offline_fixture' | 'live_gemini';
  executedAt: string;
  durationMs: number;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  metrics: EvaluationMetricResult[];
  outcomes: EvaluationCaseOutcome[];
  limitations: string[];
}

// Phase 2: Local PDF Knowledge Base & Evidence Retrieval

export type KbExtractionStatus = 'completed' | 'partial' | 'failed';

export type KbPageWarning =
  | 'empty_or_scanned_page'
  | 'low_text_density'
  | 'garbled_or_ocr_artifacts'
  | 'potential_table_or_chart_layout'
  | 'page_extraction_error';

export interface KbDocumentRecord {
  docId: string;
  filename: string;
  sha256: string;
  title: string;
  publisher: string;
  publicationYear: number | null;
  reportEditionYear?: number | null;
  publicationDate: string; // explicit date or 'unknown'
  officialUrl: string; // verified URL or 'unknown'
  pageCount: number;
  usablePages: number;
  emptyPages: number;
  chunkCount: number;
  extractionStatus: KbExtractionStatus;
  warnings: string[];
  overlapNote?: string;
  ingestedAt: string;
}

export interface KbPageRecord {
  docId: string;
  pageNumber: number; // physical 1-based PDF page number
  pageLabel: string | null; // printed PDF page label if available
  charCount: number;
  isUsable: boolean;
  warnings: KbPageWarning[];
}

export interface KbChunkRecord {
  evidenceId: string;
  docId: string;
  pageNumber: number;
  pageLabel: string | null;
  chunkIndex: number;
  originalPassage: string;
  searchableText: string;
  hasNumeric: boolean;
  warnings: KbPageWarning[];
}

export interface KbSearchResult {
  evidenceId: string;
  docId: string;
  documentTitle: string;
  publisher: string;
  publicationYear: number | null;
  reportEditionYear?: number | null;
  publicationDate: string;
  officialUrl: string;
  pageNumber: number;
  pageLabel: string | null;
  originalPassage: string;
  retrievalScore: number; // lexical BM25/heuristic relevance score, NOT verification confidence
  matchedTerms: string[];
  hasNumeric: boolean;
  warnings: KbPageWarning[];
  overlapNote?: string;
}

export interface KbSearchResponse {
  query: string;
  expandedTerms: string[];
  topK: number;
  latencyMs: number;
  noEvidence: boolean;
  message: string;
  results: KbSearchResult[];
}

export const KbReindexRequestSchema = z
  .object({
    force: z.boolean().optional(),
  })
  .strict();

export const KbSearchQuerySchema = z.object({
  q: z.string().trim().min(1, 'Search query cannot be empty.').max(300),
  topK: z.coerce.number().int().min(1).max(25).default(5),
  publisher: z.string().trim().max(100).optional(),
  year: z.coerce.number().int().min(1990).max(2035).optional(),
  publicationYear: z.coerce.number().int().min(1990).max(2035).optional(),
  editionYear: z.coerce.number().int().min(1990).max(2035).optional(),
  reportingPeriodYear: z.coerce.number().int().min(1990).max(2035).optional(),
  geography: z.string().trim().max(80).optional(),
  numericOnly: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1'),
  docId: z.string().trim().max(64).optional(),
});
