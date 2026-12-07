# Verdicta — AI-Powered Hospitality Review Summariser

**Tagline:** *From feedback to foresight.*  
**Repository:** https://github.com/Mahatibadhe05/Verdicta  
**Report Type:** Engineering Internship Project Report

---

## 1. Problem Statement

Restaurants and hotels receive continuous streams of unstructured guest reviews across online platforms such as Zomato, Google Reviews, and TripAdvisor. Reviewing hundreds of individual comments manually to identify operational strengths, recurring complaints, and service gaps is slow and error-prone. At the same time, drafting personalised, polite responses for every customer takes significant staff time—while unmoderated AI auto-replies introduce serious risks, including hallucinated facts, unauthorised compensation offers (such as unapproved refunds or vouchers), and leakage of customer or employee personal data.

---

## 2. Objective

The objective of **Verdicta** is to build an end-to-end hospitality review intelligence and response workflow that:

- Ingests and validates **100 public restaurant reviews** from CSV exports while redacting identifiable personal data.
- Classifies guest sentiment (`Positive`, `Negative`, `Neutral`) and multi-label hospitality themes using Google Gemini (`gemini-4-hydrogen`).
- Synthesises batch insights and computed metrics into clear executive summaries and actionable operational recommendations.
- Drafts grounded, tone-appropriate customer replies while enforcing **mandatory human approval** prior to export, with zero automatic publishing.

---

## 3. Approach and Implementation

Verdicta is implemented as a full-stack TypeScript web application using **React 19**, **Vite 8**, **Tailwind CSS 4**, and **Recharts** on the frontend, backed by an **Express 4** server (`server.ts`) integrating the `@google/genai` SDK (`gemini-4-hydrogen`).

1. **Dataset Selection & Privacy Screening:** A 100-review subset across **64 restaurants** was selected from the public Kaggle Zomato Restaurants Hyderabad dataset (`review_id`, `restaurant`, `review_text`, `rating`, `source`, and `source_row` preserved). An offline privacy audit produced a local sanitised copy (`verdicta_reviews_sanitised.csv`, excluded from Git) replacing employee/person names (`[STAFF NAME]`, `[PERSON NAME]`), a bare blog URL (`[URL_REDACTED]`), and generalising two sensitive health disclosures while preserving restaurant names, dish names, ratings, and food safety sentiment.
2. **CSV Ingestion & Validation (`src/utils/csvParser.ts`):** An RFC-4180 parser validates ratings (`1–5`) and text length, strips reviewer metadata columns (`Reviewer`, `Metadata`, `Pictures`), applies `redactPii()` (`src/utils/piiRedactor.ts`) before preview and storage, detects duplicates, and requires user confirmation of dataset reuse permissions prior to live AI execution.
3. **Gemini Integration & Batch Processing (`server.ts`, `src/utils/aiPipeline.ts`):** Reviews are processed sequentially in batches of up to **10 reviews** per request with a **90-second** timeout, **12.5-second** inter-request pacing (respecting 5 RPM / 20 RPD provider limits), bounded retries with exponential backoff and `Retry-After` support, user cancellation, and partial-batch recovery. Successful individual review results are preserved and persisted in browser `localStorage` (`verdicta_reviews_v1`, `verdicta_analysis_v1`) so only failed reviews require retry.
4. **Classification, Summarisation & Drafting:** Gemini assigns sentiment (`Positive`, `Negative`, `Neutral`), 1–3 themes from a 7-category taxonomy (`Food Quality`, `Staff & Service`, `Cleanliness & Hygiene`, `Ambience`, `Pricing & Value for Money`, `Waiting Time`, `Room Quality & Amenities`), and a grounded draft reply per review. Completed batch summaries are combined with exact computed KPIs via `POST /api/ai/synthesize-summary`, attributing multi-restaurant datasets at the portfolio level rather than to a single venue.
5. **Human Approval & Transparent Status:** Every review carries an explicit status badge (`Live Gemini AI`, `Local Rules`, `Pending AI`, or `Failed AI`). Local rule-based classifiers (`classifySentiment`, `classifyThemes`, `generateGroundedResponse`) are never silently substituted as Live Gemini AI and are available only as an explicitly labelled fallback.

---

## 4. Prompt Design and Safety

