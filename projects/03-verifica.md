![Verifica Project Banner](../assets/verifica/project-banner.svg)

# 03 · Verifica — Research Brief Generator

> **Research smarter. Verify every claim.** — An evidence-first AI market research and deterministic fact-checking agent producing single-page A4 briefs over primary EV reports at `₹0` infrastructure cost.

[← Back to Portfolio Overview](../README.md) · [Browse Source Code](../03-Verifica/) · [Original GitHub Repository](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent) · [Evaluation Summary](../evaluation/EVALUATION_SUMMARY.md#03-verifica-research-brief-generator) · [Demo Index](../DEMOS.md#03-verifica-research-brief-generator)

---

## 1. Executive Overview

**Verifica** (Project 3 of the **BHASA AI-Agent Internship**) generates structured, single-page A4 market intelligence briefs in which every quantitative figure links directly to verified source passages and physical PDF page numbers. Operating strictly at **`₹0` cost**, Verifica pairs a **local SQLite FTS5 + BM25 PDF Knowledge Base** (`5` primary EV reports, `671` total pages, `626` usable text pages, `1,537` chunks) with an optional, quota-capped **free-tier Gemini mode** (`gemini-3.5-flash-lite`, `max 6 calls/run`, Google Search grounding disabled) and a **zero-tolerance deterministic claim auditor** (`Supported`, `Needs Review`, `Unsupported`).

---

## 2. Problem Statement

General-purpose LLMs routinely fabricate plausible market valuations, conflate global statistics with national figures, silently mix units (`USD Million` vs. `USD Billion`, `GWh` vs. `TWh`), present future `2030` policy targets as realized outcomes, and invent broken citation URLs. Analysts need concise market briefs where every number is auditable back to a physical report page.

---

## 3. Intended Users & Practical Use Case

- **Market & Policy Analysts:** Generating verifiable one-page executive briefs over institutional PDFs (NITI Aayog, IEA, WRI India) with clickable primary report links and page anchors.
- **Compliance & Research Reviewers:** Auditing extracted numerical claims in the `Fact-Checks` ledger and inspecting `Needs Review` items flagged for table/OCR layout uncertainty.

---

## 4. Project Objectives

1. Index primary EV policy and market PDFs in **SQLite FTS5 + BM25** with physical PDF page tracking and SHA-256 provenance.
2. Support both **`₹0` offline deterministic synthesis (`local_kb`)** and **bounded free-tier Gemini (`live_gemini`)** with automatic offline fallback.
3. Audit every quantitative claim deterministically (exact unit conversion, sentence-level subject co-occurrence, geography/period contradiction rejection, horizon tagging) before publication.
4. Render exact **one-page A4 PDF briefs** (`pdfkit`) with clickable external URLs and explicit epistemic disclaimers.

---

## 5. Implementation Approach

- **Page-Preserving Extraction (`server/pdfExtractor.ts`, `server/knowledgeBase.ts`):** Extracts text per physical PDF page via `pdfjs-dist`, isolates `45` non-text/scanned pages, flags `14` OCR/custom-glyph pages and `55` `potential_table_or_chart_layout` pages, and stores `1,537` chunks in SQLite `FTS5` while keeping `report_edition_year`, `publication_year`, and reporting periods separate.
- **Hybrid BM25 & Domain Retrieval (`server/evidenceRetriever.ts`):** Expands EV synonyms (`2W`/`e-2W`, `PM E-DRIVE`/`FAME-II`, `EVSE`), normalizes space-separated numbers (`40 000 <-> 40,000`), enforces `specificCoverage >= 0.45` so out-of-corpus queries abstain (`NO_SOURCES_FOUND`), and demotes boilerplate (`Glossary`, `Abbreviations`).
- **Zero-Tolerance Verifier (`src/lib/citationEngine.ts`):** Eliminated legacy 5% relative numerical tolerance in favor of exact unit conversion (`MW<->GW`, `TWh<->GWh`, `USD M<->B`), source-precision rounding, metric-basis matching (`sales` vs. `registrations` vs. `stock`), and non-global geography/period contradiction rejection (`Unsupported`).

---

## 6. System Architecture

```mermaid
flowchart TD
    PDFs["[Data] 5 Primary EV PDFs (data/sources/)"] --> Extract["[Deterministic] pdfExtractor.ts (Page & Table/OCR Flags)"]
    Extract --> FTS[("Storage: SQLite FTS5 + BM25 (1,537 Chunks)")]

    User(["[User] Topic, Geo, Date & Mode (Auto/Local/Gemini)"]) --> Stream["[Deterministic] Express SSE Stream (/api/research/stream)"]
    Stream --> Retrieve["[Deterministic] evidenceRetriever.ts (BM25 + Geo/Coverage Gate)"]
    FTS --> Retrieve
    Retrieve -->|"No coverage"| Abstain(["[Output] NO_SOURCES_FOUND Abstention"])
    Retrieve -->|local_kb| LocalPipe["[Deterministic] localResearchPipeline.ts (INR 0 Offline)"]
    Retrieve -->|live_gemini| GemPipe["[LLM · Gemini] geminiPipeline.ts (Max 6 Calls, No Search)"]
    LocalPipe --> Verify["[Deterministic] citationEngine.ts (Supported / Needs Review / Unsupported)"]
    GemPipe -->|"429 / Error -> Fallback"| LocalPipe
    GemPipe --> Verify
    Verify --> SynthAudit["[Deterministic] validateBriefCitations (Withhold Ungrounded Numbers)"]
    SynthAudit --> DB[("Storage: SQLite Briefs & Ledger (verifica.db)")]
    DB --> Ledger["[Inspection] Fact-Checks Ledger & Needs Review Banner"]
    DB --> Export(["[Output] 1-Page A4 PDF (pdfkit) / Markdown / Copy"])

    classDef det fill:#F3EDFC,stroke:#7953B0,color:#39234F,stroke-width:1.5px;
    classDef llm fill:#E4D6FA,stroke:#9556A0,color:#39234F,stroke-width:2px;
    classDef hum fill:#F3E6F6,stroke:#A16AA8,color:#39234F,stroke-width:2px;
    classDef io fill:#FFFFFF,stroke:#B69AD9,color:#39234F,stroke-width:1.5px;

    class PDFs,Extract,Stream,Retrieve,LocalPipe,Verify,SynthAudit det;
    class GemPipe llm;
    class Ledger hum;
    class FTS,User,Abstain,DB,Export io;
```

---

## 7. Agent Workflow

1. **Interpret & Retrieve:** Five-stage SSE workspace tracks `Interpreting request -> Retrieving sources -> Extracting claims -> Fact-checking -> Generating brief`. Out-of-corpus queries abstain via `NO_SOURCES_FOUND`.
2. **Extract & Tag:** `local_kb` extracts clean non-anaphoric sentences; `live_gemini` uses `gemini-3.5-flash-lite` over `<untrusted_evidence>` passages (`max 6 calls` counting retries; immediate stop on `429`).
3. **Audit Claims:** `verifyClaimDeterministically` classifies claims into `Supported`, `Needs Review` (kept separate from established findings), or `Unsupported` (excluded).
4. **Post-Synthesis Audit & Export:** `validateBriefCitations` strips ungrounded numbers before saving to SQLite and rendering a verified 1-page A4 PDF (`numPages === 1`).

---

## 8. Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React, Recharts |
| **Backend & DB** | Node.js v24 (`node:sqlite` `DatabaseSync` + `FTS5`), Express 4, `tsx`, Zod 4 |
| **PDF & Export** | `pdfjs-dist` (page-wise extraction + caution flags), `pdfkit` (`595.28 x 841.89` pt A4 PDF) |
| **AI Integration** | `@google/genai` (`gemini-3.5-flash-lite`, Search grounding disabled, `max 6` requests/run) |
| **Testing** | `node:test`, `tsc --noEmit`, custom evaluation scripts (`run_evals.ts`, `run_retrieval_eval.ts`, `run_e2e_eval.ts`) |

---

## 9. Key Implemented Features

- **Dual Execution Modes (`local_kb` ₹0 & `live_gemini`):** Full offline deterministic synthesis plus bounded free-tier Gemini orchestration with automatic fallback.
- **Interactive Citation Drawer & PDF Page Links:** Clicking `[n]` shows verbatim evidence, publisher tier, physical PDF page, and verification rationale.
- **Exact Single-Page A4 PDF Export:** Progressive typography (`10.5 -> 9.0 pt`), zero mid-word ellipsis truncation, clickable official URLs, and Responsible AI limitations box.
- **Fact-Checks & Source Library:** Searchable BM25 passage explorer (`1,537` chunks) and claim-level verification ledger.

---

## 10. User Interface Screenshots

| Research Workspace | Offline Brief (`BRF-1796455259185`, `14/16` Verified) |
| :---: | :---: |
| ![Verifica Workspace](../assets/verifica/screenshots/research-workspace.jpg) | ![Verifica Offline Brief](../assets/verifica/screenshots/offline-research-brief.jpg) |

| Source Library (`5` PDFs, `1,537` Chunks) | Evidence Retrieval (`SQLite FTS5 + BM25`) |
| :---: | :---: |
| ![Verifica Source Library](../assets/verifica/screenshots/source-library.jpg) | ![Verifica Evidence Retrieval](../assets/verifica/screenshots/evidence-retrieval.jpg) |

| Fact-Checks Ledger (`BRF-1796457551529`, `3/5`) | Single-Page A4 PDF Export |
| :---: | :---: |
| ![Verifica Fact-Checks](../assets/verifica/screenshots/fact-checks.jpg) | ![Verifica PDF Export](../assets/verifica/screenshots/pdf-export.png) |

---

## 11. Evaluation Methodology

Verifica separates four distinct test suites in `data/` and `scripts/`:
1. **Deterministic Fixture Suite (`scripts/run_evals.ts`, `25` cases):** Synthetic evidence checks verifying unit conversions, abstention, and URL checks (`data/evaluation_results.json`).
2. **Local PDF Retrieval Benchmark (`npm run kb:eval`, `20` queries):** `17` evidence-backed + `3` no-evidence queries over `1,537` chunks (`data/retrieval_eval_results.json`).
3. **Real-Document 25-Case E2E Suite (`scripts/run_e2e_eval.ts`, `25` cases):** `14` full local-KB pipeline runs + `11` adversarial numeric/scope/unit probes against `verifica.db`, preserving both baseline (`e2e_eval_baseline_results.json`) and post-correction (`e2e_eval_results.json`) outcomes.
4. **Bounded Live Gemini Check (`BRF-1796457551529`):** Controlled end-to-end run on `gemini-3.5-flash-lite`, plus `32/32` unit/integration tests (`npm test`).

---

## 12. Verified Evaluation Results

| Suite | Verified Result | Transparent Scope & Caveats |
| :--- | :--- | :--- |
| **Unit & Integration Tests (`npm test`)** | **`32 / 32` passed** | PDF extraction, FTS5, path safety, verifier, budget cap, 1-page PDF |
| **Synthetic Fixture Suite (`25` cases)** | **`25 / 25` (`100%`)** · Leakage `0/10 (0%)` · Abstention `5/5` | Deterministic rule fixtures (`Citation Coverage 20/25` due to 5 abstentions) |
| **PDF Retrieval Benchmark (`20` queries)** | **Hit@1 `14/17 (82.4%)`** · **Hit@3/5 `16/17 (94.1%)`** · **Page Valid `74/74`** · **Abstention `3/3`** | Avg/p95 latency `26.7 / 75 ms`; **`RET-17` remains `pass=false`** |
| **Real-Doc E2E Suite (`25` cases)** | **Baseline `16/25 (64.0%)`** -> **Post-Tuning `25/25 (100.0%)`** | Baseline had `1/16` unsupported leak & `19/22` citations; tuned on same 25 cases |
| **Bounded Live Gemini (`BRF-1796457551529`)** | **`4/6` calls, `16.88s`, `₹0`, `partial` status** | **`3/5 (60%)`** rule support rate (not factual accuracy); `2/5` `Unsupported` excluded |

---

## 13. Representative Successful Cases

- **`E2E-02` & `E2E-08` (Policy Investment & Targets):** Extracted Government of India `>₹90,000 crore` commitment (`IEMI-2025 p. 31`) and tagged `2030` `30%` target cleanly as `[Policy Target]` in `futureOutlook`.
- **`E2E-15`–`E2E-25` (Adversarial Probes):** Deterministically rejected wrong figures (`42%` vs. `~10%`, `₹15,000` vs. `>₹90,000 crore`), unit swaps (`37 GWh` vs. `37 TWh`), US/Europe geography contradictions under India scope, and `2024` vs. `2030` period contradictions, while isolating `IEMI-2025 p. 30` table warnings into `Needs Review`.
- **Live Synthesis Guardrail (`BRF-1796457551529`):** Caught and withheld `1` ungrounded numerical synthesis group before rendering the 1-page A4 PDF (`5,856` bytes, `3` clickable links).

---

## 14. Representative Incorrect Outputs & Failure Cases

- **`RET-17` (Retrieval Benchmark Failure — Remains `pass=false`):** Query `"EV charging infrastructure rollout India 2024"` returned relevant `$200B` report rollout pages (`p.24`, `p.56`) and `IEMI-2025 p.47` above target benchmark pages, so `RET-17` remains failing without overfitting.
- **E2E Baseline Failures (`9/25` prior to tuning):** `40 000` space-separated thousands missed tokenization (`E2E-01`, `E2E-17`); `277`-char `₹90,000 crore` sentence exceeded `270`-char ceiling (`E2E-02`); `E2E-11` Cartesian warning check collided across doc/page pairs; `E2E-14` Switzerland crypto query matched generic terms (`electricity`, `tariff`, `regulation`); `E2E-20`/`E2E-23` contradictions initially landed in `needs_review` instead of `unsupported`.
- **Bounded Live Gemini (`BRF-1796457551529`):** `2/5` LLM-extracted claims (`CLM-002` `10,000 -> 11,500 crore INR`, `CLM-003` `1,800` fast chargers) failed deterministic verification as `Unsupported`; `marketSizeIndicators` rendered empty (`[]`) after ungrounded-number stripping; and `CLM-001` surfaced methodology text (`"tracks and evaluates 16 indicators"`).

---

## 15. Failure Analysis

Baseline `16/25` failures highlighted that deterministic pipelines fail silently on subtle formatting mismatches (French/IEA space-separated numbers `40 000`, `277`-char sentences) and overly broad lexical matching (`E2E-14`). Meanwhile, the live Gemini run confirmed why LLM synthesis cannot self-police numbers: `gemini-3.5-flash-lite` generated `2` unsupported numerical claims and `1` ungrounded synthesis number group, all intercepted deterministically by `citationEngine.ts` and `validateBriefCitations`.

---

## 16. Known Limitations

- **Human Approval Export Gate Gap:** While `Unsupported` claims are withheld and `Needs Review` items trigger a prominent UI banner and `Fact-Checks` ledger, inspecting `BriefPreview.tsx` shows that `PDF`, `Markdown`, and `Copy` buttons remain immediately enabled without an explicit human sign-off lock (`Partially verified` on Requirement C3).
- **Lexical Retrieval Without OCR/Vectors:** `45` non-text/scanned PDF pages are unindexed, and multi-doc queries (`RET-17`) remain sensitive to BM25 ranking.
- **Same-Set E2E Tuning:** Post-correction `25/25` E2E results reflect tuning on the same 25 cases and do not prove universal generalization.
- **External Source Truthfulness:** Verifier checks passage consistency, not whether an underlying institutional PDF contains a typographical error.

---

## 17. Responsible AI Safeguards

- **Zero Silent Fabrication:** Unsupported claims are excluded and out-of-corpus queries abstain via `NO_SOURCES_FOUND`.
- **Prompt Injection Boundary:** Evidence is fenced inside `<untrusted_evidence>` tags.
- **Cost & Quota Protection:** `ENABLE_GOOGLE_SEARCH_GROUNDING="false"`, `GEMINI_MAX_REQUESTS_PER_RUN=6` (counting retries), immediate `429` stop, zero silent model swaps.
- **Epistemic Transparency:** PDF headers explicitly state `"rule match — not measured accuracy"` alongside a Responsible AI limitations footer.

---

## 18. Technical Decisions & Trade-Offs

- **SQLite FTS5 + BM25 vs. Paid Vector Infrastructure:** Delivered `₹0`, sub-`75 ms` p95 retrieval with deterministic reproducibility, trading semantic embedding recall on paraphrase queries (`RET-17`).
- **Zero Blanket 5% Numerical Tolerance:** Removed legacy 5% rounding margin to catch real policy/figure discrepancies, accepting stricter rejections on rounded LLM summaries (`2/5` in live run).

---

## 19. Engineering Learnings

- Deterministic post-synthesis audits (`validateBriefCitations`) catch ungrounded LLM numbers that slip past prompt instructions.
- Preserving initial baseline evaluation JSONs (`e2e_eval_baseline_results.json`) alongside post-tuning outputs (`e2e_eval_results.json`) prevents survivorship bias.
- Tracking physical PDF page numbers separately from edition years and table-layout caution flags prevents subtle misattribution.

---

## 20. Planned Future Improvements

- Add an explicit human confirmation/approval lock before PDF/Markdown export when `needsReview > 0`.
- Evaluate retrieval and extraction on an unseen holdout corpus of non-EV policy reports.
- Add optional OCR preprocessing for the `45` image-only PDF pages and tighten LLM claim-extraction filters against methodology boilerplate.

---

## 21. Links & Evidence

- **Portfolio Source Snapshot:** [`03-Verifica/`](../03-Verifica/) (`72` files from published commit `bd93f28b`, excluding `data/sources/*.pdf`, `data/verifica.db*`, `.env`, and unused 2.21 MB AI Studio PNG)
- **Original GitHub Repository:** [Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent) *(Currently **private** on GitHub; local and remote in sync at `bd93f28`; raw PDFs and `verifica.db` excluded via `.gitignore`)*
- **Evaluation Evidence:** [Cross-Project Evaluation Summary](../evaluation/EVALUATION_SUMMARY.md#03-verifica-research-brief-generator) · [E2E Baseline JSON](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent/blob/main/data/e2e_eval_baseline_results.json) · [E2E Refined JSON](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent/blob/main/data/e2e_eval_results.json) · [Retrieval Benchmark JSON](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent/blob/main/data/retrieval_eval_results.json)
- **Demo Recording:** [Watch on Google Drive](https://drive.google.com/file/d/17jv9hODjjQu0tWAjEC0CdPXw9iBO39FA/view?usp=sharing) · [Portfolio Demo Index](../DEMOS.md#03-verifica-research-brief-generator)

[← Back to Portfolio Overview](../README.md)
