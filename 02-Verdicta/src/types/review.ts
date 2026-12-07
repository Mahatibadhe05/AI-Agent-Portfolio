export type PageId =
  | 'dashboard'
  | 'import'
  | 'analysis'
  | 'themes'
  | 'studio'
  | 'queue'
  | 'evaluation';

export type VenueType = 'restaurant' | 'hotel';

export type Sentiment = 'Positive' | 'Negative' | 'Neutral';

export type ResponseTone = 'Professional' | 'Friendly' | 'Empathetic';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export type AIProcessingStatus =
  | 'live_ai'
  | 'local_rules'
  | 'pending_ai'
  | 'failed_ai';

export type HospitalityTheme =
  | 'Food Quality'
  | 'Staff & Service'
  | 'Cleanliness & Hygiene'
  | 'Ambience'
  | 'Pricing & Value for Money'
  | 'Waiting Time'
  | 'Room Quality & Amenities';

export interface VenueOption {
  id: string;
  name: string;
  type: VenueType;
  location: string;
}

export interface ReviewItem {
  id: string;
  originalReviewId?: string;
  sourceRow?: string | number;
  venueId: string;
  venueName: string;
  venueType: VenueType;
  source: string;
  sourceRef?: string;
  reviewerLabel: string;
  rating: number;
  date: string;
  text: string;
  sentiment: Sentiment;
  themes: HospitalityTheme[];
  aiResponse: string;
  editedResponse?: string;
  tone: ResponseTone;
  approvalStatus: ApprovalStatus;
  rejectionReason?: string;
  approvedAt?: string;
  wasEditedBeforeApproval?: boolean;
  piiRedactedCount?: number;
  isDemoData: boolean;
  aiStatus?: AIProcessingStatus;
  aiError?: string;
  aiModel?: string;
  aiProcessedAt?: string;
}

export interface ParsedCsvRow {
  rowNumber: number;
  sourceRow: string | number;
  originalReviewId?: string;
  venueName: string;
  venueType: VenueType;
  source: string;
  sourceRef?: string;
  reviewerLabel: string;
  rating: number | null;
  date: string;
  text: string;
  piiRedactedCount: number;
  privacyCategories: string[];
  issues: string[];
  isDuplicate: boolean;
  isValid: boolean;
}

export interface ColumnMappingEntry {
  csvHeader: string;
  mappedField: string;
  status: 'mapped' | 'stripped_pii';
}

export interface CsvParseSummary {
  rows: ParsedCsvRow[];
  totalRows: number;
  validCount: number;
  duplicateCount: number;
  missingDataCount: number;
  totalPiiRedacted: number;
  rowsWithPrivacyFlags: number;
  privacyCategoryCounts: Record<string, number>;
  detectedZomatoFormat: boolean;
  columnMappings: ColumnMappingEntry[];
  strippedIdentifierColumns: string[];
}

export interface ThemeBreakdown {
  theme: HospitalityTheme;
  count: number;
  percentage: number;
  positive: number;
  negative: number;
  neutral: number;
  avgRating: number;
  summary: string;
}

export interface BatchSummaryRecord {
  batchIndex: number;
  batchNumber: number;
  reviewIds: string[];
  failedReviewIds?: string[];
  succeededCount?: number;
  status: 'pending' | 'running' | 'completed' | 'partial' | 'failed' | 'cancelled';
  executiveSummary?: string;
  positiveHighlights?: string[];
  negativeHighlights?: string[];
  recommendations?: string[];
  error?: string;
  errorCode?: string;
  retryable?: boolean;
  attempts: number;
}

export interface BatchCompletionSummary {
  outcome: 'completed' | 'partial' | 'failed' | 'cancelled';
  totalTargetReviews: number;
  succeededReviews: number;
  localRulesReviews?: number;
  totalProcessedReviews?: number;
  failedReviews: number;
  pendingReviews: number;
  completedBatches: number;
  failedBatches: number;
  historicalFailedReviews?: number;
  historicalFailedBatches?: number;
  synthesisFailed?: boolean;
  synthesisError?: string;
  totalBatches: number;
  requestsUsed: number;
  message: string;
  timestamp: string;
}

export interface DatasetNumericalStats {
  totalReviews: number;
  avgRating: number;
  positiveCount: number;
  negativeCount: number;
  neutralCount: number;
  positivePct: number;
  negativePct: number;
  neutralPct: number;
}

export interface AnalysisCoverage {
  totalReviews: number;
  liveProcessedCount: number;
  localRulesCount: number;
  pendingCount: number;
  failedCount: number;
  completedBatches: number;
  partialBatches?: number;
  failedBatches: number;
  totalBatches: number;
  isComplete: boolean;
}

export type EvaluationMode = 'rule_based_benchmark' | 'live_ai_evaluation';

export type ManualCheckValue = 'pass' | 'fail' | 'unset';

export interface LiveEvalManualAssessment {
  relevance: ManualCheckValue;
  politeness: ManualCheckValue;
  factualGrounding: ManualCheckValue;
  noUnauthorisedPromises: ManualCheckValue;
  notes?: string;
}

export interface LiveEvalAnnotation {
  reviewId: string;
  expectedSentiment: Sentiment | null;
  expectedThemes: HospitalityTheme[];
  locked: boolean;
  lockedAt?: string;
  manualAssessment: LiveEvalManualAssessment;
}

export interface PersistedLiveEvaluationState {
  sampleReviewIds: string[];
  annotations: Record<string, LiveEvalAnnotation>;
  updatedAt: string;
}

export interface AIAnalysisSummary {
  executiveSummary: string;
  positiveHighlights: string[];
  negativeHighlights: string[];
  complaints: Array<{ label: string; count: number; theme: HospitalityTheme }>;
  strengths: Array<{ label: string; count: number; theme: HospitalityTheme }>;
  recommendations: Array<{
    title: string;
    detail: string;
    priority: 'High' | 'Medium';
    theme: HospitalityTheme;
  }>;
  sourceMode: 'demo' | 'live' | 'partial_live' | 'local_fallback';
  synthesisStatus?: 'live' | 'failed' | 'not_run';
  scopeLabel?: string;
  liveAiStats?: DatasetNumericalStats;
  fullDatasetStats?: DatasetNumericalStats;
  coverage?: AnalysisCoverage;
  batchSummaries?: BatchSummaryRecord[];
  lastError?: string;
  updatedAt?: string;
}
