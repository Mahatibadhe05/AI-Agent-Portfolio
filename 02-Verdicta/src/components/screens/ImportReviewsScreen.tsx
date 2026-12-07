import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Plus,
  ShieldCheck,
  Sparkles,
  Square,
  UploadCloud,
} from 'lucide-react';
import { generatePublicBenchmarkCsv } from '../../data/demoReviews';
import { CsvParseSummary, ReviewItem, VenueType } from '../../types/review';
import { BatchProgressUpdate } from '../../utils/aiPipeline';
import { classifySentiment, classifyThemes } from '../../utils/analytics';
import {
  normalizeReviewFingerprint,
  parseReviewsCsv,
  SAMPLE_CSV_CONTENT,
  slugifyVenueId,
} from '../../utils/csvParser';
import { redactPii } from '../../utils/piiRedactor';
import { generateGroundedResponse } from '../../utils/responseGenerator';

interface ImportReviewsScreenProps {
  existingReviews: ReviewItem[];
  hasDemoData: boolean;
  aiConfigured: boolean;
  isBatchRunning: boolean;
  batchProgress: BatchProgressUpdate | null;
  onCancelBatch: () => void;
  onImportReviews: (
    newReviews: ReviewItem[],
    replaceDemoData?: boolean,
    runLiveAiAfterImport?: boolean
  ) => void;
  onNavigateToAnalysis: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const ImportReviewsScreen: React.FC<ImportReviewsScreenProps> = ({
  existingReviews,
  hasDemoData,
  aiConfigured,
  isBatchRunning,
  batchProgress,
  onCancelBatch,
  onImportReviews,
  onNavigateToAnalysis,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [defaultIndustry, setDefaultIndustry] = useState<VenueType>('restaurant');
  const [replaceDemoData, setReplaceDemoData] = useState<boolean>(true);
  const [dragActive, setDragActive] = useState(false);
  const [fileName, setFileName] = useState<string>('');
  const [rawCsv, setRawCsv] = useState<string>('');
  const [datasetPermissionConfirmed, setDatasetPermissionConfirmed] = useState<boolean>(false);

  // Manual entry state (no fictional default property assigned)
  const [manualVenueName, setManualVenueName] = useState('');
  const [manualVenueType, setManualVenueType] = useState<VenueType>('restaurant');
  const [manualSource, setManualSource] = useState('Zomato');
  const [manualRating, setManualRating] = useState(5);
  const [manualText, setManualText] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const keptExistingReviews = useMemo(() => {
    if (hasDemoData && replaceDemoData) {
      return existingReviews.filter((r) => !r.isDemoData);
    }
    return existingReviews;
  }, [existingReviews, hasDemoData, replaceDemoData]);

  const existingFingerprints = useMemo(() => {
    const set = new Set<string>();
    for (const r of keptExistingReviews) {
      set.add(normalizeReviewFingerprint(r.text, r.venueName));
    }
    return set;
  }, [keptExistingReviews]);

  const existingReviewIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of keptExistingReviews) {
      if (r.originalReviewId) {
        set.add(r.originalReviewId.trim().toLowerCase());
      }
    }
    return set;
  }, [keptExistingReviews]);

  const parseSummary: CsvParseSummary | null = useMemo(() => {
    if (!rawCsv.trim()) return null;
    return parseReviewsCsv(rawCsv, {
      defaultVenueType: defaultIndustry,
      fileName,
      existingFingerprints,
      existingReviewIds,
    });
  }, [rawCsv, defaultIndustry, fileName, existingFingerprints, existingReviewIds]);

  const handleFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      onNotify('error', 'Please upload a valid .csv file.');
      return;
    }
    const content = await file.text();
    setFileName(file.name);
    setRawCsv(content);
    setDatasetPermissionConfirmed(false);
    onNotify('info', `Loaded ${file.name} into staging preview.`);
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'verdicta_zomato_sample.csv';
    link.click();
    URL.revokeObjectURL(url);
    onNotify('success', 'Downloaded Zomato-compatible sample CSV template.');
  };

  const handleLoadPublicBenchmark = () => {
    const csv = generatePublicBenchmarkCsv(105);
    setFileName('zomato_restaurant_reviews_105.csv');
    setRawCsv(csv);
    setDatasetPermissionConfirmed(false);
    onNotify('success', 'Loaded 105 Zomato-format restaurant reviews for batch validation.');
  };

  const handleAddManualReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (isBatchRunning) return;

    const cleanVenueName = manualVenueName.trim();
    const redaction = redactPii(manualText.trim(), {
      preserveTerms: cleanVenueName ? [cleanVenueName] : [],
    });
    const cleanText = redaction.sanitizedText;
    if (cleanText.length < 10) {
      setManualError('Please enter a customer review of at least 10 characters.');
      return;
    }

    const fingerprint = normalizeReviewFingerprint(cleanText, cleanVenueName);
    if (existingFingerprints.has(fingerprint)) {
      setManualError('This review already exists in the active dataset (duplicate detected).');
      return;
    }

    setManualError(null);
    const sentiment = classifySentiment(cleanText, manualRating);
    const themes = classifyThemes(cleanText, manualVenueType);
    const tone = manualRating <= 2 ? 'Empathetic' : manualRating >= 4 ? 'Friendly' : 'Professional';
    const localDraft = generateGroundedResponse({
      text: cleanText,
      rating: manualRating,
      sentiment,
      themes,
      tone,
      venueType: manualVenueType,
    });

    const newItem: ReviewItem = {
      id: `REV-${Date.now()}`,
      venueId: slugifyVenueId(cleanVenueName),
      venueName: cleanVenueName,
      venueType: manualVenueType,
      source: manualSource,
      reviewerLabel: 'Anonymous Guest',
      rating: manualRating,
      date: '',
      text: cleanText,
      sentiment,
      themes,
      aiResponse: aiConfigured ? '' : localDraft,
      tone,
      approvalStatus: 'pending',
      piiRedactedCount: redaction.redactedCount,
      isDemoData: false,
      aiStatus: aiConfigured ? 'pending_ai' : 'local_rules',
    };

    onImportReviews([newItem], false, aiConfigured);
    setManualText('');
    setManualVenueName('');
    onNotify(
      'info',
      aiConfigured
        ? 'Review added — running live Gemini AI analysis...'
        : 'Review analysed using Local Rule-Based fallback and added to Approval Queue.'
    );
  };

  const buildStagedReviewItems = (mode: 'live_ai' | 'local_rules'): ReviewItem[] => {
    if (!parseSummary) return [];
    const validRows = parseSummary.rows.filter((r) => r.isValid);
    const stamp = Date.now();

    return validRows.map((row, idx) => {
      const rating = row.rating ?? 3;
      const sentiment = classifySentiment(row.text, rating);
      const themes = classifyThemes(row.text, row.venueType);
      const tone = rating <= 2 ? 'Empathetic' : rating >= 4 ? 'Friendly' : 'Professional';
      const localDraft = generateGroundedResponse({
        text: row.text,
        rating,
        sentiment,
        themes,
        tone,
        venueType: row.venueType,
      });

      const preservedId = row.originalReviewId
        ? `${row.originalReviewId}`
        : `IMP-${stamp}-${idx}`;

      return {
        id: `${preservedId}__${idx}`,
        originalReviewId: row.originalReviewId,
        sourceRow: row.sourceRow,
        venueId: slugifyVenueId(row.venueName),
        venueName: row.venueName,
        venueType: row.venueType,
        source: row.source,
        sourceRef: row.sourceRef,
        reviewerLabel: row.reviewerLabel,
        rating,
        date: row.date,
        text: row.text,
        sentiment,
        themes,
        aiResponse: mode === 'local_rules' ? localDraft : '',
        tone,
        approvalStatus: 'pending',
        piiRedactedCount: row.piiRedactedCount,
        isDemoData: false,
        aiStatus: mode === 'local_rules' ? 'local_rules' : 'pending_ai',
      };
    });
  };

  const handleStartAnalysis = (mode: 'live_ai' | 'local_rules') => {
    if (isBatchRunning) return;
    if (!parseSummary || parseSummary.validCount === 0) {
      onNotify('error', 'Load or upload a dataset with at least one valid review first.');
      return;
    }

    if (mode === 'live_ai' && !aiConfigured) {
      onNotify(
        'error',
        'Live Gemini API key is not configured on the server. Choose Local Rule-Based Analysis if you want an offline pass.'
      );
      return;
    }

    if (mode === 'live_ai' && !datasetPermissionConfirmed) {
      onNotify(
        'error',
        'Please confirm dataset reuse permissions and review the privacy screening summary before starting live Gemini analysis.'
      );
      return;
    }

    const imported = buildStagedReviewItems(mode);
    const shouldReplace = hasDemoData && replaceDemoData;

    setRawCsv('');
    setFileName('');
    setDatasetPermissionConfirmed(false);

    if (mode === 'live_ai') {
      onNotify(
        'info',
        `Imported ${imported.length} reviews. Starting sequential Gemini AI batch processing (10 reviews per batch)...`
      );
      onImportReviews(imported, shouldReplace, true);
    } else {
      onImportReviews(imported, shouldReplace, false);
      onNotify(
        'info',
        `Imported ${imported.length} reviews using Local Rule-Based Analysis (not Live Gemini AI).`
      );
      onNavigateToAnalysis();
    }
  };

  const progressPct =
    batchProgress && batchProgress.totalTargetReviews > 0
      ? Math.round((batchProgress.processedReviews / batchProgress.totalTargetReviews) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#184D38]">Import Reviews</h1>
          <p className="text-sm text-[#52695E] mt-1">
            Upload Zomato or hospitality review CSVs (100+ reviews supported) with automatic column mapping, PII redaction, duplicate checks, and batched Gemini AI processing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadSample}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#CFE0D5] bg-white hover:bg-[#F4F8F5] text-sm font-semibold text-[#184D38] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#237A43]"
          >
            <Download className="w-4 h-4 text-[#237A43]" />
            <span>Download Sample CSV</span>
          </button>

          <button
            type="button"
            onClick={handleLoadPublicBenchmark}
            disabled={isBatchRunning}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EAF4ED] hover:bg-[#DDECE2] disabled:opacity-60 text-sm font-semibold text-[#184D38] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#237A43]"
          >
            <Database className="w-4 h-4 text-[#237A43]" />
            <span>Load 105 Zomato Reviews</span>
          </button>
        </div>
      </div>

      {/* Live Batch Progress Banner (persists cleanly while running on this screen) */}
      {isBatchRunning && batchProgress && (
        <section
          aria-live="polite"
          className="rounded-2xl bg-[#EFF7F1] border border-[#CFE3D5] p-5 space-y-3 shadow-[0_2px_10px_rgba(24,77,56,0.04)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-[#184D38]">{batchProgress.statusText}</p>
              <p className="text-xs text-[#42574D] tabular-nums">
                {batchProgress.processedReviews} of {batchProgress.totalTargetReviews} reviews
                processed ({batchProgress.succeededReviews} succeeded,{' '}
                {batchProgress.failedReviews} failed) · Batch {batchProgress.currentBatchNumber} of{' '}
                {batchProgress.totalBatches} · Requests used: {batchProgress.requestsUsed} (5 RPM pacing)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancelBatch}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5B8B8] bg-white hover:bg-[#FDECEC] text-xs font-semibold text-[#9B2C2C] transition-colors"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Cancel Analysis</span>
              </button>
              <button
                type="button"
                onClick={onNavigateToAnalysis}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#237A43] hover:bg-[#184D38] text-xs font-semibold text-white transition-colors"
              >
                <span>Open AI Analysis</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="w-full h-2.5 rounded-full bg-[#DCECE1] overflow-hidden">
            <div
              className="h-full bg-[#237A43] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </section>
      )}

      {!aiConfigured && (
        <div className="rounded-xl bg-[#FEF6DF] border border-[#F3E2B3] px-4 py-3 text-xs text-[#975A16] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>Live Gemini AI Not Configured:</strong> Server reported no active{' '}
            <code>GEMINI_API_KEY</code>. You can still import reviews using the explicit{' '}
            <strong>Local Rule-Based Analysis</strong> fallback option, which is labelled separately from Live Gemini AI.
          </span>
        </div>
      )}

      {/* Main Split: CSV Dropzone + Manual Entry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: CSV Upload & Paste */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E2ECE5] p-6 space-y-5 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#184D38]">CSV Dataset Upload</h2>
            <div className="flex items-center gap-2">
              <label
                htmlFor="import-industry-select"
                className="text-xs font-semibold text-[#52695E]"
              >
                Default Industry:
              </label>
              <select
                id="import-industry-select"
                value={defaultIndustry}
                onChange={(e) => setDefaultIndustry(e.target.value as VenueType)}
                className="rounded-lg border border-[#CFE0D5] bg-[#F8FBF9] px-3 py-1.5 text-xs font-semibold text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
              >
                <option value="restaurant">Restaurant (Zomato / Dining)</option>
                <option value="hotel">Hotel &amp; Lodging</option>
              </select>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFile(file);
            }}
            className={`rounded-2xl border-2 border-dashed p-7 text-center transition-colors ${
              dragActive
                ? 'border-[#237A43] bg-[#EAF4ED]'
                : 'border-[#CFE0D5] bg-[#F8FBF9] hover:border-[#237A43]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
            <div className="w-12 h-12 rounded-xl bg-[#DDECE2] text-[#237A43] flex items-center justify-center mx-auto mb-3">
              <UploadCloud className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-[#184D38]">
              {fileName
                ? `Loaded: ${fileName}`
                : 'Drag and drop your Zomato or hospitality CSV here'}
            </p>
            <p className="text-xs text-[#52695E] mt-1">
              Auto-maps common columns (Restaurant, Review, Rating, Time, review_id). Reviewer names &amp; PII are stripped automatically.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 px-4 py-2 rounded-xl bg-white border border-[#CFE0D5] hover:border-[#237A43] text-xs font-semibold text-[#184D38] transition-colors"
            >
              Browse CSV File
            </button>
          </div>

          <div>
            <label
              htmlFor="csv-paste-area"
              className="block text-xs font-semibold text-[#42574D] mb-1.5"
            >
              Or paste raw CSV rows directly
            </label>
            <textarea
              id="csv-paste-area"
              rows={4}
              value={rawCsv}
              onChange={(e) => {
                setRawCsv(e.target.value);
                setDatasetPermissionConfirmed(false);
              }}
              placeholder="Restaurant,Reviewer,Review,Rating,Metadata,Time,Pictures"
              className="w-full rounded-xl border border-[#CFE0D5] bg-[#F8FBF9] px-3.5 py-2.5 text-xs font-mono-tabular text-[#25332D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#237A43]"
            />
          </div>
        </div>

        {/* Right: Manual Review Input */}
        <div className="lg:col-span-5 rounded-2xl bg-white border border-[#E2ECE5] p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)]">
          <h2 className="text-base font-bold text-[#184D38]">Manual Review Entry</h2>
          <p className="text-xs text-[#52695E] mt-0.5 mb-4">
            Add a single guest review without collecting personal reviewer identifiers.
          </p>

          <form onSubmit={handleAddManualReview} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="manual-venue-name"
                  className="block text-xs font-semibold text-[#42574D] mb-1"
                >
                  Restaurant / Property (optional)
                </label>
                <input
                  id="manual-venue-name"
                  type="text"
                  value={manualVenueName}
                  onChange={(e) => setManualVenueName(e.target.value)}
                  placeholder="e.g. Beyond Flavours"
                  className="w-full rounded-xl border border-[#CFE0D5] px-3 py-2 text-sm text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-industry"
                  className="block text-xs font-semibold text-[#42574D] mb-1"
                >
                  Industry Type
                </label>
                <select
                  id="manual-industry"
                  value={manualVenueType}
                  onChange={(e) => setManualVenueType(e.target.value as VenueType)}
                  className="w-full rounded-xl border border-[#CFE0D5] bg-white px-3 py-2 text-sm text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
                >
                  <option value="restaurant">Restaurant</option>
                  <option value="hotel">Hotel</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="manual-source"
                  className="block text-xs font-semibold text-[#42574D] mb-1"
                >
                  Review Source
                </label>
                <select
                  id="manual-source"
                  value={manualSource}
                  onChange={(e) => setManualSource(e.target.value)}
                  className="w-full rounded-xl border border-[#CFE0D5] bg-white px-3 py-2 text-sm text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
                >
                  <option value="Zomato">Zomato</option>
                  <option value="Google Reviews">Google Reviews</option>
                  <option value="TripAdvisor">TripAdvisor</option>
                  <option value="OpenTable">OpenTable</option>
                  <option value="Direct Survey">Direct Survey</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="manual-rating"
                  className="block text-xs font-semibold text-[#42574D] mb-1"
                >
                  Star Rating
                </label>
                <select
                  id="manual-rating"
                  value={manualRating}
                  onChange={(e) => setManualRating(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#CFE0D5] bg-white px-3 py-2 text-sm text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
                >
                  <option value={5}>5 Stars — Excellent</option>
                  <option value={4}>4 Stars — Good</option>
                  <option value={3}>3 Stars — Mixed / Average</option>
                  <option value={2}>2 Stars — Below Expectations</option>
                  <option value={1}>1 Star — Poor</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="manual-text"
                className="block text-xs font-semibold text-[#42574D] mb-1"
              >
                Customer Feedback Text
              </label>
              <textarea
                id="manual-text"
                rows={4}
                value={manualText}
                onChange={(e) => {
                  setManualText(e.target.value);
                  if (manualError) setManualError(null);
                }}
                placeholder="Write or paste the guest feedback here..."
                className="w-full rounded-xl border border-[#CFE0D5] px-3 py-2 text-sm text-[#25332D] focus:outline-none focus:ring-2 focus:ring-[#237A43]"
              />
              {manualError && (
                <p className="mt-1.5 text-xs font-semibold text-[#C83E3E]" role="alert">
                  {manualError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isBatchRunning}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#237A43] hover:bg-[#184D38] disabled:bg-[#B8CEC0] text-white text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#237A43]"
            >
              <Plus className="w-4 h-4" />
              <span>
                {aiConfigured ? 'Analyse with Gemini & Add' : 'Analyse (Local Rules) & Add'}
              </span>
            </button>
          </form>
        </div>
      </div>

      {/* Dataset Validation Summary & Preview Table */}
      <section className="rounded-2xl bg-white border border-[#E2ECE5] p-6 shadow-[0_2px_10px_rgba(24,77,56,0.03)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#237A43]" />
            <div>
              <h2 className="text-base font-bold text-[#184D38]">Dataset Preview &amp; Validation</h2>
              {parseSummary && (
                <p className="text-xs text-[#52695E]">
                  {parseSummary.detectedZomatoFormat
                    ? 'Zomato Restaurant schema detected · Industry locked to Restaurant'
                    : `Mapped CSV schema · Default industry: ${
                        defaultIndustry === 'restaurant' ? 'Restaurant' : 'Hotel'
                      }`}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {hasDemoData && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#25332D] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={replaceDemoData}
                  onChange={(e) => setReplaceDemoData(e.target.checked)}
                  className="w-4 h-4 rounded border-[#CFE0D5] accent-[#237A43]"
                />
                <span>Replace existing demonstration data</span>
              </label>
            )}

            <button
              type="button"
              disabled={!parseSummary || parseSummary.validCount === 0 || isBatchRunning}
              onClick={() => handleStartAnalysis('local_rules')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#CFE0D5] bg-white hover:bg-[#F4F8F5] disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold text-[#184D38] transition-colors whitespace-nowrap"
            >
              <span>Use Local Rule-Based Analysis</span>
            </button>

            <button
              type="button"
              disabled={
                !parseSummary ||
                parseSummary.validCount === 0 ||
                isBatchRunning ||
                !aiConfigured ||
                !datasetPermissionConfirmed
              }
              onClick={() => handleStartAnalysis('live_ai')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#237A43] hover:bg-[#184D38] disabled:bg-[#B8CEC0] disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {isBatchRunning
                  ? 'Batch Analysis Running...'
                  : parseSummary && parseSummary.validCount > 0
                  ? `Start Live Gemini Analysis (${parseSummary.validCount})`
                  : 'Start Live Gemini Analysis'}
              </span>
            </button>
          </div>
        </div>

        {!parseSummary ? (
          <div className="py-10 text-center rounded-xl bg-[#F8FBF9] border border-[#EAF1EC]">
            <p className="text-sm font-semibold text-[#25332D]">No CSV staged yet</p>
            <p className="text-xs text-[#52695E] mt-1">
              Upload a Zomato or hospitality CSV file, paste rows above, or click “Load 105 Zomato Reviews” to preview schema mapping and validation checks.
            </p>
          </div>
        ) : (
          <>
            {/* Validation Counts Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-[#F8FBF9] border border-[#E2ECE5] p-3">
                <p className="text-xs text-[#52695E] font-medium">Total Rows</p>
                <p className="text-xl font-bold text-[#184D38] tabular-nums">
                  {parseSummary.totalRows}
                </p>
              </div>
              <div className="rounded-xl bg-[#EFF7F1] border border-[#CFE3D5] p-3">
                <p className="text-xs text-[#184D38] font-medium">Valid Ready</p>
                <p className="text-xl font-bold text-[#237A43] tabular-nums">
                  {parseSummary.validCount}
                </p>
              </div>
              <div className="rounded-xl bg-[#FEF6DF] border border-[#F3E2B3] p-3">
                <p className="text-xs text-[#975A16] font-medium">Duplicates Skipped</p>
                <p className="text-xl font-bold text-[#975A16] tabular-nums">
                  {parseSummary.duplicateCount}
                </p>
              </div>
              <div className="rounded-xl bg-[#FDECEC] border border-[#F5C6C6] p-3">
                <p className="text-xs text-[#9B2C2C] font-medium">Invalid / Missing</p>
                <p className="text-xl font-bold text-[#C83E3E] tabular-nums">
                  {parseSummary.missingDataCount}
                </p>
              </div>
            </div>

            {/* Schema Mapping & Privacy Screening Summary */}
            <div className="rounded-xl bg-[#F4F8F5] border border-[#DCE8E0] p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-bold text-[#184D38] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#237A43]" />
                    <span>Privacy Screening Summary &amp; Column Mapping</span>
                  </p>
                  <p className="text-[#42574D]">
                    <span className="font-semibold">Mapped:</span>{' '}
                    {parseSummary.columnMappings
                      .filter((m) => m.status === 'mapped')
                      .map((m) => `${m.csvHeader} → ${m.mappedField}`)
                      .join(' · ') || 'Positional CSV fallback'}
                  </p>
                  {parseSummary.strippedIdentifierColumns.length > 0 && (
                    <p className="text-[#52695E]">
                      <span className="font-semibold">Stripped reviewer/PII columns:</span>{' '}
                      {parseSummary.strippedIdentifierColumns.join(', ')}
                    </p>
                  )}
                </div>

                <div className="text-right tabular-nums">
                  <p className="text-[#184D38] font-bold">
                    {parseSummary.totalPiiRedacted} item(s) redacted across{' '}
                    {parseSummary.rowsWithPrivacyFlags} row(s)
                  </p>
                  <p className="text-[11px] text-[#52695E]">
                    Applied before preview, storage, and Gemini transmission
                  </p>
                </div>
              </div>

              {/* Category Breakdown */}
              <div className="flex flex-wrap gap-2 pt-1">
                {[
                  { key: 'staff_name', label: 'Staff Names [STAFF NAME]' },
                  { key: 'person_name', label: 'Person Names [PERSON NAME]' },
                  { key: 'url', label: 'URLs / Blogs' },
                  { key: 'email', label: 'Emails' },
                  { key: 'phone', label: 'Phones' },
                  { key: 'handle', label: 'Handles' },
                  { key: 'sensitive_health', label: 'Health Details' },
                  { key: 'financial_or_id', label: 'IDs / Payment' },
                ].map((cat) => {
                  const val = parseSummary.privacyCategoryCounts[cat.key] ?? 0;
                  return (
                    <span
                      key={cat.key}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold tabular-nums ${
                        val > 0
                          ? 'bg-white border-[#B8DEC5] text-[#184D38]'
                          : 'bg-[#F8FBF9] border-[#E2ECE5] text-[#6B8075]'
                      }`}
                    >
                      <span>{cat.label}:</span>
                      <span>{val}</span>
                    </span>
                  );
                })}
              </div>

              <p className="text-[11px] text-[#52695E] pt-1 border-t border-[#DCE8E0]">
                Note: Automated pattern-based screening reduces identifiable information before preview, persistence, and AI calls, but does not guarantee complete anonymisation. Inspect the sanitised preview below before submitting to Gemini.
              </p>
            </div>

            {/* Required Dataset Reuse & Privacy Confirmation Gate for Live AI */}
            {aiConfigured && parseSummary.validCount > 0 && (
              <div className="rounded-xl bg-[#FFFDF7] border border-[#F0E3B8] p-3.5 space-y-2 text-xs text-[#7C4A0E]">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={datasetPermissionConfirmed}
                    onChange={(e) => setDatasetPermissionConfirmed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-[#D8C58E] accent-[#237A43] shrink-0"
                  />
                  <span>
                    <strong>Required before Live Gemini Analysis:</strong> I confirm I have permission to reuse and process this dataset, and I have reviewed the automated privacy screening preview (understanding that automated redaction does not guarantee complete anonymisation).
                  </span>
                </label>
                <p className="text-[11px] opacity-90 pl-6">
                  Quota pacing: Sequential batches of 10 ({Math.ceil(parseSummary.validCount / 10)} batch request{Math.ceil(parseSummary.validCount / 10) === 1 ? '' : 's'} + 1 summary synthesis) with ~12.5s request pacing for 5 RPM compliance and bounded retries under 20 RPD. Remaining provider quota cannot be known ahead of time.
                </p>
              </div>
            )}

            {/* Preview Table */}
            <div className="overflow-x-auto rounded-xl border border-[#E2ECE5]">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F4F8F5] text-xs font-bold text-[#42574D] border-b border-[#E2ECE5]">
                    <th className="py-2.5 px-3">Source Row</th>
                    <th className="py-2.5 px-3">Restaurant / Property</th>
                    <th className="py-2.5 px-3">Source &amp; ID</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Rating</th>
                    <th className="py-2.5 px-3">Review Text (Sanitised)</th>
                    <th className="py-2.5 px-3">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF4F0]">
                  {parseSummary.rows.slice(0, 50).map((row) => (
                    <tr key={row.rowNumber} className="hover:bg-[#F9FCFA]">
                      <td className="py-2.5 px-3 text-xs font-mono-tabular text-[#5A7266] whitespace-nowrap">
                        {row.sourceRow}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-semibold text-[#25332D] whitespace-nowrap">
                        {row.venueName || (
                          <span className="font-normal italic text-[#6B8075]">Not provided</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#52695E] whitespace-nowrap">
                        {row.source}
                        {row.originalReviewId ? ` · ${row.originalReviewId}` : ''}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#52695E] whitespace-nowrap">
                        {row.date || <span className="italic text-[#6B8075]">Not provided</span>}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-bold text-[#184D38] tabular-nums whitespace-nowrap">
                        {row.rating !== null ? `${row.rating}/5` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#25332D] max-w-md truncate">
                        {row.text || <span className="italic text-[#C83E3E]">Empty text</span>}
                      </td>
                      <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                        {row.isValid ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#237A43]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Valid
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#C83E3E]">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {row.issues[0]}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {parseSummary.totalRows > 50 && (
              <p className="text-xs text-[#52695E]">
                Showing first 50 of {parseSummary.totalRows} staged rows. All{' '}
                {parseSummary.validCount} valid rows will be processed in sequential batches of 10.
              </p>
            )}
          </>
        )}
      </section>
    </div>
  );
};