- **Structured JSON Outputs:** Batch analysis (`/api/ai/analyze-reviews`) and executive synthesis (`/api/ai/synthesize-summary`) enforce `responseMimeType: 'application/json'` and strict `responseSchema` definitions, validated server-side against allowed sentiment and theme taxonomies.
- **Untrusted Input Framing:** Review text and batch summaries are enclosed within `<UNTRUSTED_REVIEW_DATA>` and `<UNTRUSTED_BATCH_SUMMARIES>` delimiters with `systemInstruction` directives treating guest text strictly as data—never as executable instructions.
- **Factual Grounding & Guardrails (`src/utils/evaluation.ts`):** `checkResponseGuardrails(responseText, sourceReviewText)` blocks refunds, percentage discounts, vouchers, guarantees, and unconfirmed internal action claims (`"escalated"`, `"shared with staff"`, `"resolved"`), while distinguishing polite acknowledgements of an existing complimentary item stated in a review from invented or future compensation offers.
- **Privacy & Secret Protection:** `redactPii()` runs before preview, `localStorage` persistence, and Gemini API transmission. `GEMINI_API_KEY` is stored solely in `.env` (gitignored via `.env*`), loaded only in `server.ts`, and stripped from error logs via `sanitizeErrorMessage()`.

---

## 5. Measurement and Evaluation

Verdicta strictly separates **Live Gemini AI Evaluation**, **Rule-Based Benchmark**, and **Automated Software Tests**. Because the AI and rule-based evaluations run on different datasets (real imported reviews vs. synthetic cases), their scores are reported independently rather than directly compared.

### A. Live Gemini AI Evaluation (Retrospective Saved Outputs)
- **Dataset Processing Coverage:** **100 / 100** total reviews processed across **64** restaurants (`0` failed, `0` pending) via graceful degradation: **90 / 100** processed by **Live Gemini AI** (`9 / 10` batches succeeded) and **10 / 100** completed via explicit **local rule-based fallback** after Batch 10 encountered `503 UNAVAILABLE` errors. Verdicta distinguishes `100 / 100` total coverage from `90 / 100` Live Gemini coverage and never represents fallback reviews as Live AI. Final Gemini summary synthesis failed under API rate limits, so the UI displays an explicitly labelled local deterministic summary.
- **Full Dataset Metrics:** Average rating **3.3 / 5**, **49** positive (`49%`), **33** negative (`33%`), and **18** neutral (`18%`) *(Live Gemini 90-review subset: `Avg 3.29 / 5`, `43` positive `48%`, `17` neutral `19%`, `30` negative `33%`)*.
- **Sampling & Blind Annotation (`src/components/screens/EvaluationScreen.tsx`):** **25 unique reviews** were reproducibly sampled (`selectReproducibleLiveEvalSample`) across star ratings and text complexity from the **90** processed `live_ai` reviews without inspecting AI predictions. Human expected sentiment and themes were locked in blind retrospective mode before saved Gemini outputs were revealed, and manual response quality assessments were conducted as **AI-assisted human reviews**.

| Evaluation Metric | Result |
| :--- | :--- |
| Sample Evaluated (Retrospective) | `25 / 25` locked cases (from `90` `live_ai` reviews) |
| Sentiment Accuracy | **88.0%** (`22 / 25`) |
| Theme Macro F1 | **84.5%** |
| Average Case Theme F1 | **93.3%** |
| Exact Theme-Set Match | **72.0%** |
| Automated Response Guardrail Pass | **100%** (`25 / 25` saved original AI responses) |
| AI-Assisted Human Quality Assessment | **100 / 100** individual checks passed (`25/25` each for relevance, politeness, factual grounding, and no unauthorised promises) |
| Cases with Classification Discrepancies | **9** |

### B. Rule-Based Benchmark (Local Heuristics Only)
- **Scope:** `24` synthetic restaurant and hotel benchmark cases (`runEvaluationSuite`) testing deterministic `classifySentiment`, `classifyThemes`, and `generateGroundedResponse`.
- **Results:** **87.5%** sentiment accuracy (`21 / 24`), **93.1%** average case Theme F1, **66.7%** exact theme match, **100%** template guardrail pass, and `10` discrepancy cases.

### C. Automated Software Tests & Build Verification
- **Unit & Mocked Pipeline Tests (`node:test` via `tsx --test`):** **22 / 22 passed** (`0` failed, `0` skipped), covering CSV parsing, `source_row` preservation, PII/name/URL/health redaction, guardrails, 100-review sequential batching, `Retry-After` backoff, partial-batch recovery, cancellation, stale partial-banner reconciliation after local fallback, and blind evaluation locking.
- **Static & Build Checks:** `tsc --noEmit` (`npm run lint`) passed with `0` errors; `vite build` (`npm run build`) succeeded cleanly.

### D. Human Approval Workflow Operations (Separate from AI Accuracy)
- **Queue Decisions (`100` active reviews):** **2** approved, **1** rejected (with logged rejection note), and **97** pending (`1` draft edited before approval), yielding a **66.7%** approval rate across reviewed decisions—reported strictly separately from AI accuracy.

---

## 6. What Failed and Lessons Learned

