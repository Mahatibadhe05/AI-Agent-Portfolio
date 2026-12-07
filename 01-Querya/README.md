# Querya — Ask. Discover. Know.

**Querya** is a citation-first, Retrieval-Augmented Generation (RAG) campus FAQ assistant built as an AI engineering internship portfolio project for navigating institutional policy documents from **K. J. Somaiya Institute of Engineering and Information Technology (KJSIEIT / KJSIT)**, Sion, Mumbai.

**Demo:** [Watch Walkthrough Video on Google Drive](https://drive.google.com/file/d/1jtmEHwLrYaz_5vsG6aP9dfcE7GJ9f7L4/view?usp=sharing) | **Repository Video:** [`demo/querya-demo.mp4`](demo/querya-demo.mp4)

> **Disclaimer:** Querya is an independent student portfolio project created for learning and demonstration purposes. It is **not** an official institutional service of KJSIEIT/KJSIT. Source PDFs in the knowledge base are historical institutional documents (for example, Library Manual April 2022 and Examination Manual Part I w.e.f. A.Y. 2021–2022) and are not independently verified as current college policies.

---

## 1. Problem Statement & Overview

Students and staff regularly need answers from multi-page institutional handbooks covering examinations, grading, attendance, library rules, training and placements, student welfare, and infrastructure. Manual PDF searching is slow, while general-purpose LLM chatbots frequently hallucinate rules or fee numbers and fail to cite verifiable source pages.

Querya addresses this with a **document-only RAG pipeline**: answers are synthesized strictly from retrieved PDF chunks, validated fail-closed against verbatim chunk excerpts using deterministic source-key mapping, and replaced with an explicit refusal (`"I don't know based on the available college documents."`) whenever evidence is absent or unverifiable.

---

## 2. Key Features

- **Document-Grounded Chat (`POST /api/chat`):** Synthesizes answers strictly from retrieved campus excerpts with sequential `[1]`, `[2]` citations, expandable source cards, and source inspection modals showing both PDF page numbers and printed handbook page numbers.
- **Fail-Closed Safe Refusal:** Refuses explicitly on absent, out-of-scope, or unverified responses without fabricating facts or citations.
- **Knowledge Base Workspace (`GET /api/documents`):** Lists the `8` approved institutional documents (`110` pages, `123` chunks, `123` synced vectors) with search, type filtering, and manifest/hash-verified upload guards (`403` on unapproved PDFs).
- **Document Scope Filtering:** Allows restricting retrieval to selected documents in the chat composer.
- **Evaluation Dashboard & Human Review (`GET/POST /api/evaluations*`):** Houses the 30-case benchmark suite, separate upstream `api_error` tracking, manual reviewer annotations, and CSV export.
- **Local Persistence & Light/Dark UI:** Persists conversations and helpful/unhelpful feedback atomically in local JSON stores with distinct states for grounded answers, refusals, and upstream/network errors.

---

## 3. Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | React 19 (`^19.0.1`), TypeScript (`^7.0.2`), Vite (`^8.3.0`), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `motion` |
| **Backend API** | Express (`^4.21.2`), TypeScript (`tsx`), Multer (`^2.5.0`), `dotenv` (`^17.2.3`), origin-restricted CORS |
| **PDF Extraction & Chunking** | Mozilla PDF.js (`pdfjs-dist` `^6.5.438`) with visual Y/X layer reconstruction for overlapping PDFs, SHA-256 hashing, overlapping chunker |
| **Embeddings & Generation** | `@google/genai` (`^2.4.0`) — `gemini-embedding-001` (`768` dimensions) & `gemini-3.5-flash-lite` |
| **Retrieval & Persistence** | Hybrid cosine similarity (`0.78`) + synonym-aware lexical overlap (`0.22`), per-page diversity & cover/TOC adjustment, atomic JSON storage (`data/`) |
| **Testing & Type Checking** | Node.js test runner (`node:test` via `tsx --test`, **36/36** offline tests passing locally; `30/30` portable + `6` cleanly skipped without local PDFs/data), `tsc --noEmit` |

---

## 4. RAG Architecture & Data Flow

```mermaid
flowchart TD
    PDFs["8 Official KJSIEIT PDFs (knowledge_base/)"] --> Extract["PDF.js Extractor + Visual Layer Reconstruction"]
    Extract --> Chunk["Chunker (110 pages -> 123 coherent chunks)"]
    Chunk --> EmbedDoc["Gemini Embedding API (gemini-embedding-001, 768d)"]
    EmbedDoc --> Index["Local Vector Index (123 vectors in data/vector_index.json)"]

    User["User Question + Optional Document Filter"] --> Norm["Query Normalization (e.g. KJSIT -> KJSIEIT, pointer -> grade points)"]
    Norm --> EmbedQuery["Query Embedding (RETRIEVAL_QUERY)"]
    EmbedQuery --> Retrieve["Hybrid Retrieval (0.78 cosine + 0.22 lexical, topK=10, max 2/page, cover/TOC penalty)"]
    Index --> Retrieve
    Retrieve -->|"Below thresholds (0.35 semantic / 0.30 combined)"| Refusal["Safe Refusal Response"]
    Retrieve -->|"Qualified excerpts"| Prompt["Grounded Prompt (source_id only, no ref=[n], refusal turns filtered)"]
    Prompt --> Gemini["Gemini Generation (gemini-3.5-flash-lite, JSON Schema with citationKey)"]
    Gemini --> CiteVal["Fail-Closed Citation Validator (sourceId + quote + deterministic [citationKey] -> [1..N] + dedup)"]
    CiteVal -->|"Invalid marker / unsupported quote / refusal"| Refusal
    CiteVal -->|"Verified"| Answer["Grounded Answer + Source Cards ([1], [2])"]
```

---

## 5. Knowledge Base Preparation & Local Setup

### Prerequisites
- **Node.js** `>= 22.13.0` (verified on `v24.13.0`) and **npm**
- A **Google AI Studio Gemini API Key**

### Step-by-Step Setup
1. **Place the 8 official institutional PDFs** in [`knowledge_base/`](knowledge_base/README.md) (excluded from Git via [`.gitignore`](.gitignore) unless redistribution permission is granted):
   - `01+About+Institute.pdf`
   - `02+Programs+and+Departments.pdf`
   - `03+Academic+Processes.pdf`
   - `06+Examination++Policy.pdf`
   - `07+Handbook+Library+Manual+April+2022.pdf`
   - `08+Handbook+Training+and+Placement.pdf`
   - `09+Student+Welfare+policies.pdf`
   - `10++Infrastructure+Policy.pdf`
2. **Install dependencies:**
   ```powershell
   npm install
   ```
3. **Create `.env` from [`.env.example`](.env.example)** (never commit `.env` or expose `GEMINI_API_KEY`):
   ```powershell
   Copy-Item .env.example .env
   ```
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
   GEMINI_GENERATION_MODEL="gemini-3.5-flash-lite"
   GEMINI_EMBEDDING_MODEL="gemini-embedding-001"
   GEMINI_EMBEDDING_DIMENSIONS="768"
   APP_URL="http://localhost:3000"
   VITE_API_BASE_URL="http://localhost:8000"
   ```
4. **Extract and chunk PDFs offline** (zero Gemini API calls):
   ```powershell
   npm run ingest
   ```
5. **Generate and cache embeddings** (embeds only uncached/changed chunks in batches of 20):
   ```powershell
   npm run ingest -- --embed
   ```
6. **Start frontend (`http://localhost:3000`) and backend (`http://127.0.0.1:8000`) cleanly:**
   ```powershell
   npm run dev:all
   ```
   *(Optional debug logging for retrieval scores and validation reasons: `$env:QUERYA_RAG_DEBUG='1'; npm run dev:all`.)*

### Verified Commands ([`package.json`](package.json))

| Command | Purpose |
| :--- | :--- |
| `npm run dev:all` | Starts backend (`8000`) and frontend (`3000`) with port pre-flight & child-tree cleanup |
| `npm run ingest` | Offline PDF extraction & chunking across `knowledge_base/` |
| `npm run ingest -- --embed` | Syncs only missing/changed chunk embeddings via `gemini-embedding-001` |
| `npm run lint` | Runs TypeScript check (`tsc --noEmit`) |
| `npm test` | Runs offline tests (`36/36` passing locally; `30` portable + `6` local-PDF/corpus tests skipped cleanly on fresh clones) |
| `npm run build` | Builds Vite production bundle (`dist/`) |

---

## 6. Current Knowledge Base Statistics & Document Manifest

| Document Filename | PDF Pages (Empty) | Indexed Chunks | Vectors Synced | Primary Topics |
| :--- | :---: | :---: | :---: | :--- |
| `01+About+Institute.pdf` | 12 (0) | 12 | 12 | Institute overview, governance committees, admissions, induction |
| `02+Programs+and+Departments.pdf` | 16 (0) | 16 | 16 | UG/PG departments, intake, M.Tech AI, DAB/DQC/PAC |
| `03+Academic+Processes.pdf` | 15 (0) | 15 | 15 | Teaching-learning process, lab policies, discipline, anti-plagiarism |
| `06+Examination++Policy.pdf` | 5 (0) | 6 | 6 | CBCGS Scheme I (2021–22), 75% attendance, CA/ESE split, UG/PG grading |
| `07+Handbook+Library+Manual+April+2022.pdf` | 22 (0) | 24 | 24 | Circulation limits, Rs. 50 card replacement, reading room, digital library, alumni |
| `08+Handbook+Training+and+Placement.pdf` | 10 (0) | 11 | 11 | Placement rules, one-offer policy, Dream Company exception, contact email |
| `09+Student+Welfare+policies.pdf` | 26 (0) | 35 | 35 | Student council, clubs, cells, anti-ragging, DLLE grace marks |
| `10++Infrastructure+Policy.pdf` | 4 (0) | 4 | 4 | Estate Committee, work proposals, sealed quotation workflow |
| **Total** | **110 (0)** | **123** | **123** | **768-dim `gemini-embedding-001` index** |

---

## 7. Evaluation Methodology & Transparent Results

Querya separates **three distinct verification layers** without overwriting historical baselines:

### A. Original 30-Case Historical Benchmark (Preserved Unchanged)
Executed earlier on the initial 125-chunk corpus using `gemini-3.5-flash-lite` and saved unmodified in [`evaluations/evaluation-results.csv`](evaluations/evaluation-results.csv):
- **Result:** `30/30` executed (`0` API errors) — **`29` passed, `1` failed (`TC-006`)**, **96.7%** automated accuracy on that 30-question benchmark.
- **Category Breakdown:** Answer Correctness `10/11`, Document Grounding `6/6`, Citation Validity `4/4`, Refusal Behaviour `6/6`, Out-of-Scope Questions `3/3`.
- **Human Review (`2026-12-04`):** Recorded separately in [`evaluations/human-review-analysis.md`](evaluations/human-review-analysis.md) (approved by project owner). Confirmed `TC-006` answered the question asked (`85.00 and above`, Grade `O`, `10` grade points) and failed automated substring grading only because `"outstanding"` was absent; `TC-006` retains `failed` in the CSV.

> **Important Distinction:** The **96.7%** score belongs strictly to the original historical 30-case benchmark run and **does not represent measured live accuracy of the latest implementation**, nor does Querya claim 100% live accuracy.

### B. Post-Benchmark Engineering Improvements
Following live diagnostic testing on broader student phrasings, targeted reliability improvements were implemented and verified via **36/36 passing offline tests** (`npm test`; `30` portable unit/API tests + `6` local-corpus checks that skip cleanly if local PDFs/`data/` are absent):
1. **Student Query & Acronym Normalization:** Maps `KJSIT` → `KJSIEIT` (since 0 chunks mention `KJSIT` vs. 35 mentioning `KJSIEIT`), `pointer` → `grade points`, and domain synonym groups for broad queries (`rules`, `facilities`, `UG`/`PG`).
2. **Retrieval Diversity & Cover/TOC Adjustment:** Raised `retrievalTopK` to `10`, capped same-page overlap at `2` chunks in the primary ranking pass, and applied a `0.88` structural cover/TOC ordering factor (`isStructuralCoverOrTocChunk`) after threshold checks so cover/index pages do not displace policy rules.
3. **Deterministic `citationKey` Mapping:** Removed numeric `ref="[n]"` attributes from prompt chunks, required explicit `citationKey` bindings in structured JSON output, and converted `[citationKey]` deterministically to `[1]`, `[2]`, ... in first-mention order after fail-closed validation and overlap deduplication.
4. **PDF Layered Text Reconstruction & Selective Re-Ingestion:** Fixed visual Y/X row reconstruction in [`server/rag/pdfExtractor.ts`](server/rag/pdfExtractor.ts) for overlapping layers in `06+Examination++Policy.pdf` (pages 2–5), improving the index from `125` fragmented chunks to **`123` coherent chunks** while reusing **`118`** cached embeddings and generating only **`5`** new embeddings.
5. **Process & Port Lifecycle Hardening:** Added `SIGINT`/`SIGTERM` socket cleanup, `EADDRINUSE` handling, and pre-flight port checks/child-tree cleanup in [`scripts/dev-all.mjs`](scripts/dev-all.mjs) and [`server/index.ts`](server/index.ts).

### C. Subsequent Controlled Live Regression Runs
Recorded transparently in [`evaluations/rag-regression-results.md`](evaluations/rag-regression-results.md):
- **Run #1 (pre-`citationKey`, pre-re-ingestion):** `1 PASS`, `1 PARTIAL PASS`, `1 FAIL`, `1 API BLOCKED (503)`, `3 NOT RUN`. Exposed `ref="[n]"` citation-index confusion (`[5]` mismatch on Q2, `[3]`/`[4]` swap on Q3).
- **Run #2 (post-`citationKey` & cover/TOC ranking, pre-re-ingestion):** **`4 PASS`** (Q3, Q4, Q5, Q7), **`1 PARTIAL PASS`** (Q1 — accurate citations & UG table, PG row alignment defect), **`2 FAIL`** (Q2, Q6 — strict validator rejected non-contiguous/fragmented PDF excerpts).
- **Run #3 (post-visual PDF reconstruction on `123`-chunk KB):** **`1 PASS`** (Q2 examination rules passed cleanly with p.2 & p.3 citations), **`1 PARTIAL PASS`** (Q1 — UG 9/9 rows exact, PG p.5 fell outside top-10), **`1 FAIL`** (Q3 — validator rejected non-verbatim p.4 excerpt), **`1 API BLOCKED (503)`** (Q4), **`3 NOT RUN`** (Q5–Q7 halted on `503`).

---

## 8. Known Limitations

- **Historical Source Documents:** PDFs reflect older manual editions (`2021–2022`) and may not match current college circulars.
- **Broad Grading Retrieval Sensitivity:** After re-chunking `06+Examination++Policy.pdf`, pages 4–5 inherited a narrower section heading (`1.3.2 ESE`), which reduced lexical matching for broad `"grading system"` queries and caused PG page `5` to drop outside top-10 in Run #3 Q1.
- **Strict Verbatim Table Citation Sensitivity:** When Gemini summarizes or skips intermediate rows inside one quote string across structured tables (Run #3 Q3), fail-closed validation rejects the response as a safe refusal rather than risking unverified paraphrases.
- **Intermittent Free-Tier API Errors:** Free-tier `gemini-3.5-flash-lite` can return transient `HTTP 503` errors (observed in Run #1 and Run #3 Q4).
- **No OCR / Limited Corpus / No Production-Scale Eval:** Scanned image-only PDFs are not OCR'd; knowledge covers only these 8 institutional PDFs; evaluation consists of the 30-case benchmark, 3 targeted 7-question regression runs, and 35 offline tests rather than production-scale traffic testing.

---

## 9. Responsible AI, Security & Privacy

- **Server-Side Secrets Only:** `GEMINI_API_KEY` stays strictly in Node.js (`server/config.ts`), is never injected into Vite client bundles, and error utilities redact key patterns.
- **Strict Grounding & Honest Failure Modes:** Every inline marker and excerpt is verified programmatically (`validationFailed` triggers fail-closed refusal; upstream API errors are displayed separately from document-insufficiency refusals).
- **Prompt Injection Defense:** User questions, history (with prior refusals filtered out), and document excerpts are isolated in explicit XML tags marked untrusted data.
- **Privacy & Repository Hygiene:** Zero student PII or account credentials are stored; `.env*`, `/data/`, `knowledge_base/*.pdf`, local backups, and archive files are excluded via [`.gitignore`](.gitignore).

---

## 10. Demo Video & Screenshots

- **Walkthrough Demo Video (Stream Online):** [Watch on Google Drive](https://drive.google.com/file/d/1jtmEHwLrYaz_5vsG6aP9dfcE7GJ9f7L4/view?usp=sharing)
- **Repository Video File (Download):** [`demo/querya-demo.mp4`](demo/querya-demo.mp4) (`8.46 MiB`, H.264/AAC, `1278x592`, `2m 35s`)

All 8 UI screenshots are stored in [`screenshots/`](screenshots/):

- [`screenshots/chat-grounded-answer.png`](screenshots/chat-grounded-answer.png) — Grounded answer with citation cards (Light mode; captured prior to citation-dedup & `123`-chunk update)
- [`screenshots/chat-dark-mode.png`](screenshots/chat-dark-mode.png) — Grounded answer with citation cards (Dark mode; captured prior to citation-dedup & `123`-chunk update)
- [`screenshots/chat-refusal-state.png`](screenshots/chat-refusal-state.png) — Out-of-scope safe refusal card (Light mode)
- [`screenshots/chat-refusal-dark.png`](screenshots/chat-refusal-dark.png) — Out-of-scope safe refusal card (Dark mode)
- [`screenshots/knowledge-base-upload.png`](screenshots/knowledge-base-upload.png) — Knowledge Base upload & filtering workspace
- [`screenshots/knowledge-base.png`](screenshots/knowledge-base.png) — Updated Knowledge Base list showing `06 Examination Policy.pdf` at `5 pages, 6 chunks, 6 vectors indexed` (`123` total chunks)
- [`screenshots/evaluations-dashboard.png`](screenshots/evaluations-dashboard.png) — Original 30-case historical benchmark dashboard (`96.7%`, `29/30`, pre-regression baseline)
- [`screenshots/evaluation-test-cases.png`](screenshots/evaluation-test-cases.png) — Evaluation test cases table (`TC-001`–`TC-030`)

---

## 11. Additional Documentation

- [Project Engineering Report (`PROJECT_REPORT.md`)](PROJECT_REPORT.md)
- [30-Case Historical Benchmark CSV (`evaluations/evaluation-results.csv`)](evaluations/evaluation-results.csv)
- [Owner-Approved Human Review (`evaluations/human-review-analysis.md`)](evaluations/human-review-analysis.md)
- [Live RAG Regression Runs #1–#3 (`evaluations/rag-regression-results.md`)](evaluations/rag-regression-results.md)
