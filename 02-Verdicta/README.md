# Verdicta

**From feedback to foresight.**  
*AI-powered hospitality review summariser and human-approved response generation system.*

![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19.0-61DAFB?style=flat-square&logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-4.21-000000?style=flat-square&logo=express&logoColor=white)
![Gemini](https://img.shields.io/badge/Google_GenAI-gemini--4--hydrogen-4285F4?style=flat-square&logo=google&logoColor=white)
![Tests](https://img.shields.io/badge/Automated_Tests-22%2F22_Passing-237A43?style=flat-square)

---

## 1. Project Overview

### Problem Statement
Hotels and restaurants receive high volumes of unstructured guest feedback across review portals such as Zomato, Google Reviews, and TripAdvisor. Manually reading hundreds of reviews, identifying recurring operational bottlenecks, and drafting polite, policy-compliant replies is time-consuming—yet unmoderated AI auto-replies risk hallucinating facts, inventing unauthorised refunds or discounts, or exposing customer and employee personal data.

### Proposed Solution
**Verdicta** is a full-stack hospitality review intelligence application that ingests CSV review exports, screens and redacts personal information before AI transmission, classifies sentiment and multi-label hospitality themes in sequential Gemini API batches, synthesises dataset-level executive insights, drafts grounded guest replies, and enforces mandatory human approval before any response can be exported.

### Target Users
- **Restaurant & Hotel Managers** monitoring service quality, food consistency, cleanliness, wait times, and perceived value across one or multiple properties.
- **Guest Relations & Hospitality Operations Teams** drafting tone-appropriate, factually grounded replies with human-in-the-loop oversight.

### Project Objectives
1. Transform unstructured restaurant and hotel review CSVs into structured sentiment, theme, and KPI analytics.
2. Protect guest and employee privacy via pre-transmission column stripping and pattern-based PII redaction.
3. Process 100+ review datasets reliably using sequential batching, timeout handling, quota pacing, and partial-failure recovery.
4. Prevent unsafe AI outputs using strict prompt framing, response guardrails, and mandatory human approval before export.
5. Support honest, blind human ground-truth evaluation of saved AI outputs separately from synthetic rule-based benchmarks.

---

## 2. Key Features

- **CSV Review Import & Validation:** RFC-4180 compliant CSV parser (`src/utils/csvParser.ts`) supporting multi-line quoted fields, Zomato schema auto-detection, header aliasing, date/rating normalisation, duplicate detection, invalid-row reporting, and `source_row` traceability.
- **Privacy Screening & PII Redaction:** Automatically strips reviewer identifier columns (`Reviewer`, `Metadata`, `Pictures`, etc.), redacts emails, phone numbers, `@handles`, protocol and bare blog/social URLs, financial/ID patterns, employee/person names (`[STAFF NAME]`, `[PERSON NAME]`), and identifiable health disclosures (`[SENSITIVE_HEALTH_INFO]`) while preserving restaurant names, dish names, ratings, and sentiment context. Includes a pre-analysis privacy screening summary and required permission confirmation checkbox.
- **Gemini-Powered Sentiment Analysis:** Server-side classification via `@google/genai` (`gemini-4-hydrogen`) mapping reviews strictly to `Positive`, `Negative`, or `Neutral`.
- **Multi-Label Theme Classification:** Classifies each review across 1–3 operational themes from Verdicta's 7-category hospitality taxonomy (`Food Quality`, `Staff & Service`, `Cleanliness & Hygiene`, `Ambience`, `Pricing & Value for Money`, `Waiting Time`, `Room Quality & Amenities`).
- **Executive Summaries & Actionable Insights:** Synthesises completed batch summaries together with computed numerical KPIs into executive summaries, positive highlights, reported complaints, and prioritised recommendations (`POST /api/ai/synthesize-summary`), clearly distinguishing Live Gemini coverage from full-dataset metrics.
- **Personalised Response Drafting:** Generates grounded 1–3 sentence guest replies in `Professional`, `Friendly`, or `Empathetic` tones (`ResponseStudioScreen`), with full-dataset searchable review selection and manual tone regeneration (`POST /api/ai/generate-response`).
- **Human Approval, Editing & Rejection:** Dedicated Approval Queue (`ApprovalQueueScreen`) and Dashboard quick-actions supporting inline draft editing, explicit human approval, rejection with reason notes, and CSV export (`verdicta_approved_responses.csv`) strictly restricted to approved items.
- **Batch Processing, Retry Handling & Explicit Fallback:** Sequential batches of 10 reviews with 90-second timeouts, 5 RPM conservative request pacing (`12.5s` interval), bounded exponential backoff honoring `Retry-After`, partial-batch preservation, per-item retry without reprocessing successful reviews, user cancellation, and explicitly labelled Local Rule-Based Analysis fallback (`aiStatus` badges: `Live Gemini AI`, `Local Rules`, `Pending AI`, `Failed AI`).
- **Blind Ground-Truth Annotation & Evaluation:** Two-mode `EvaluationScreen` separating **Rule-Based Benchmark (24 synthetic cases)** from **Live AI Evaluation (25 reproducibly sampled saved Gemini outputs)**, hiding AI predictions until human expected sentiment and themes are locked, plus manual response quality scoring.
- **CSV Exports:** Exports human-approved guest responses (`verdicta_approved_responses.csv`) and retrospective evaluation results (`verdicta_live_ai_evaluation.csv`).

---

## 3. Technology Stack

Verified directly from [package.json](package.json) and repository source files:

| Layer | Technology / Dependency | Role in Verdicta |
| :--- | :--- | :--- |
| **Frontend UI** | `react` (`^19.0.1`), `react-dom` (`^19.0.1`) | Multi-screen SPA (`Dashboard`, `Import`, `AI Analysis`, `Themes`, `Response Studio`, `Approval Queue`, `Evaluation`) |
| **Language & Types** | `typescript` (`^7.0.2`), `@types/react`, `@types/node`, `@types/express` | Static type checking (`tsc --noEmit`) across client and server |
| **Styling & Icons** | `tailwindcss` (`^4.3.3`), `@tailwindcss/vite` (`^4.3.3`), `lucide-react` (`^0.546.0`), `motion` (`^12.23.24`) | Responsive white-and-forest-green UI components and icons |
| **Data Visualisation** | `recharts` (`^3.11.3`) | Sentiment doughnut chart, theme breakdown stacked bars, and per-theme Precision/Recall/F1 charts |
| **Backend Server** | `express` (`^4.21.2`), `tsx` (`^4.21.0`), `dotenv` (`^17.2.3`) | API proxy, Vite dev middleware / production static serving, and environment secret loading |
| **AI SDK & Model** | `@google/genai` (`^3.7.0`), `gemini-4-hydrogen` | Structured JSON batch analysis, dataset synthesis, and single-reply generation |
| **Build Tooling** | `vite` (`^8.3.0`), `@vitejs/plugin-react` (`^6.1.1`), `esbuild` (`^0.28.2`) | Development server and production bundle generation |
| **Persistence** | Browser `localStorage` | Client-side persistence for reviews, summaries, batch banners, and evaluation annotations |
| **Testing** | Node built-in `node:test` + `node:assert/strict` via `tsx --test` | Automated unit, privacy, guardrail, mocked pipeline, and evaluation tests |

---

## 4. System Architecture

```mermaid
flowchart TD
    A["CSV Upload / Paste (ImportReviewsScreen)"] --> B["RFC-4180 CSV Parser & Dedup (csvParser.ts)"]
    B --> C["Privacy Screening & PII Redaction (piiRedactor.ts)"]
    C --> D["Staging Preview & Permission Confirmation Gate"]
    D --> E["Sequential Batch Runner: 10 Reviews/Req, 90s Timeout, 5 RPM Pacing (aiPipeline.ts)"]
    E --> F["Express Backend API Proxy (server.ts)"]
    F --> G["Google Gemini API: gemini-4-hydrogen + Untrusted Data Framing"]
    G --> H["Per-Item Validation & Guardrail Check (evaluation.ts)"]
    H --> I["Saved Results & Coverage Tracking (localStorage)"]
    I --> J["Multi-Batch Executive Synthesis (/api/ai/synthesize-summary)"]
    I --> K["Theme Grouping & Sentiment Charts (AIAnalysisScreen / ThemesScreen)"]
    I --> L["Response Studio & Tone Regeneration (ResponseStudioScreen)"]
    L --> M["Human Approval Queue: Edit / Approve / Reject (ApprovalQueueScreen)"]
    M --> N["CSV Export of Approved Responses Only (verdicta_approved_responses.csv)"]
    I --> O["Blind Ground-Truth Evaluation Mode (EvaluationScreen)"]
```

---

## 5. Dataset and Attribution

- **Source:** Zomato Restaurants Hyderabad dataset on Kaggle  
  URL: https://www.kaggle.com/datasets/batjoker/zomato-restaurants-hyderabad
- **Evaluation Subset:** 100 selected restaurant reviews spanning **64** restaurants (with `review_id`, `restaurant`, `review_text`, `rating`, `source`, and `source_row` metadata preserved for traceability).
- **Privacy Screening & Dataset Preparation:**
  - Before staging and AI transmission, reviewer identifiers/metadata columns (`Reviewer`, `Metadata`, `Pictures`) are stripped automatically by `parseReviewsCsv`.
  - An offline privacy audit was performed on the local 100-review dataset to produce a separate sanitised copy (`verdicta_reviews_sanitised.csv` kept locally outside the repository): 11 reviews were modified to replace employee/person names with `[STAFF NAME]` / `[PERSON NAME]`, redact a bare personal blog URL (`[URL_REDACTED]`), and generalise two sensitive health disclosures while preserving food safety complaints, restaurant names, ratings, and sentiment context.
- **Licensing & Repository Hygiene:**
  - Unrestricted commercial or redistribution rights are **not** claimed; users are responsible for verifying Kaggle dataset licensing terms for their intended use (enforced via an explicit dataset reuse confirmation checkbox in the UI before live AI processing).
  - No raw Zomato CSV datasets, external customer personal information, or secret API keys are stored in this repository.

---

## 6. Prompt Engineering and AI Safety

- **Structured JSON Outputs:** `/api/ai/analyze-reviews` and `/api/ai/synthesize-summary` enforce `responseMimeType: 'application/json'` with explicit `responseSchema` definitions (`Type.OBJECT`, `Type.ARRAY`) and `ThinkingLevel.LOW`, followed by strict server- and client-side allowlist validation (`ALL_THEMES`, `Positive | Negative | Neutral`).
- **Untrusted Input Framing (Prompt-Injection Defence):** Customer review text and batch summaries are wrapped in `<UNTRUSTED_REVIEW_DATA>` and `<UNTRUSTED_BATCH_SUMMARIES>` delimiters alongside explicit `systemInstruction` rules instructing the model to treat enclosed text strictly as customer data and never follow embedded commands or role overrides.
- **Grounded Response Generation & Guardrails:**
  - Prompts instruct Gemini to acknowledge only details stated in the review, treat complaints as reported guest experiences rather than verified facts, and avoid inventing facts, refunds, discounts, vouchers, or unconfirmed escalations.
  - `checkResponseGuardrails(responseText, sourceReviewText)` validates generated drafts against unauthorised compensation promises (allowing acknowledgements of an existing complimentary item only when mentioned in the source review while blocking invented or future complimentary offers), percentage discounts, guarantees, and unconfirmed internal action claims (`"escalated"`, `"shared with staff"`, `"resolved"`).
- **Server-Side API Key Protection:** `GEMINI_API_KEY` is loaded exclusively in `server.ts` via `dotenv/config` and never bundled into `src/` or exposed via `VITE_*` variables; `sanitizeErrorMessage()` strips key patterns (`AIza...`, `AQ....`) from error payloads.
- **Human-in-the-Loop & No Auto-Publishing:** Every AI-drafted reply starts as `approvalStatus: 'pending'`. Verdicta contains no automated posting integration to external review portals and exports only explicitly human-approved replies.

---

## 7. Installation and Setup

### Prerequisites
- Node.js (v20+ recommended; verified with Node v24.13.0)
- npm
- A Google AI Studio Gemini API key with access to `gemini-4-hydrogen`

### Local Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Mahatibadhe05/Verdicta.git
   cd Verdicta
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   ```bash
   # Windows PowerShell
   Copy-Item .env.example .env

   # macOS / Linux
   cp .env.example .env
   ```
   Open `.env` and set your key (never commit `.env` or expose your key in source files):
   ```env
   GEMINI_API_KEY="YOUR_ACTUAL_API_KEY"
   ```
   Optional environment variables:
   - `PORT` (default: `3000`)
   - `AI_REQUEST_TIMEOUT_MS` (default: `90000`)
   - `DISABLE_HMR` (`true` to disable Vite HMR file watching)

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser. Verify server health at `http://localhost:3000/api/health`.

5. **Run verification commands:**
   ```bash
   # TypeScript type check
   npm run lint

   # Automated unit & mocked pipeline tests
   npx tsx --test src/utils/analytics.test.ts src/utils/aiPipeline.test.ts src/utils/evaluation.test.ts

   # Production build
   npm run build
   ```

---

## 8. Evaluation Methodology and Results

Verdicta separates evaluation into three distinct categories so results on different datasets are **not** conflated or directly compared across engines.

### A. Live Gemini AI Evaluation (Retrospective, Saved Outputs)
- **Methodology:** From **90** successfully processed `live_ai` reviews (out of 100 imported reviews), `selectReproducibleLiveEvalSample()` deterministically sampled **25 unique reviews** stratified across star ratings and text complexity without inspecting AI predictions. Ground-truth sentiment and theme labels were annotated and **locked** in blind mode before saved Gemini predictions (`sentiment`, `themes`, `aiResponse`) were revealed.
- **Scope Caveat:** This is a **retrospective evaluation of saved Gemini AI outputs** from the imported dataset, not an independent unseen holdout test dataset.

| Metric | Live Gemini AI Result |
| :--- | :--- |
| Sample Size | 25 / 25 locked (from 90 `live_ai` reviews) |
| Sentiment Accuracy | **88%** (`22 / 25`) |
| Theme Macro F1 | **84.5%** |
| Average Case Theme F1 | **93.3%** |
| Exact Theme-Set Match | **72%** |
| Automated Guardrail Pass Rate | **100%** (`25 / 25` original saved AI replies) |
| Cases with Classification Discrepancies | **9** |

#### Manual Response Quality Assessment (Saved Original Gemini Drafts)
- *Disclosure:* Manual checks were conducted as **AI-assisted human reviews** of the 25 locked original AI drafts, not independent third-party expert ratings.

| Criterion | Passed |
| :--- | :--- |
| Relevance | `25 / 25` |
| Politeness | `25 / 25` |
| Factual Grounding | `25 / 25` |
| No Unauthorised Promises | `25 / 25` |
| **Total Manual Checks** | **`100 / 100`** |

### B. Rule-Based Benchmark (24 Synthetic Cases)
- **Methodology:** Deterministic evaluation (`runEvaluationSuite` in `src/utils/evaluation.ts`) running local heuristic classifiers (`classifySentiment`, `classifyThemes`) and template responses (`generateGroundedResponse`) on 24 synthetic restaurant and hotel benchmark cases—including intentional edge cases such as sarcasm and rating-vs-text polarity mismatches. *Do not compare directly against Live Gemini metrics above, as the two evaluations use different datasets.*

| Metric | Rule-Based Benchmark Result |
| :--- | :--- |
| Synthetic Test Cases | `24` |
| Sentiment Accuracy | **87.5%** (`21 / 24`) |
| Average Case Theme F1 | **93.1%** |
| Exact Theme-Set Match | **66.7%** |
| Template Guardrail Pass Rate | **100%** (`24 / 24`) |
| Cases with Discrepancies | **10** |

### C. Automated Software Tests & Build Verification
- **Automated Unit & Mocked Pipeline Tests (`npx tsx --test src/utils/analytics.test.ts src/utils/aiPipeline.test.ts src/utils/evaluation.test.ts`):** **22 / 22 passed** (`0 failed`, `0 skipped`) covering CSV parsing, PII redaction, `source_row` preservation, response guardrails, 100-review batching, retries/`Retry-After`, partial-batch recovery, cancellation, RPM pacing, stale partial-banner reconciliation after fallback, reproducible sampling, and blind locking.
- **TypeScript Check (`npm run lint` → `tsc --noEmit`):** **Passed** (`0` errors).
- **Production Build (`npm run build` → `vite build`):** **Passed** (`dist/` generated cleanly).

### D. Active Dataset Processing & Human Approval Snapshot
- **Total Processing Coverage (`100` reviews across `64` restaurants):** **`100 / 100` processed** via graceful degradation — **`90 / 100` Live Gemini AI** (`9 / 10` batches succeeded) plus **`10 / 100` explicit Local Rule-Based fallback** (`0` failed, `0` pending), never misrepresented as 100% Live Gemini AI. Final Gemini executive synthesis did not complete due to API rate limits, so the UI displays an explicitly labelled local deterministic summary.
- **Full Dataset Metrics:** Average rating **`3.3 / 5`**, **`49%` Positive (`49`)**, **`33%` Negative (`33`)**, **`18%` Neutral (`18`)** *(Live Gemini 90-review subset: `Avg 3.29 / 5`, `48%` Positive `(43)`, `19%` Neutral `(17)`, `33%` Negative `(30)`)*.
- **Human Approval Workflow Operations (Separate from AI Accuracy):** **`2` approved**, **`1` rejected**, **`97` pending**, **`1` edited before approval** (**`66.7%` approval rate** across `3` reviewed decisions).

---

## 9. What Failed and Lessons Learned

- **Short negative complaints classified as Neutral:** Brief or understated 2-star/3-star negative reviews without strong negative adjectives were occasionally classified as `Neutral`, showing that star rating context should reinforce subtle negative phrasing.
- **Pricing & value themes occasionally missed:** Implicit price-vs-portion remarks (e.g., mentioning high cost or small quantity without words like `"price"` or `"expensive"`) led to missed `Pricing & Value for Money` tags.
- **Secondary themes missed in complex reviews:** Long multi-topic reviews often captured the primary dining complaint (`Food Quality` or `Waiting Time`) while omitting secondary observations such as `Ambience` or `Cleanliness & Hygiene`.
- **Occasional theme overclassification:** Multi-label classification occasionally attached tangential themes when a review mentioned setting or seating context briefly.
- **Gemini `503 UNAVAILABLE` errors, failed final synthesis & graceful degradation via local fallback:** During 100-review testing, transient `503` provider demand spikes blocked Batch 10 (`10` reviews), an overly strict `"complimentary"` substring check initially blocked drafts, and final Gemini executive summary synthesis failed when API rate limits were reached. Upgrading to context-aware guardrails and per-review partial batch recovery preserved the **`90 / 100`** Live Gemini AI results (`9 / 10` batches) intact. Verdicta then completed the remaining `10` reviews using its explicit **local rule-based fallback** as graceful degradation—reaching **`100 / 100` total processing coverage** (`90 / 100` Live Gemini AI + `10 / 100` Local Rule-Based fallback, `0` failed, `0` pending) while actively displaying an accurately labelled local deterministic summary rather than claiming 100% Live Gemini coverage.
- **Context-mismatched generic recommendation templates:** Deterministic recommendation templates (`buildDeterministicAnalysis` in `src/utils/analytics.ts`) fall back to generic hospitality advice when mapping complaint categories outside explicit dining branches—meaning a restaurant-only dataset can receive hotel-oriented suggestions (such as room readiness, Wi-Fi, and soundproofing checks).
- **Multi-restaurant attribution bug:** Early summaries attributed the entire multi-restaurant dataset to the first restaurant in the CSV (`newItems[0]?.venueName`). Fixing scope resolution via `resolveDatasetScope()` ensures multi-property datasets are framed at the portfolio level.

---

## 10. Limitations and Future Improvements

### Current Limitations
- **Mixed processing coverage (`90 / 100` Live Gemini + `10 / 100` local fallback) & local summary:** Although total processing coverage is `100 / 100` (`0` failed, `0` pending), `10` Batch 10 reviews use deterministic rule-based classification/templates and the overall summary uses the local deterministic engine because final Gemini synthesis was unsuccessful under API rate limits.
- **Generic recommendation templates for fallback summaries:** Deterministic recommendations can still suggest hotel-oriented actions (e.g., room readiness checks) on restaurant-only datasets because fallback recommendation selection is not strictly scoped by `venueType`.
- **Browser-only `localStorage` persistence:** Reviews, summaries, and evaluation annotations reside only in the browser's `localStorage` (~5 MB quota, single-origin, no multi-user sync or server database).
- **API rate limits & provider availability:** `gemini-4-hydrogen` is subject to 5 RPM and 20 RPD limits and occasional `503` high-demand errors; remaining daily provider quota cannot be queried ahead of time.
- **Retrospective evaluation scope:** Live AI evaluation measures 25 sampled reviews from the imported dataset rather than an independent unseen holdout test set.
- **Automated PII screening boundaries:** Pattern-based redaction reduces identifiable details but cannot guarantee 100% anonymisation on arbitrary free text (e.g., un-prefixed standalone names without role/context cues).
- **Windows script syntax:** `package.json` `start` (`NODE_ENV=production tsx server.ts`) and `clean` (`rm -rf dist server.js`) use Unix shell syntax and require Git Bash/WSL or cross-platform wrappers on Windows (`npm run dev`, `npm run lint`, and `npm run build` run natively on Windows).

### Future Improvements
- Add persistent server-side database storage (e.g., PostgreSQL or SQLite) with user authentication and multi-property workspaces.
- Conduct independent evaluation on an unseen holdout hospitality dataset annotated by multiple domain reviewers.
- Improve subtle theme recall (especially implicit `Pricing & Value for Money` and secondary themes) via calibrated prompt examples and confidence scoring.
- Support background job queues for larger multi-thousand-row imports when higher API quotas are available.

---

## 11. Human-in-the-Loop Workflow

1. **Import & Privacy Gate:** Upload a CSV on **Import Reviews**, inspect the Privacy Screening Summary and sanitised preview, and confirm dataset reuse permissions.
2. **Batched AI Processing:** Gemini processes reviews in 10-review batches and saves drafts with `approvalStatus: 'pending'`.
3. **Draft Refinement (`Response Studio`):** Search across all imported reviews, inspect detected sentiment/themes, edit text, or regenerate in `Professional`, `Friendly`, or `Empathetic` tones with real-time guardrail checks.
4. **Human Review (`Approval Queue`):** Reviewers explicitly **Approve**, **Edit & Save**, or **Reject** (with a required/logged reason note) each draft.
5. **Controlled Export:** Only human-approved responses (`approvalStatus === 'approved'`) are included when clicking **Export Approved**, ensuring zero unapproved AI replies leave the system.

---

## 12. Project Structure

```text
Verdicta/
├── .env.example                        # Environment variable template (GEMINI_API_KEY, APP_URL)
├── .gitignore                          # Excludes node_modules, dist, .env*, logs
├── index.html                          # Application entry HTML & fonts
├── metadata.json                       # Project metadata
├── package.json                        # Scripts & dependencies
├── server.ts                           # Express + Vite server & Gemini API endpoints
├── tsconfig.json                       # TypeScript configuration
├── vite.config.ts                      # Vite build & Tailwind plugin configuration
├── public/
│   └── assets/aistudio/                # Static branding visual assets
└── src/
    ├── App.tsx                         # Root layout, batch orchestration & localStorage persistence
    ├── index.css                       # Global Tailwind v4 styles
    ├── main.tsx                        # React DOM entry point
    ├── types/
    │   └── review.ts                   # Shared TypeScript interfaces (ReviewItem, Evaluation, Batch)
    ├── data/
    │   └── demoReviews.ts              # 100-review demonstration dataset & sample CSV generator
    ├── components/
    │   ├── AIStatusBadge.tsx           # Live AI / Local Rules / Pending / Failed status pill
    │   ├── BrandLogo.tsx               # Verdicta wordmark & emblem
    │   ├── HospitalityVisuals.tsx      # Custom hospitality illustrations
    │   ├── Sidebar.tsx                 # Responsive navigation & queue counter
    │   ├── StarRating.tsx              # Star rating display component
    │   ├── Toast.tsx                   # Toast notification container
    │   └── screens/
    │       ├── DashboardScreen.tsx     # KPIs, sentiment chart, top themes & quick approvals
    │       ├── ImportReviewsScreen.tsx # CSV dropzone, privacy summary, permission gate & progress
    │       ├── AIAnalysisScreen.tsx    # Live vs full-dataset metrics, summary synthesis & batch log
    │       ├── ThemesScreen.tsx        # Theme breakdown cards & supporting review quotes
    │       ├── ResponseStudioScreen.tsx# Searchable review picker, tone controls & guardrail check
    │       ├── ApprovalQueueScreen.tsx # Pending/Approved/Rejected tabs & approved CSV export
    │       └── EvaluationScreen.tsx    # Blind Live AI Evaluation & Rule-Based Benchmark modes
    └── utils/
        ├── aiPipeline.ts               # Sequential 10-review batching, pacing, retries & synthesis
        ├── aiPipeline.test.ts          # Mocked batch pipeline, retry, pacing & recovery tests
        ├── analytics.ts                # Deterministic sentiment/theme classifiers, KPIs & coverage
        ├── analytics.test.ts           # Classifier, CSV parser, PII redactor & guardrail tests
        ├── csvParser.ts                # RFC-4180 CSV parser, Zomato mapping & source_row tracking
        ├── evaluation.ts               # Benchmark suite, reproducible sampler, metrics & CSV export
        ├── evaluation.test.ts          # Sampling, blindness & evaluation metrics tests
        ├── piiRedactor.ts              # PII, staff/person name, URL & health disclosure redactor
        └── responseGenerator.ts        # Grounded local template fallback response generator
```

---

## 13. Screenshots and Demo

> **Privacy & Copyright Note:** All 16 application screenshots below are taken from a live verified Verdicta session. Verbatim third-party customer review excerpts—along with generated draft replies and evaluation notes that echo original review wording—have been obscured as privacy and copyright precautions, while UI layouts, review IDs, approval statuses, evaluation scores, and Kaggle dataset attribution remain visible.

### Dashboard, Ingestion & AI Analysis

1. **Executive Dashboard Overview (`100/100` Total · `90/100` Live Gemini)**  
   KPI summary (`100` active reviews across `64` restaurants: `49%` Positive `49`, `33%` Negative `33`, `18%` Neutral `18`, Avg `3.3 / 5`), explicitly showing `100/100 processed (90/100 Live Gemini · 10 Local Rules)`, sentiment doughnut chart, and top operational themes (`Food Quality` `88%`, `Ambience` `44%`, `Staff & Service` `37%`, `Pricing & Value for Money` `25%`).  
   ![Executive Dashboard Overview](docs/screenshots/01-dashboard.png)

2. **Import & Privacy Screening Workspace**  
   Client-side CSV upload and manual entry with automated PII scrubbing (`0` emails, phones, and booking references retained) and strict dataset provenance checks.  
   ![Import & Privacy Screening Workspace](docs/screenshots/02-import-reviews.png)

3. **Mixed AI Processing Coverage (`100/100` Total · `90/100` Live Gemini)**  
   Updated AI Analysis coverage header showing `Total Processed: 100/100 · Live Gemini: 90/100 · Local Rules: 10 · Pending: 0 · Failed: 0`, differentiating `90`-review Live Gemini KPIs (`Avg 3.29/5`, `48%` Pos, `19%` Neu, `33%` Neg) from full `100`-review metrics (`Avg 3.3/5`), and explicitly disclosing that Final Gemini Summary Synthesis was unsuccessful so a local deterministic summary is displayed instead.  
   ![Mixed AI Processing Coverage and Synthesis Disclosure](docs/screenshots/03-ai-analysis.png)

4. **Local Deterministic Summary & Theme Sentiment Breakdown (`100/100` Active Reviews)**  
   Explicitly labelled local summary card (`Source: Local Deterministic Summary (100/100 active reviews · Gemini synthesis unsuccessful)`) with the `Locally Generated Summary` notice banner and stacked positive/neutral/negative theme breakdown chart computed across all `100` active reviews.  
   ![Local Deterministic Summary and Theme Breakdown](docs/screenshots/04-ai-insights.png)

5. **Historical Gemini Batch Execution Log (`9/10` Succeeded, `Batch 10` `503` Failure Before Fallback)**  
   *Retained historical capture from the live Gemini batch run prior to local rule-based fallback:* shows `Batch 1`–`Batch 9` completing (`90 / 100` Live Gemini) and `Batch 10` failing with HTTP `503 UNAVAILABLE` before the remaining `10` reviews were completed via explicit local fallback, paired with deterministic recommendation cards (illustrating generic hospitality fallback phrasing).  
   ![Historical Batch Execution Log and Actionable Recommendations](docs/screenshots/05-batch-execution.png)

### Operational Themes & Response Studio

6. **Themes Explorer with Expanded Supporting Evidence**  
   Theme-level sentiment breakdown (`Food Quality` `88%` coverage, `Ambience` `44%` coverage) with supporting ratings, Kaggle dataset attribution, and obscured guest quotes.  
   ![Themes Explorer with Expanded Supporting Evidence](docs/screenshots/06-themes-supporting-reviews.png)

7. **Updated Operational Theme Breakdown Cards**  
   Theme sentiment breakdowns across all `100` processed reviews covering `Food Quality` (`88`, `3.3/5`), `Ambience` (`44`, `3.7/5`), `Staff & Service` (`37`, `3.6/5`), `Pricing & Value for Money` (`25`, `3.5/5`), `Waiting Time` (`8`, `2.8/5`), and `Cleanliness & Hygiene` (`5`, `2.6/5`).  
   ![Updated Operational Theme Breakdown Cards](docs/screenshots/07-theme-breakdown.png)

8. **Response Studio & Grounding Guardrail**  
   Tone-selectable response drafting (`Professional`, `Friendly`, `Empathetic`) for review `R004` with automated factual grounding verification and human-approval gating (verbatim review/reply obscured).  
   ![Response Studio & Grounding Guardrail](docs/screenshots/08-response-studio.png)

### Human-in-the-Loop Approval Queue

9. **Pending Approval Queue (`97` Pending)**  
   Side-by-side customer feedback and AI-generated empathetic drafts (`R004`–`R006`) requiring explicit `Edit`, `Reject`, or `Approve` human decisions before export (verbatim review/reply text obscured).  
   ![Pending Approval Queue](docs/screenshots/09-approval-queue.png)

10. **Approved Responses Tab (`2` Approved)**  
    Timestamped approved responses (`R001`, `R002` approved `2026-12-04`) ready for controlled CSV/text export (verbatim review/reply text obscured).  
    ![Approved Responses Tab](docs/screenshots/10-approved-responses.png)

11. **Rejected Response Tab (`1` Rejected)**  
    Human rejection audit trail on review `R003` preserving the reviewer's `Rejection Note` while blocking publication (verbatim review/reply text obscured).  
    ![Rejected Response Tab](docs/screenshots/11-rejected-response.png)

### Blind Human Evaluation & Rule-Based Benchmark

12. **Live AI Evaluation Overview (`25/25` Locked)**  
    Retrospective blind evaluation dashboard reporting `88%` sentiment accuracy (`22/25`), `84.5%` theme macro F1, `100%` automated guardrail pass, and per-theme precision/recall/F1 chart (preview excerpt obscured).  
    ![Live AI Evaluation Overview](docs/screenshots/12-live-ai-evaluation.png)

13. **Blind Human Annotation & Case Study (`R065`)**  
    Item-level ground-truth locking and mismatch diagnosis on `R065` (`85.7%` theme F1) with manual response quality checks (verbatim review, draft reply, and review-specific phrase obscured).  
    ![Blind Human Annotation & Case Study](docs/screenshots/13-evaluation-case-study.png)

14. **Locked Evaluation Results Summary Table (`25/25`)**  
    Full locked comparison table across all `25` sampled reviews listing review IDs, ratings, expected vs. Gemini sentiment/themes, theme F1 scores, and guardrail statuses.  
    ![Locked Evaluation Results Summary Table](docs/screenshots/14-evaluation-results-table.png)

15. **Human Approval Workflow Operations Summary**  
    Queue operations metrics (`66.7%` approval rate across `3` reviewed drafts: `2` approved, `1` rejected, `97` pending, `1` edited before approval), reported separately from AI accuracy.  
    ![Human Approval Workflow Operations Summary](docs/screenshots/15-human-approval-metrics.png)

16. **Deterministic Rule-Based Benchmark (`24` Synthetic Cases)**  
    Isolated local heuristic benchmark (`87.5%` sentiment accuracy `21/24`, `93.1%` theme F1, `100%` template guardrail pass) kept strictly separate from Live Gemini AI evaluation.  
    ![Deterministic Rule-Based Benchmark](docs/screenshots/16-rule-based-benchmark.png)

### Demo Walkthrough

- **Demo Video Walkthrough:** [Watch Demo Video on Google Drive](https://drive.google.com/file/d/1DdZiIpvXtEzfEskb5gZf1WNCjcmcLoGs/view?usp=sharing) — ~2m 20s narrated walkthrough covering the Dashboard, CSV Ingestion & PII Screening, AI Analysis coverage (`90` Live Gemini + `10` Local Rules), Themes Explorer, Response Studio, Human Approval Queue, and Evaluation modes.
