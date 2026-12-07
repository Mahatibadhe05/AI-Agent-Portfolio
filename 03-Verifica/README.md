# Verifica — Evidence-First AI Research & Fact-Checking Agent

> **Research smarter. Verify every claim.**

**Demo Video:** [Watch Application Walkthrough on Google Drive](https://drive.google.com/file/d/17jv9hODjjQu0tWAjEC0CdPXw9iBO39FA/view?usp=sharing)

**Verifica** is a source-grounded market intelligence and verification web application built for **Project 3 of the BHASA AI-Agent Internship**. It generates structured, single-page A4 market research briefs where every numerical figure carries an inline citation linked directly to verified evidence passages and physical PDF page numbers, audited deterministically prior to publication.

---

## Problem Statement & Internship Objectives

General-purpose LLMs routinely fabricate plausible market valuations, conflate global and country-level data, mix units (millions vs. billions, GWh vs. TWh), present future policy targets as realized outcomes, and invent non-existent references.

**Verifica solves this by enforcing strict evidence discipline:**
1. Generate a crisp, submission-ready **one-page A4 market research brief** with every quantitative claim linked to a verifiable source (`[n]`).
2. Ground synthesis in a **local SQLite FTS5 + BM25 PDF Knowledge Base** (`₹0` fully offline mode) or an optionally enabled, quota-capped **free-tier Gemini pipeline** (`gemini-3.5-flash-lite` with Google Search grounding disabled by default).
3. Separate candidate claim extraction from independent deterministic auditing (`Supported`, `Needs Review`, `Unsupported`) so unverified or contradicted statements are withheld from established brief sections.
4. Persist briefs, evaluation runs, settings, and notifications locally in SQLite without paid infrastructure.

---

## Implemented Features

- **Dual Execution Modes (`local_kb` & bounded `live_gemini`):**
  - **Offline Local PDF Knowledge Base (`local_kb`, ₹0):** Deterministic 5-stage retrieval, sentence extraction, claim verification, and section synthesis over indexed local PDFs without any API key or external network requests.
  - **Bounded Free-Tier Gemini Mode (`live_gemini` / `auto`):** Uses `gemini-3.5-flash-lite` for query planning, untrusted-evidence extraction, verification auditing, and JSON-schema synthesis grounded against retrieved local PDF pages, with automatic fallback to `local_kb` on missing keys, network issues, or rate limits.
- **Five-Stage SSE Streaming Workspace:** Live stage tracking (`Interpreting request` → `Retrieving sources` → `Extracting claims` → `Fact-checking` → `Generating brief`) with abort/disconnect cancellation.
- **Interactive Source Evidence Drawer & Direct PDF Navigation:** Clicking inline citations `[n]` opens exact supporting excerpts, publisher tier, publication date, physical PDF page indicator, verification rationale, and `/api/kb/documents/:docId/pdf#page=N` viewer navigation alongside authoritative external links.
- **Strict Deterministic Fact-Checking Guardrails:** Exact unit-converted numerical checks (zero blanket 5% tolerance), source-precision rounding, metric-basis matching (`sales` vs `registrations` vs `stock`), vehicle-segment distinction, horizon tagging (`[Forecast]` vs `[Policy Target]` vs historical), geographic/reporting-period contradiction rejection (`Unsupported`), and PDF table/OCR layout caution gating (`Needs Review`).
- **Source Library & Fact-Checks Dashboards:** Corpus statistics (`5` PDFs, `671` total pages, `626` usable pages, `1,537` chunks), passage search API (`/api/kb/search`), re-indexing trigger, searchable claim audit table, and separate disclosure of `Needs Review` items.
- **Single-Page A4 PDF, Markdown & Clipboard Export:** Server-rendered A4 PDF (`pdfkit`) with progressive readable typography (`10–10.5 pt` body, `8.3–8.5 pt` single-column source references), clickable official report URLs, explicit citation-vs-unique-document provenance strip, and Responsible AI limitations box.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React, Recharts
- **Backend:** Node.js (v24+ with built-in `node:sqlite` `DatabaseSync` + SQLite `FTS5`), Express 4, `tsx`, Zod 4, `@google/genai`
- **PDF Processing & Export:** `pdfjs-dist` (page-by-page extraction & structural verification), `pdfkit` (one-page A4 PDF export)
- **Testing & Evaluation:** `node:test`, `tsc --noEmit`, custom evaluation scripts (`scripts/run_evals.ts`, `scripts/run_retrieval_eval.ts`, `scripts/run_e2e_eval.ts`)

---

## System Architecture & Research Pipeline

```
React + TypeScript SPA (src/)
   ├── ResearchWorkspace, ResearchBriefs, SourceLibrary, FactChecks, Evaluations, Settings
   └── SSE Stream Consumer · CitationDrawer · Recharts Visualisation
          │
          ▼  HTTP / SSE (/api/*)
Express Server (server.ts) — Loopback 127.0.0.1:3000
   ├── POST /api/research/stream
   │     ├── local_kb mode  ──▶ server/localResearchPipeline.ts (₹0 deterministic synthesis)
   │     └── live_gemini    ──▶ server/geminiPipeline.ts (gemini-3.5-flash-lite, max 6 calls, Search disabled)
   ├── server/evidenceRetriever.ts ──▶ SQLite FTS5 + BM25 + synonym/unit/geography/date filtering
   ├── server/knowledgeBase.ts     ──▶ server/pdfExtractor.ts (pdfjs-dist, table/OCR warnings)
   ├── src/lib/citationEngine.ts   ──▶ URL safety, deduplication, deterministic verifier & synthesis audit
   ├── server/pdfExporter.ts       ──▶ Exact 1-page A4 pdfkit renderer with external links
   └── server/db.ts                ──▶ SQLite persistence (./data/verifica.db)
```

---

## Local Setup & Installation

### Prerequisites
- **Node.js 22.5+ / 24.x** (uses built-in `node:sqlite` with FTS5 support) and **npm**

### Setup Steps

```bash
# 1. Install dependencies (reproducible npm lockfile)
npm install

# 2. Configure local environment variables
copy .env.example .env
# Optional: Leave GEMINI_API_KEY="MY_GEMINI_API_KEY" for ₹0 offline Local-KB mode.

# 3. Verify TypeScript compilation, tests, and build
npm run lint
npm test
npm run build

# 4. Ingest local research PDFs into SQLite FTS5 (when PDFs are placed in data/sources/)
npm run kb:ingest

# 5. Start the development server (Express + Vite on http://127.0.0.1:3000)
npm run dev

# 6. Or run production build + server
npm run build
npm start
```

---

## Supported Environment Variables

All defaults in `.env.example` use non-secret placeholders and disable potentially billable features by default:

| Variable | Default / Placeholder | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | `"MY_GEMINI_API_KEY"` | Optional Google AI Studio free-tier API key (leave placeholder/unset for ₹0 offline mode) |
| `GEMINI_MODEL` | `"gemini-3.5-flash-lite"` | Target Gemini model ID (verified free-tier compatible with JSON Schema structured output) |
| `ENABLE_GOOGLE_SEARCH_GROUNDING` | `"false"` | Disabled by default (`"false"`) to avoid accidental billable Google Search grounding usage |
| `GEMINI_MAX_REQUESTS_PER_RUN` | `6` | Hard per-run ceiling on total Gemini API calls (counts retries; immediate stop on `429`) |
| `HOST` | `"127.0.0.1"` | Bind Express server to loopback address |
| `PORT` | `3000` | Local HTTP server port |
| `APP_URL` | `"http://127.0.0.1:3000"` | Application origin URL |
| `VERIFICA_DB_PATH` | `"./data/verifica.db"` | Local SQLite database path |

---

## Obtaining & Indexing the Five Research PDFs

Original research PDFs, uploaded files, and raw SQLite databases are intentionally excluded from Git via `.gitignore` (`data/sources/`, `*.pdf`, `data/*.db`). Download the five public institutional reports into `data/sources/` using their original filenames:

| Doc ID | Required Filename | Title & Official Source |
| :--- | :--- | :--- |
| `KB-NITI-EV-200B-2025` | `Electric-Vehicles-WEB-LOW-Report.pdf` | NITI Aayog — *Electric Vehicles in India: Unlocking a $200 Billion Opportunity* ([Official PDF](https://www.niti.gov.in/sites/default/files/2025-08/Electric_vehicles1.pdf)) |
| `KB-IEA-GEVO-2025` | `GlobalEVOutlook2025.pdf` | IEA — *Global EV Outlook 2025: Expanding sales in diverse markets* ([Official Report](https://www.iea.org/reports/global-ev-outlook-2025)) |
| `KB-CHARGING-HANDBOOK-V1` | `HandbookforEVChargingInfrastructureImplementation081221.pdf` | NITI Aayog, MoP, DST, BEE, WRI India — *Handbook of EV Charging Infrastructure Implementation (Version 1)* ([Official PDF](https://www.niti.gov.in/sites/default/files/2023-02/EV_Handbook_Final_14Oct.pdf)) |
| `KB-NITI-IEMI-2024` | `India-Electric-Mobility-Index-2024-Report.pdf` | NITI Aayog — *India Electric Mobility Index 2024* ([Official PDF](https://niti.gov.in/sites/default/files/2025-08/India-Electric-Mobility-Index-2024-Report.pdf)) |
| `KB-NITI-WRI-IEMI-2025` | `India-Electric-Mobility-Index-IEMI-2025.pdf` | WRI India & NITI Aayog — *India Electric Mobility Index 2025* ([Official PDF](https://www.niti.gov.in/sites/default/files/2026-09/India-Electric-Mobility-Index-IEMI-2025.pdf)) |

Then build the index (`npm run kb:ingest`):
- Verified corpus summary (`data/source_manifest.json`): **`5` PDFs, `671` total pages, `626` usable pages, `45` non-text/scanned pages, `1,537` evidence chunks**.

---

## Evaluation Results & Known Limitations

| Suite | Command | Latest Result | Scope & Limitations |
| :--- | :--- | :--- | :--- |
| **Unit & Integration Tests** | `npm test` | **`32/32` passed** | Covers PDF extraction, FTS5 retrieval, path safety, verifier rules, strict Gemini budget, SQLite persistence, and 1-page PDF export |
| **Deterministic Fixture Suite** | `npx tsx scripts/run_evals.ts` | **`25/25` passed** | Tests deterministic rule logic over synthetic evidence fixtures (`0%` unsupported leakage) |
| **Local PDF Retrieval Benchmark** | `npm run kb:eval` | **Hit@1 `14/17 (82.4%)`, Hit@3/5 `16/17 (94.1%)`, Page Ref `74/74 (100%)`, Abstention `3/3 (100%)`** | Lexical/BM25 retrieval over the 5 PDFs; **`RET-17`** (broad multi-doc rollout query) returns relevant `$200B` report pages instead of benchmark targets and remains `pass=false` |
| **Real-Document 25-Case E2E Suite** | `npx tsx scripts/run_e2e_eval.ts` | **`16/25` baseline → `25/25` post-correction** | Includes 3 physical page label fixes (`p.100`), 1 warning-check collision fix, and pipeline tuning on the same evaluation set; **does not establish universal accuracy** |
| **Bounded Live Gemini Check** | `POST /api/research/stream` (`live_gemini`) | **`4/6` API requests, `16.88s`, `partial`, `₹0`** | `gemini-3.5-flash-lite` on `6` KB pages (`3/5` (`60%`) verifier rule-support rate — not measured factual accuracy; `2` unsupported excluded, `1` ungrounded number withheld, 1-page PDF valid; `marketSizeIndicators` empty) |

> [!NOTE]
> **Metric Distinction:** Offline benchmark pass rates (`25/25` synthetic fixtures; `16/25 → 25/25` audited real-document suite tuned on the same 25 cases) evaluate deterministic pipeline and rule behavior under controlled test sets. Live claim support rates (`3/5` / `60%` in `BRF-1796457551529` and `14/16` / `87.5%` in offline `BRF-1796455259185`) report how many extracted claims passed deterministic passage verification—not external ground-truth factual accuracy.

### Known Limitations
- **Lexical Retrieval Scope:** Without vector embeddings or OCR on scanned pages, `45` image-only PDF pages cannot be searched, and multi-document queries without exact phrase overlap (`RET-17`) can rank alternate relevant passages above expected pages (`RET-17` remains `pass=false`).
- **Deterministic Verifier Boundaries:** Automated verification checks alignment between claims and retrieved excerpts (`%`, currency, geography, timeframe, horizon cues), which is **not** a substitute for independent ground-truth validation if a source report contains typographical errors.
- **Table/Chart Pages & Synthesis Filtering:** Extracted text from multi-column tables (`potential_table_or_chart_layout`) is conservative and routed to `Needs Review`; under `live_gemini` mode (`BRF-1796457551529`, `partial` status), LLM extraction surfaced methodology text (`IEMI tracks 16 indicators`), `marketSizeIndicators` rendered empty after ungrounded-number filtering, and `2/5` LLM claims failed deterministic verification.

---

## Responsible AI Practices

- **No Silent Fabrication:** Unsupported, contradicted, or uncited numerical claims are filtered or excluded; missing evidence triggers explicit abstention (`NO_SOURCES_FOUND`).
- **Prompt Injection Boundary:** Retrieved PDF/web evidence is isolated inside `<untrusted_evidence>` delimiters and ignored as instructions.
- **Zero-Cost Quota Safety:** Google Search grounding is disabled by default (`false`), retries count against `GEMINI_MAX_REQUESTS_PER_RUN=6`, HTTP `429` terminates immediately without retry loops, and models never hot-swap silently.
- **Privacy & Transparency:** No user PII is transmitted to LLM APIs; brief headers label verifier support percentages strictly as rule classifications rather than ground-truth factual accuracy.

---

## Application Screenshot Gallery

**Recorded Walkthrough:** [Watch Demo Video](https://drive.google.com/file/d/17jv9hODjjQu0tWAjEC0CdPXw9iBO39FA/view?usp=sharing)

All 13 verified screenshots captured directly from the running application (`docs/screenshots/`):

### 1. Research Workspace
![Research Workspace](docs/screenshots/research-workspace.jpg)

### 2. Offline Research Brief (`local_kb`, ₹0)
![Offline Research Brief](docs/screenshots/offline-research-brief.jpg)

### 3. Local Source Library (5 PDFs · 626/671 Usable Pages · 1,537 Chunks)
![Source Library](docs/screenshots/source-library.jpg)

### 4. Local Evidence Retrieval (SQLite FTS5 + BM25)
![Evidence Retrieval](docs/screenshots/evidence-retrieval.jpg)

### 5. Fact-Checks & Claim Verification Ledger
![Fact-Checks](docs/screenshots/fact-checks.jpg)

### 6. Evaluations & Reliability Suite
![Evaluations](docs/screenshots/evaluations.jpg)

### 7. Bounded Live Gemini Research (`gemini-3.5-flash-lite`)
![Gemini Research](docs/screenshots/gemini-research.jpg)

### 8. Exported Single-Page A4 PDF
![PDF Export](docs/screenshots/pdf-export.png)

<details>
<summary>View Additional Screenshots (Research History, Detailed Brief Sections, Cited References &amp; Test Cases)</summary>

#### Research History (SQLite Persistence vs. Demo Fixture)
![Research History](docs/screenshots/research-history.jpg)

#### Offline Research Details (Executive Summary, Takeaways, Drivers & Challenges)
![Offline Research Details](docs/screenshots/offline-research-details.jpg)

#### Cited References & Scope Limitations
![Cited References](docs/screenshots/cited-references.jpg)

#### Gemini Research Details (Withheld Chart Guardrail, Drivers, Challenges & Outlook)
![Gemini Research Details](docs/screenshots/gemini-research-details.jpg)

#### Individual Evaluation Test Case Outcomes (`EVL-001`–`EVL-025`)
![Evaluation Test Cases](docs/screenshots/evaluation-test-cases.jpg)

</details>
