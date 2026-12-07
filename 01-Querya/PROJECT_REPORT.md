# Querya: AI-Powered Grounded Campus FAQ Assistant — Internship Project Report

**Project Title:** Querya — Citation-First RAG Campus Assistant  
**Target Domain:** K. J. Somaiya Institute of Engineering and Information Technology (KJSIEIT / KJSIT) Policy & Handbook Documents  
**Models:** `gemini-3.5-flash-lite` (generation), `gemini-embedding-001` (`768` dimensions, retrieval)  
**Notice:** Independent student AI engineering internship portfolio project (not an official institutional service).

---

## 1. Problem Statement

Students and faculty frequently search across multi-page institutional handbooks—covering examinations, grading, library circulation, training and placements, student welfare, academic processes, and infrastructure—for day-to-day policy answers. Manual searching across eight separate PDFs is time-consuming, while ungrounded general-purpose LLMs often invent institutional policies, merge rules from other universities, or fail to cite verifiable source pages.

---

## 2. Project Objective

Design, implement, evaluate, and empirically debug a full-stack Retrieval-Augmented Generation (RAG) web assistant that:
1. Indexes the **8 approved KJSIEIT institutional PDFs** locally (`110` PDF pages, `123` coherent chunks, `123` synced `768d` vectors) without external web search.
2. Grounds answers strictly in retrieved document excerpts with verifiable inline `[1]`, `[2]` citations, PDF page numbers, printed page labels, and verbatim quotes.
3. Fails closed with an explicit refusal (`"I don't know based on the available college documents."`) whenever evidence is missing, out-of-scope, or fails citation validation.
4. Measures reliability transparently via a 30-case historical benchmark, offline deterministic regression tests (`36/36`), controlled live regression diagnostics (Runs #1–#3), and owner-approved human review.

---

## 3. Approach & System Implementation

Querya separates **local institutional memory** (PDF extraction, chunking, SHA-256 caching, and JSON vector indexing) from **controlled LLM synthesis** (`gemini-3.5-flash-lite`):

- **Frontend (`src/`):** React 19 + TypeScript + Vite + Tailwind CSS v4 workspace on port `3000`, communicating over typed REST endpoints (`src/services/queryaApi.ts`) with light/dark modes, citation cards, source viewer modals, knowledge base inspection, and an interactive evaluations dashboard.
- **Backend (`server/`):** Express + TypeScript API on `127.0.0.1:8000` with origin-restricted CORS (`http://localhost:3000`), server-only `GEMINI_API_KEY` handling, request validators (`server/utils/validation.ts`), atomic temp-file JSON persistence (`server/storage/jsonStore.ts`), and bounded retry/rate-limit handling (`server/utils/retry.ts`, `server/utils/errors.ts`).
- **Process Lifecycle Hardening:** `scripts/dev-all.mjs` performs port `8000`/`3000` pre-flight conflict checks and terminates only its own child trees (`taskkill /T /F` on Windows), paired with `SIGINT`/`SIGTERM` socket cleanup in `server/index.ts` and skip-unchanged writes in `server/rag/ingestion.ts` to prevent `EADDRINUSE` and `EPERM` lock races during development reloads.

---

## 4. Retrieval, Prompting, Citation Validation & Refusal Methodology

### A. Retrieval & Ranking (`server/rag/retrieval.ts`, `server/config.ts`)
- **Query Normalization:** `normalizeStudentQuery` translates student acronyms/slang without inventing facts (e.g., `KJSIT` → `KJSIEIT`, `pointer` → `grade points`, `O grade` → `letter grade O`, `attendence` → `attendance`, `%` → `percent`).
- **Hybrid Scoring:** Candidate chunks are ranked by `0.78 * cosineSimilarity + 0.22 * lexicalScore`, where `computeLexicalScore` expands domain synonym groups (`rules`/`policy`/`compulsory`, `facilities`/`digital`/`library`/`wi-fi`, `UG`/`B.Tech`, `PG`/`M.Tech`) and normalizes spaced PDF headers (`K J S I E I T`).
- **Thresholds & Diversity:** Gated strictly at `minSemanticScore = 0.35` and `minCombinedScore = 0.30` with `retrievalTopK = 10` and a primary-pass cap of `2` chunks per PDF page so single-page overlap does not crowd out multi-page evidence (such as UG p.4 and PG p.5 grading tables). A gentle `0.88` structural cover/TOC ranking multiplier (`isStructuralCoverOrTocChunk`) deprioritizes cover pages and index tables without ever globally banning pages 1–2.

### B. Prompt Design (`server/rag/geminiService.ts`)
- **Isolation & Injection Defense:** System instructions restrict answers to `<official_college_excerpts>` and mark `<user_question>`, `<conversation_context>`, and `<document_excerpt>` as untrusted data. Prior `status: 'refusal'` assistant turns are excluded from `<conversation_context>` to prevent multi-turn refusal contagion.
- **Unambiguous Source Identifiers:** Input chunks expose only `source_id`, `document`, `pdf_page`, and `printed_page` (no numeric `ref="[n]"` tags). Structured JSON (`RESPONSE_SCHEMA`) requires `{ status, answer, citations: [{ citationKey, sourceId, excerpt }] }` with row-by-row table comparison instructions and zero hardcoded grading numbers.

### C. Fail-Closed Citation Validation (`server/rag/citationValidator.ts`)
- **Explicit Key Resolution:** Rejects malformed entries, duplicate `citationKey`s, unknown `sourceId`s, and unsupported excerpts (`isQuoteSupportedInChunk` with Unicode dash and PDF bullet normalization, preserving contiguous matching).
- **Strict Marker Preservation:** Every inline `[token]` in `answer` must resolve to a verified `citationKey` (or unambiguous `sourceId`); unmatched markers (such as `[5]`) are **never** silently removed—they trigger immediate fail-closed refusal (`validationFailed: true`).
- **Deterministic Renumbering & Deduplication:** Valid overlapping citations on the same document page merge (keeping the longer excerpt), remaining citations are ordered by first appearance in `answer`, and inline markers convert deterministically to `[1]`, `[2]`, etc.

> **Important Grounding Caveat:** Strict citation verification substantially reduces fabricated sources and unsupported statements, **but cannot guarantee full factual correctness or eliminate all LLM hallucinations or misreadings**. For example, in Live Run #2 Q1, the model cited valid chunks on pages 3–5 yet mis-aligned PG percentage rows from a vertically split PDF table before PDF visual reconstruction was implemented.

### D. Refusal Behaviour
- **Two Refusal Paths:** (1) Retrieval gate returns zero chunks above `0.35`/`0.30` (zero LLM call made); (2) Gemini returns `status: "refusal"` or `validateModelResponse` fails closed → outputs `"I don't know based on the available college documents."` with `citations: []`. Technical `429`/`502`/`503`/`504` errors are surfaced separately as error cards rather than false refusals.

---

## 5. Engineering Journey (Chronological Iteration & Investigation)

1. **Initial RAG Implementation & 30-Question Historical Benchmark (`29/30`, `96.7%`):** Built PDF.js extraction, chunking, `gemini-embedding-001` indexing (`125` chunks), hybrid retrieval, and sequential 30-case evaluation (`TC-001`–`TC-030`). Recorded `29/30` passed, `1` failed (`TC-006`), `0` API errors in [`evaluations/evaluation-results.csv`](evaluations/evaluation-results.csv).
2. **Query Normalization & Retrieval Diversity:** Diagnosed why student queries like `"KJSIT"` (`0/125` chunks vs. `35` for `"KJSIEIT"`), `"10 pointer"`, `"examination rules"`, and `"facilities"` refused unnecessarily; added acronym/concept normalization, raised `retrievalTopK` to `10`, added a `2`-chunk/page primary cap, normalized Unicode dashes/bullets in citation checks, and filtered refusal turns out of prompt history.
3. **Stale Backend Process & Port Management Fixes:** Investigated recurring `EADDRINUSE` (`127.0.0.1:8000`) and `documents.json` `EPERM` rename errors in watch logs; added port pre-flight checks and child-tree cleanup in `scripts/dev-all.mjs`, HTTP graceful shutdown in `server/index.ts`, and metadata skip-when-unchanged logic in `server/rag/ingestion.ts`.
4. **Citation Index Mismatch Diagnosis (Live Run #1):** Executed controlled live verification (`QUERYA_RAG_DEBUG=1`). `[RAG VALIDATION]` revealed Q2 (`What are the examination rules?`) answered `complete` but failed closed because Gemini wrote `[5]` (copying prompt `<document_excerpt ref="[5]">`) while returning `<5` citations; Q3 swapped `[3]` and `[4]` for the same reason.
5. **Deterministic `citationKey` Architecture:** Eliminated `ref="[n]"` from prompt chunks, added `citationKey` to `RESPONSE_SCHEMA`, and built deterministic `[citationKey]` → `[1..N]` first-appearance conversion in `citationValidator.ts`.
6. **Structural Cover/TOC Ranking Adjustment:** Added content-pattern detection (`isStructuralCoverOrTocChunk`) scaling cover pages (`p.1`) and index pages (`Sr. No. / Page No.`) by `0.88` after threshold gating, moving `p.3`/`p.9` policy chunks above boilerplate without globally banning pages 1–2.
7. **PDF Overlapping Text-Layer Reconstruction (`pdfExtractor.ts`):** Audited raw `pdfjs-dist` item coordinates across all 8 PDFs and discovered **98 overlapping `(x, y)` runs** uniquely inside `06+Examination++Policy.pdf` (pages 2–5), which had split `Percentage of Marks` vertically above UG/PG grade columns and broken `p.3` headings/rules across 3 layers (`0` overlapping runs across the other 7 PDFs). Implemented conditional visual Y-row grouping (`|Δy| <= 3.5`), X-sorting, and X-overlap deduplication/merging (`hasOverlappingTextLayers`).
8. **Selective Re-Ingestion (`125` → `123` Coherent Chunks):** Re-extracted the corpus cleanly after backing up `data/` outside tracked Git files; all 7 non-layered PDFs remained byte-for-byte identical, while `06+Examination++Policy.pdf` consolidated from `8` fragmented chunks into `6` aligned chunks (`123` total across `110` pages).
9. **Selective Vector Sync (`118` Reused + `5` Newly Embedded):** Ran `tsx server/scripts/ingest.ts --force --embed`; reused `118` cached vectors (`117` from the 7 unchanged PDFs + `1` cover chunk) and generated only **`5` new embeddings** in `1` API request (`0` failures, `123/123` vectors synced).
10. **Three Controlled Live Regression Runs:** Documented all three live runs transparently in [`evaluations/rag-regression-results.md`](evaluations/rag-regression-results.md) to measure actual progress and expose remaining gaps honestly.

---

## 6. Evaluation Results, Failures & Measurements

### A. Original 30-Case Benchmark (Historical Baseline — Unmodified)
Saved in [`evaluations/evaluation-results.csv`](evaluations/evaluation-results.csv) (`gemini-3.5-flash-lite` on initial `125`-chunk index):
- **Executed:** `30 / 30` (`0` API errors) — **`29` passed, `1` failed (`TC-006`), `96.7%` automated benchmark accuracy**.
- **Breakdown:** Answer Correctness `10/11`, Document Grounding `6/6`, Citation Validity `4/4`, Refusal Behaviour `6/6`, Out-of-Scope `3/3`.
- **Failure Analysis:** `TC-006` accurately returned `"85.00 and above, and 10 grade points [1]"` for UG Letter Grade `O` but omitted `"outstanding"` from the Performance column; `TC-008` omitted inline `[1]` despite returning a verified citation object; `TC-005` cited overlapping same-page chunks `[1, 2]`.

### B. Owner-Approved Human Review (`2026-12-04`)
Recorded separately in [`evaluations/human-review-analysis.md`](evaluations/human-review-analysis.md) and approved by the project owner on `2026-12-04`:
- Retained `TC-006` as `failed` and preserved `96.7%` in the original CSV without manual score override.
- Documented `TC-006` keyword-grading rigidity, `TC-008` formatting omission, `TC-005` overlapping citations, and `0` hallucinated claims across all 30 responses.

### C. Live Diagnostic Regression Progression (Runs #1–#3, 7 Target Queries)

| Metric / Case | Run #1 *(Baseline Debug)* | Run #2 *(Post `citationKey` & Cover/TOC)* | Run #3 *(Post PDF Visual Fix, `123` Chunks)* |
| :--- | :--- | :--- | :--- |
| **Q1** Grading at KJSIT | **PASS** *(3 citations)* | **PARTIAL PASS** *(PG D/E/P/F misaligned)* | **PARTIAL PASS** *(UG 9/9 exact; PG p.5 dropped outside top-10)* |
| **Q2** Examination rules | **FAIL** *(`[5]` marker out of range)* | **FAIL** *(fragmented `p3_c2` quote mismatch)* | **PASS** *(p.2 + p.3 rules & verbatim quotes verified)* |
| **Q3** UG vs PG grading | **PARTIAL PASS** *(P/F only; `[3]`/`[4]` swapped)* | **PASS** *(D/E/P/F diffs + `[1]`→p.4, `[2]`→p.5)* | **FAIL** *(validator rejected non-verbatim p.4 table quote)* |
| **Q4** Library rules | **API BLOCKED** *(`HTTP 503`)* | **PASS** *(4 citations p.13, p.12, p.10)* | **API BLOCKED** *(`HTTP 503`)* |
| **Q5** College facilities | **NOT RUN** | **PASS** *(4 citations `07` p.4/12/17, `01` p.3)* | **NOT RUN** |
| **Q6** 10 pointer % marks | **NOT RUN** | **FAIL** *(split-column quote rejected)* | **NOT RUN** |
| **Q7** Apple stock price | **NOT RUN** | **PASS** *(strict refusal)* | **NOT RUN** |
| **Totals** | `1 PASS, 1 PARTIAL, 1 FAIL, 1 503, 3 NOT RUN` | `4 PASS, 1 PARTIAL, 2 FAIL` | **`1 PASS, 1 PARTIAL PASS, 1 FAIL, 1 API BLOCKED, 3 NOT RUN`** |

### D. Offline Software Verification (Current Frozen State)
- `npm run lint` (`tsc --noEmit`): **Passed** (`0` errors).
- `npm test`: **36 / 36 passed** locally (`30` portable tests + `6` local-PDF/vector tests that cleanly skip on fresh clones when excluded institutional PDFs/`data/` are absent).
- `npm run build` (`vite build`): **Passed**.

---

## 7. Responsible AI Safeguards

- **Document-Only Framing & Disclaimers:** UI and documentation explicitly clarify that Querya relies on historical college PDFs (`2021–2022`) and is not an authoritative institutional notice board.
- **Fail-Closed Grounding & Error Transparency:** Unverified quotes, bad source IDs, and unmatched citation markers fail closed into refusal rather than passing ungrounded answers; upstream API `429`/`503` errors are separated cleanly from document refusals.
- **Prompt Injection Defense & Secret Protection:** XML untrusted-data boundaries isolate user and document text; `GEMINI_API_KEY` stays strictly server-side with automatic log redaction and `.gitignore` exclusion.
- **Privacy & IP Hygiene:** No student login or PII is stored; institutional PDFs, vector indexes, runtime conversations, and debug artifacts are excluded from Git tracking.

---

## 8. Remaining Limitations & Future Work

1. **Historical Institutional Documents:** Source PDFs (`2021–2022`) may not reflect current academic policies or circulars.
2. **Retrieval Sensitivity for Broad Grading Queries:** Re-chunked `p.4`/`p.5` of `06+Examination++Policy.pdf` inherited `[Section: 1.3.2 END SEMESTER EXAMINATION (ESE):]` via `carriedHeading`, lowering lexical match on `"grading system"` and allowing `p.5` to drop outside top-10 in Run #3 Q1.
3. **Occasional Omission of Relevant PG Grading Information:** Directly resulting from `p.5` dropping below top-10 when `p.4` and `p.3` alone are retrieved.
4. **Non-Verbatim Table Excerpts Causing Safe Refusals:** When the LLM skips rows or flattens multi-line table headers into one excerpt (Run #3 Q3), strict substring verification triggers safe but unnecessary refusal.
5. **Intermittent Gemini `HTTP 503` Errors:** Observed twice at Q4 under free-tier `gemini-3.5-flash-lite` quota/capacity conditions.
6. **Limited Document Coverage & No OCR:** Covers only 8 approved PDFs; image-only scans are skipped without OCR.
7. **No Production-Scale Evaluation:** Validated on 30 benchmark cases, 3 targeted 7-question diagnostic runs, and 36 offline tests rather than multi-user production workloads.

**Recommended Next Improvements (Future Work):**
- Update `chunker.ts` heading carryover so table sections (`Letter Grade and Grade Point Allocation...`) retain accurate headings and boost lexical recall on `p.4`/`p.5`.
- Add document-title metadata awareness into lexical scoring without weakening vector thresholds.
- Allow multi-excerpt row citations or table-header normalization when comparing grading scales, and replace JSON files with SQLite/pgvector for multi-user deployment.

---

## 9. References

- KJSIEIT Official Handbooks (local `knowledge_base/`): `01+About+Institute.pdf`, `02+Programs+and+Departments.pdf`, `03+Academic+Processes.pdf`, `06+Examination++Policy.pdf`, `07+Handbook+Library+Manual+April+2022.pdf`, `08+Handbook+Training+and+Placement.pdf`, `09+Student+Welfare+policies.pdf`, `10++Infrastructure+Policy.pdf`.
- Evaluation Artifacts: [`evaluations/evaluation-results.csv`](evaluations/evaluation-results.csv), [`evaluations/human-review-analysis.md`](evaluations/human-review-analysis.md), [`evaluations/rag-regression-results.md`](evaluations/rag-regression-results.md).
- Google Gen AI SDK (`@google/genai` `^2.4.0`) & Mozilla PDF.js (`pdfjs-dist` `^6.5.438`).