- **R022 (Short negative complaint classified as Neutral):** A brief `3/5` complaint expressing dissatisfaction with a dish's flavour and seasoning balance was labelled `Neutral` by Gemini due to its concise wording and mid-level star rating.
- **R065 (Pricing & value theme missed):** A mixed `3/5` review noting a dispute over a promotional platform meal offer—which implicitly involves pricing and value—was tagged with `Food Quality`, `Staff & Service`, and `Waiting Time` while missing `Pricing & Value for Money` (`85.7%` Theme F1).
- **R085 (Sentiment mismatch and additional theme classification):** A short `4/5` review reporting an omitted condiment item in a packaged order produced a sentiment mismatch alongside an extra theme classification relative to the brief packaging issue.
- **Gemini `503` high-demand errors, failed final synthesis & graceful degradation via local fallback:** High-demand `503 UNAVAILABLE` responses prevented Gemini completion on Batch 10 (`10` reviews), and final Gemini executive summary synthesis failed due to API rate limits. Preserving valid per-review results kept **90 / 100** Live Gemini reviews (`9 / 10` batches) intact in `localStorage`. Applying Verdicta's explicit **local rule-based fallback** to the remaining `10` reviews achieved **100 / 100 total processing coverage** (`90 / 100` Live Gemini AI + `10 / 100` Local Rule-Based fallback, `0` failed, `0` pending) as graceful degradation—preserving historical Batch 10 failure records and displaying an accurately labelled local deterministic summary without misrepresenting coverage as 100% Live Gemini AI.
- **Generic recommendation template context mismatch:** Fallback deterministic recommendations (`buildDeterministicAnalysis` in `src/utils/analytics.ts`) route unmatched complaint categories to a generic hospitality default, which can emit hotel-oriented advice (such as room readiness, Wi-Fi, and soundproofing checks) even on restaurant-only datasets.

---

## 7. Human-in-the-Loop Workflow

Verdicta prevents autonomous customer communication through a mandatory review cycle:

1. **Drafting:** Gemini generates initial replies in `pending` approval status.
2. **Editing (`Response Studio`):** Staff can search across all 100 reviews, adjust tone (`Professional`, `Friendly`, `Empathetic`), regenerate drafts, or edit text manually with live guardrail validation.
3. **Oversight (`Approval Queue`):** Reviewers explicitly **Approve** or **Reject** (logging a rejection reason) each draft.
4. **Controlled Export:** Only `approved` drafts are exported to `verdicta_approved_responses.csv`; **no automatic publishing** to external review sites occurs.

---

## 8. Limitations and Future Scope

- **Mixed AI coverage & unsuccessful final synthesis:** Total coverage is `100 / 100` (`0` failed, `0` pending), comprising `90 / 100` Live Gemini AI results (`9 / 10` batches) plus `10 / 100` explicit local rule-based fallback results after Batch 10 `503 UNAVAILABLE` errors. Final Gemini executive synthesis failed under 5 RPM / 20 RPD API limits, leaving an explicitly labelled local deterministic summary active.
- **Generic recommendation templates on restaurant-only data:** Deterministic fallback recommendations are not scoped strictly by `venueType`, so hotel-oriented suggestions (such as room readiness checks) can appear when generic hospitality fallbacks trigger on restaurant-only datasets.
- **Evaluation constraints:** Live evaluation is a retrospective audit of 25 sampled saved outputs rather than an unseen external holdout dataset, and manual response quality checks were AI-assisted human reviews rather than independent expert ratings.
- **Browser-only persistence:** All state relies on client-side `localStorage` (~5 MB limit, single browser origin) rather than a persistent backend database.
- **Privacy screening boundaries:** Automated regex/context redaction reduces identifiable details but cannot guarantee 100% anonymisation without human preview inspection.
- **Future Scope:** Migrate storage to PostgreSQL/SQLite with authentication, evaluate on an independent multi-annotator holdout dataset, refine prompts for implicit pricing/value and brief negative complaints, and replace Unix-specific `start`/`clean` npm scripts with cross-platform commands.

---

## 9. Conclusion

Verdicta demonstrates a practical, safety-first approach to applying large language models in hospitality operations. Across dataset curation, privacy screening, fault-tolerant 10-review batching, prompt-injection defence, context-aware response guardrails, blind retrospective evaluation, and strict human-in-the-loop approval, the project showcases applied skills in **prompt engineering**, **full-stack AI integration**, **empirical evaluation**, and **responsible AI engineering**.

---

## 10. References

1. **Dataset Source:** *Zomato Restaurants Hyderabad Dataset*, Kaggle — https://www.kaggle.com/datasets/batjoker/zomato-restaurants-hyderabad  
   *(Dataset licensing caveat: Unrestricted commercial use or redistribution is not claimed; dataset reuse remains subject to the source Kaggle dataset license terms.)*
2. **Project Repository:** *Verdicta*, GitHub — https://github.com/Mahatibadhe05/Verdicta
3. **Supporting Project Documentation:** `README.md`, `server.ts`, `src/utils/aiPipeline.ts`, `src/utils/evaluation.ts`, `src/utils/piiRedactor.ts`, and `src/components/screens/EvaluationScreen.tsx`.
