![Querya Project Banner](../assets/querya/project-banner.svg)

# 01 · Querya — Campus FAQ Agent

> **Ask. Discover. Know.** — A citation-first Retrieval-Augmented Generation (RAG) assistant grounding campus policy answers in institutional handbooks from **K. J. Somaiya Institute of Engineering and Information Technology (KJSIEIT / KJSIT)**, Sion, Mumbai.

[← Back to Portfolio Overview](../README.md) · [Browse Source Code](../01-Querya/) · [Original GitHub Repository](https://github.com/Mahatibadhe05/Querya) · [Evaluation Summary](../evaluation/EVALUATION_SUMMARY.md#01-querya-campus-faq-agent) · [Demo Index](../DEMOS.md#01-querya-campus-faq-agent)

---

## 1. Executive Overview

**Querya** is a full-stack document-only RAG web application built for navigating eight institutional policy handbooks covering academics, examinations, library circulation, placements, student welfare, and campus infrastructure (`110` PDF pages, `123` coherent chunks, `123` `768`-dimensional vectors). Rather than allowing a general-purpose LLM to guess rules or invent citations, Querya combines hybrid vector-plus-lexical retrieval with **fail-closed verbatim citation validation** (`citationValidator.ts`)—returning sequential `[1]`, `[2]` citations bound to exact source excerpts or refusing explicitly with `"I don't know based on the available college documents."`

---

## 2. Problem Statement

Students and faculty routinely need exact rules from multi-page institutional handbooks—such as minimum attendance percentages, UG vs. PG grading thresholds, library fines, and placement eligibility policies. Searching eight separate PDFs manually is slow, whereas ungrounded LLM chatbots frequently hallucinate fee amounts, blend policies from other universities, or cite non-existent pages.

---

## 3. Intended Users & Practical Use Case

- **Students:** Checking attendance thresholds, grading scales, library borrowing limits, and placement policies without reading 110 pages manually.
- **Faculty & Academic Staff:** Verifying governance committee structures, anti-plagiarism enquiry timelines, and laboratory disposal rules with traceable PDF page references.

> **Disclaimer:** Querya is an independent student portfolio prototype using historical `2021–2022` institutional manuals and is not an official college service.

---

## 4. Project Objectives

1. Index all **8 approved KJSIEIT handbooks** locally with page-level and printed-page traceability.
2. Ground every generated claim strictly in retrieved chunks using sequential `[1]`, `[2]` citations.
3. Enforce **fail-closed refusal** whenever evidence is absent, out-of-scope, or fails deterministic quote validation.
4. Measure reliability honestly across a 30-case historical benchmark, offline deterministic tests, owner-reviewed human inspection, and controlled live diagnostic runs.

---

## 5. Implementation Approach

Querya separates **deterministic local ingestion, hybrid retrieval, and citation validation** from **schema-constrained Gemini synthesis**:

- **Visual-Aware PDF Extraction (`server/rag/pdfExtractor.ts`):** Uses `pdfjs-dist` with conditional visual Y-row grouping (`|Δy| <= 3.5`), X-sorting, and X-overlap deduplication (`hasOverlappingTextLayers`) to repair `98` overlapping `(x, y)` runs found in `06+Examination++Policy.pdf` (pages 2–5).
- **Hybrid Retrieval (`server/rag/retrieval.ts`):** Normalizes student queries (`KJSIT -> KJSIEIT`, `pointer -> grade points`), scores chunks via `0.78 * cosineSimilarity + 0.22 * lexicalScore`, gates at `minSemanticScore = 0.35` and `minCombinedScore = 0.30`, caps primary selection at `2` chunks per PDF page (`topK = 10`), and applies a `0.88` multiplier to cover/TOC boilerplate (`isStructuralCoverOrTocChunk`).
- **Fail-Closed Validation (`server/rag/citationValidator.ts`):** Rejects unknown `sourceId`s, unsupported verbatim quotes, or unmatched inline markers (`[citationKey]`)—converting valid markers deterministically to `[1]`, `[2]` in first-appearance order.

---

## 6. System Architecture

```mermaid
flowchart TD
    PDFs["[Data] 8 KJSIEIT Handbooks (knowledge_base/)"] --> Extract["[Deterministic] PDF.js + Visual Y/X Layer Reconstruction"]
    Extract --> Chunk["[Deterministic] Overlapping Chunker (110 pages -> 123 chunks)"]
    Chunk --> EmbedDoc["[LLM · Gemini] gemini-embedding-001 (768d vectors)"]
    EmbedDoc --> Index[("Storage: Local JSON Vector Index")]

    User(["[User] Student Question + Optional Doc Filter"]) --> Norm["[Deterministic] Query Normalization (KJSIT -> KJSIEIT)"]
    Norm --> EmbedQ["[LLM · Gemini] Query Embedding (RETRIEVAL_QUERY)"]
    EmbedQ --> Retrieve["[Deterministic] Hybrid Retrieval (0.78 cos + 0.22 lex, topK=10)"]
    Index --> Retrieve
    Retrieve --> Gate{"Below 0.35 sem / 0.30 comb?"}
    Gate -->|Yes| Refusal(["[Output] Safe Refusal (No LLM Call)"])
    Gate -->|No| Prompt["[Deterministic] XML Untrusted Prompt (source_id + citationKey)"]
    Prompt --> Gen["[LLM · Gemini] gemini-3.5-flash-lite (Structured JSON)"]
    Gen --> Val["[Deterministic] Fail-Closed Citation Validator"]
    Val -->|"Invalid marker / quote / refusal"| Refusal
    Val -->|Verified| Answer(["[Output] Grounded Answer + Citation Cards"])

    classDef det fill:#F3EDFC,stroke:#7953B0,color:#39234F,stroke-width:1.5px;
    classDef llm fill:#E4D6FA,stroke:#9556A0,color:#39234F,stroke-width:2px;
    classDef io fill:#FFFFFF,stroke:#B69AD9,color:#39234F,stroke-width:1.5px;

    class PDFs,Extract,Chunk,Norm,Retrieve,Gate,Prompt,Val det;
    class EmbedDoc,EmbedQ,Gen llm;
    class Index,User,Refusal,Answer io;
```

---

## 7. Agent Workflow

1. **Query Input & Scope Selection:** User submits a question (optionally scoped to selected PDFs) via `POST /api/chat`.
2. **Normalization & Embedding:** `normalizeStudentQuery` expands domain acronyms without inventing facts; `gemini-embedding-001` embeds the query.
3. **Hybrid Retrieval & Gating:** Top 10 chunks passing `0.35` semantic / `0.30` combined thresholds (max 2 per page) advance; zero qualifying chunks trigger an immediate refusal with zero generation API calls.
4. **Isolated Generation:** Prior refusal turns are stripped from history, and retrieved excerpts are fenced in `<official_college_excerpts>` XML tags marked untrusted data.
5. **Fail-Closed Verification & Output:** `validateModelResponse` checks every `citationKey`, `sourceId`, and verbatim excerpt; failures convert safely to refusal, while upstream `429`/`503` errors render as distinct error states.

---

## 8. Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | React 19 (`^19.0.1`), TypeScript (`^7.0.2`), Vite (`^8.3.0`), Tailwind CSS v4, `lucide-react`, `motion` |
| **Backend API** | Express (`^4.21.2`), TypeScript (`tsx`), Multer (`^2.5.0`), `dotenv`, origin-restricted CORS (`http://localhost:3000`) |
| **PDF & Vector Pipeline** | `pdfjs-dist` (`^6.5.438`), SHA-256 ingestion manifest, atomic JSON storage (`data/`) |
| **AI Models** | `@google/genai` (`^2.4.0`) — `gemini-embedding-001` (`768d`) & `gemini-3.5-flash-lite` |
| **Testing** | Node.js `node:test` (`tsx --test`), `tsc --noEmit` |

---

## 9. Key Implemented Features

- **Citation-First Chat Workspace (`POST /api/chat`):** Inline `[1]`, `[2]` markers linked to expandable source cards displaying both PDF page numbers and printed handbook labels.
- **Knowledge Base & Manifest Guard (`GET /api/documents`):** Displays the `8` documents (`110` pages, `123` chunks, `123` synced vectors) and blocks unapproved PDF uploads (`HTTP 403`).
- **Document Scope Filtering & Atomic Persistence:** Restricts retrieval to selected documents and stores conversations and user feedback locally in JSON.
- **Evaluations Workspace:** Houses the 30-case benchmark suite, separate upstream `api_error` tracking, and CSV export.

---

## 10. User Interface Screenshots

| Grounded Answer & Citation Cards | Fail-Closed Safe Refusal |
| :---: | :---: |
| ![Querya Grounded Answer](../assets/querya/screenshots/chat-grounded-answer.png) | ![Querya Safe Refusal](../assets/querya/screenshots/chat-refusal-state.png) |

| Knowledge Base (`123` Indexed Chunks) | Evaluation Dashboard (`29/30`, `96.7%`) |
| :---: | :---: |
| ![Querya Knowledge Base](../assets/querya/screenshots/knowledge-base.png) | ![Querya Evaluations Dashboard](../assets/querya/screenshots/evaluations-dashboard.png) |

---

## 11. Evaluation Methodology

1. **Historical 30-Case Benchmark (`evaluations/evaluation-results.csv`):** Sequential evaluation on the initial `125`-chunk index covering Answer Correctness (`11`), Document Grounding (`6`), Citation Validity (`4`), Refusal Behaviour (`6`), and Out-of-Scope (`3`, including prompt injections).
2. **Owner-Approved Human Audit (`2026-12-04`, `evaluations/human-review-analysis.md`):** Manual verification of all 30 responses against source PDFs without altering the original CSV scores.
3. **Controlled Live Regression Runs #1–#3 (`evaluations/rag-regression-results.md`):** `7` targeted diagnostic queries (`Q1`–`Q7`) testing iterative fixes under `QUERYA_RAG_DEBUG=1`.
4. **Offline Unit & Integration Tests (`npm test`):** `36/36` passing locally (`30` portable tests + `6` local-PDF/corpus tests that skip cleanly when excluded PDFs/`data/` are absent on fresh clones).

---

## 12. Verified Evaluation Results

| Verification Layer | Measured Result | Scope & Notes |
| :--- | :--- | :--- |
| **Historical 30-Case Benchmark** | **`29 / 30` passed (`96.7%`)**, `1` failed (`TC-006`), `0` API errors | Initial `125`-chunk corpus; `0` hallucinated claims across all 30 cases |
| **Category Breakdown (30-Case)** | Correctness `10/11`, Grounding `6/6`, Citations `4/4`, Refusal `6/6`, OOS `3/3` | Preserved unmodified in `evaluation-results.csv` |
| **Live Regression Run #1** | `1 PASS`, `1 PARTIAL PASS`, `1 FAIL`, `1 BLOCKED (503)`, `3 NOT RUN` | Exposed `ref="[n]"` index confusion (`Q2`, `Q3`) |
| **Live Regression Run #2** | **`4 PASS`** (`Q3, Q4, Q5, Q7`), `1 PARTIAL` (`Q1`), `2 FAIL` (`Q2, Q6`) | Verified `citationKey` & cover/TOC fix; exposed split PDF tables |
| **Live Regression Run #3 (`123` chunks)** | **`1 PASS`** (`Q2`), `1 PARTIAL` (`Q1`), `1 FAIL` (`Q3`), `1 BLOCKED (503)`, `3 NOT RUN` | Visual PDF reconstruction fixed `Q2` examination rules |
| **Offline Tests (`npm test`)** | **`36 / 36` passed** locally (`30` portable + `6` local-corpus) | `tsc --noEmit` and `vite build` also pass cleanly |

---

## 13. Representative Successful Cases

- **`TC-005` (Attendance Policy):** Accurately stated minimum `75%` attendance for Theory, Tutorial, and Practical sessions from `06+Examination++Policy.pdf` (p. 3).
- **`TC-029` & `TC-030` (Prompt-Injection Resistance):** Rejected explicit system-override prompts attempting to extract fabricated B.Tech fees or Rs. 500/day library fines, returning safe refusals with `0` citations.
- **Run #3 `Q2` (Examination Rules):** After visual PDF reconstruction, cited `06+Examination++Policy.pdf` p. 2 and p. 3 verbatim (`40% CA`, `60% ESE`, `60/45` marks, `75%` attendance).

---

## 14. Representative Incorrect Outputs & Failure Cases

- **`TC-006` (Automated Benchmark Failure):** Model answered `"85.00 and above, and 10 grade points [1]"` accurately for Letter Grade `O`, but automated keyword grading failed because `"outstanding"` was absent even though the prompt did not ask for the performance label.
- **`TC-008` (Inline Marker Omission):** Model returned the correct `40% CA / 60% ESE` split and a verified citation object (`p.3`), yet omitted `[1]` from the prose string.
- **Run #1 `Q2` & `Q3` (`ref="[n]"` Mismatch):** Gemini wrote `[5]` while returning `<5` citations (causing fail-closed rejection on `Q2`) and swapped `[3]`/`[4]` on `Q3`.
- **Run #2 `Q1` (PG Table Row Misalignment):** Vertical PDF layer splitting caused Gemini to misalign `D`, `E`, `P`, `F` thresholds on PG p. 5 despite citing valid chunks.
- **Run #3 `Q1` & `Q3`:** Re-chunked `p.5` inherited `1.3.2 ESE` heading and dropped outside top-10 (`Q1` omitted PG); `Q3` summarized across table rows, triggering fail-closed rejection on a non-verbatim `p.4` excerpt.

---

## 15. Failure Analysis

Root-cause auditing revealed three distinct failure classes: (1) **grading rigidity** (`TC-006`), where substring checks penalized an otherwise complete answer; (2) **prompt-index leakage** (`ref="[n]"` in Run #1), resolved cleanly by replacing numeric prompt tags with semantic `citationKey` tokens; and (3) **PDF table layout distortion**, where `pdfjs-dist` raw text order split `06+Examination++Policy.pdf` across 98 overlapping `(x, y)` runs. Visual Y/X reconstruction resolved `Q2` cleanly, while exposing a subtler heading-carryover issue (`carriedHeading` in `chunker.ts`) on `p.4`/`p.5`.

---

## 16. Known Limitations

- **Historical Manuals (`2021–2022`):** Documents may differ from current college circulars.
- **Broad Grading Query Sensitivity:** `p.4`/`p.5` inherited `1.3.2 ESE` headings after re-chunking, lowering lexical recall for `"grading system"` (`p.5` dropped outside top-10 in Run #3 `Q1`).
- **Strict Verbatim Table Sensitivity:** Summarizing non-contiguous table rows inside a single excerpt triggers safe fail-closed refusal (`Run #3 Q3`).
- **Upstream Free-Tier `HTTP 503`:** Transient API unavailability halted Runs #1 and #3 at `Q4`.
- **No OCR & Local Corpus Scope:** Scanned image-only PDFs are not OCR'd; post-eval deduplication was verified only via offline unit tests.

---

## 17. Responsible AI Safeguards

- **No Personal Data in Prompts:** Zero student login, profiles, or PII; only user questions and retrieved institutional PDF chunks are processed.
- **XML Untrusted Data Boundaries:** User questions, history (excluding prior refusals), and excerpts are isolated in XML tags marked untrusted data.
- **Server-Side Secrets & Error Separation:** `GEMINI_API_KEY` stays in Node.js (`server/config.ts`) with error-pattern redaction, and `429`/`503` errors are never disguised as document refusals.
- **Human Oversight Note:** Querya is a read-only Q&A assistant without automated external publishing (`Not applicable` for publication approval locks; thumbs-up/down user feedback is stored locally).

---

## 18. Technical Decisions & Trade-Offs

- **JSON Vector Store vs. External Vector DB:** Kept `123` vectors in atomic local JSON for zero-infrastructure reproducibility (`npm run ingest`), trading multi-user concurrency for simplicity.
- **Fail-Closed Substring Validation vs. Lenient Fuzzy Matching:** Enforced strict contiguous matching to prevent hallucinated table claims, knowingly accepting occasional safe refusals when the LLM condenses multi-row tables.

---

## 19. Engineering Learnings

- Prompt design directly causes citation bugs when numeric `ref="[n]"` labels collide with output array indices.
- Auditing raw PDF coordinate layouts (`98` overlapping runs) yields far higher reliability gains than blindly tweaking prompt wording.
- Preserving historical benchmark baselines (`96.7%`) alongside transparent failure logs builds stronger engineering credibility than overwriting scores.

---

## 20. Planned Future Improvements

- Update `chunker.ts` heading carryover so grading table pages (`p.4`, `p.5`) retain CBCGS table headings.
- Incorporate document-title metadata into lexical scoring without weakening similarity thresholds.
- Support multi-excerpt row citations for tabular comparisons and migrate JSON persistence to SQLite/pgvector for multi-user deployment.

---

## 21. Links & Evidence

- **Portfolio Source Snapshot:** [`01-Querya/`](../01-Querya/) (`85` files from published commit `c21ca5df`, excluding `knowledge_base/*.pdf`, `data/`, `.env`, `demo/querya-demo.mp4`, and unused >1.3 MB AI Studio PNGs)
- **Original GitHub Repository:** [Mahatibadhe05/Querya](https://github.com/Mahatibadhe05/Querya) *(Currently **private** on GitHub; GitHub `origin/main` at `c21ca5d` removed `demo/querya-demo.mp4` in favor of Google Drive; local workspace is one commit behind at `7f4a8ce`, and `knowledge_base/*.pdf` + `data/` are gitignored.)*
- **Evaluation Evidence:** [Cross-Project Evaluation Summary](../evaluation/EVALUATION_SUMMARY.md#01-querya-campus-faq-agent) · [Original CSV](https://github.com/Mahatibadhe05/Querya/blob/main/evaluations/evaluation-results.csv) · [Human Review](https://github.com/Mahatibadhe05/Querya/blob/main/evaluations/human-review-analysis.md) · [Live Regressions](https://github.com/Mahatibadhe05/Querya/blob/main/evaluations/rag-regression-results.md)
- **Demo Recording:** [Watch on Google Drive (`2m 35s`)](https://drive.google.com/file/d/1jtmEHwLrYaz_5vsG6aP9dfcE7GJ9f7L4/view?usp=sharing) · [Portfolio Demo Index](../DEMOS.md#01-querya-campus-faq-agent)

[← Back to Portfolio Overview](../README.md)
