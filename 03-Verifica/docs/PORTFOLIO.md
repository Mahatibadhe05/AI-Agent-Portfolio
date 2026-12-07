# Verifica — Internship Portfolio & Demo Materials

## 1. Concise Internship Portfolio Write-Up

**Verifica** is an evidence-first AI market research and deterministic fact-checking web application developed for **Project 3 of the BHASA AI-Agent Internship**. Addressing LLM hallucination, silent unit swaps, geopolitical scope conflation, and forecast-as-fact errors, Verifica builds structured single-page A4 market research briefs where every numerical figure is bound to a retrieved source passage and audited deterministically prior to publication.

Operating strictly at **₹0 infrastructure cost**, Verifica combines a full-text **SQLite FTS5 + BM25 Local PDF Knowledge Base** (`5` PDFs, `671` total pages, `626` usable text pages, `45` non-text pages, `1,537` evidence chunks) with an optional, quota-capped **Gemini 3.5 Flash-Lite** orchestration pipeline (`gemini-3.5-flash-lite`, `GEMINI_MAX_REQUESTS_PER_RUN=6` counting retries, Google Search grounding disabled). Every extracted claim undergoes unit-converted exact/source-precision matching, contradiction rejection, horizon classification (`historical` vs `[Forecast]` vs `[Policy Target]`), and PDF layout caution checks—filtering `Unsupported` statements and isolating `Needs Review` items before exporting clickable single-page A4 PDF briefs and Markdown reports.

**Verified Outcomes & Honest Limitations:**
- **Offline Tests & Benchmarks:** `32/32` unit and integration tests passing; `25/25` synthetic verification fixtures passing (`0%` unsupported leakage); `16/17 (94.1%)` Hit@3 and `14/17 (82.4%)` Hit@1 across 20 PDF retrieval questions (`100%` page validity, `100%` no-evidence handling, with `RET-17` transparently remaining `pass=false`); and `16/25` initial baseline → `25/25` post-correction on the audited 25-case real-document suite (tuned and audited on the same 25 cases, not claimed as universal generalization).
- **Bounded Live Gemini Integration (`BRF-1796457551529`):** Completed in `16.88s` (`4/6` API calls, `₹0`), classifying `3/5` (`60%`) claims `Supported` (verifier rule support rate, not measured factual accuracy), excluding `2/5` unsupported claims, withholding `1` ungrounded synthesis number group, and exporting a valid 1-page A4 PDF (`partial` status with `marketSizeIndicators` empty).

---

## 2. Two-Minute Demonstration Recording Script (`0:00` – `2:00`)

**Recorded Demo Video:** [Watch on Google Drive](https://drive.google.com/file/d/17jv9hODjjQu0tWAjEC0CdPXw9iBO39FA/view?usp=sharing)

*(Uses the two saved briefs already persisted in SQLite `./data/verifica.db`: Offline brief `BRF-1796455259185` — **"India's Electric Vehicle Market Outlook"**, and Bounded Live Gemini brief `BRF-1796457551529` — **"India Electric Vehicle Market Intelligence Brief"** — consuming zero live API quota during recording.)*

- **`0:00 – 0:20` | Problem & Workspace Overview (`research-workspace.jpg`):**
  Start on the Research Workspace (`http://127.0.0.1:3000`). *"General LLMs frequently invent market valuations, mix global and national stats, or cite broken links. This is Verifica—an evidence-first research agent that generates a verified one-page A4 brief with every number traceable to retrieved source pages at ₹0 cost."* Highlight the navigation tabs (`Research Workspace`, `Research Briefs`, `Source Library`, `Fact-Checks`, `Evaluations`) and the explicit `Auto (Gemini + Local KB Fallback)` mode selector.
- **`0:20 – 0:45` | Source Library & Local Passage Retrieval (`source-library.jpg`, `evidence-retrieval.jpg`):**
  Open **Source Library → Local Knowledge Base (5)**. *"Here are 5 primary EV reports—671 total pages, 626 usable text pages, 1,537 SQLite FTS5 chunks—indexed with SHA-256 hashes, edition dates, and table/OCR warnings."* Search `India EV sales 2024` to show live BM25 passage ranking (`34.45`) with direct `Open PDF p. 27` links.
- **`0:45 – 1:15` | Saved Briefs: Offline vs. Live Gemini (`research-history.jpg`, `offline-research-brief.jpg`, `gemini-research.jpg`):**
  Open **Research Briefs (2)** to show saved SQLite history cleanly separated from the built-in Demo Fixture. Open **`BRF-1796455259185` (*"India's Electric Vehicle Market Outlook"*, `1s`, `14/16` verified, `2` Needs Review)** (`offline-research-details.jpg`, `cited-references.jpg`) to point out `[Forecast]` vs `[Policy Target]` separation and `[1]`–`[8]` inline citations. Briefly compare with saved live brief **`BRF-1796457551529` (*"India Electric Vehicle Market Intelligence Brief"*, `gemini-3.5-flash-lite`, `4/6` API calls, `17s`)** showing how the synthesis guardrail withheld an ungrounded number cleanly (`Chart Not Rendered` when comparable time-series points are insufficient).
- **`1:15 – 1:35` | Fact-Checks & Reproducible Evaluations (`fact-checks.jpg`, `evaluations.jpg`, `evaluation-test-cases.jpg`):**
  Open **Fact-Checks** on `BRF-1796457551529` to show `3/5 Supported`, `2 Unsupported` (`10,000 -> 11,500 crore INR` rejected deterministically) excluded from takeaways. Open **Evaluations** to highlight the `25/25` deterministic fixture suite (`0%` unsupported leakage, `100%` abstention correctness).
- **`1:35 – 2:00` | Single-Page A4 PDF Export & Close (`pdf-export.png`):**
  Click **PDF** on `BRF-1796455259185` and show the exported single-page A4 brief. Point out the `10 pt` body copy, `Cited Pages / Unique Documents` strip (`rule match — not measured accuracy`), clickable external `iea.org` and `niti.gov.in` links, and Responsible AI limitations box. *"Zero fabricated claims, full auditability, ₹0 total expenditure."*

---

## 3. Verified Screenshot Inventory (`docs/screenshots/`)

All 13 application screenshots are captured, verified on disk, and preserved in `docs/screenshots/`:

- [x] `docs/screenshots/research-workspace.jpg` — Initial Research Workspace (`Auto (Gemini + Local KB Fallback)` selector, empty state)
- [x] `docs/screenshots/offline-research-brief.jpg` — Offline Local KB Brief header (`BRF-1796455259185`, `14/16` verified, `2` Needs Review, `1s`)
- [x] `docs/screenshots/offline-research-details.jpg` — Offline brief Executive Summary, Key Takeaways, omitted-chart guardrail, Drivers, and Challenges
- [x] `docs/screenshots/cited-references.jpg` — Market Size, `[Forecast]` vs `[Policy Target]` Future Outlook, Limitations, and Cited References (`[1]`–`[8]`)
- [x] `docs/screenshots/source-library.jpg` — Source Library (`5` indexed PDFs, `626/671` usable pages, `1,537` chunks, SQLite FTS5 BM25)
- [x] `docs/screenshots/evidence-retrieval.jpg` — Local Evidence Passage Search (`India EV sales 2024`, BM25 scores and `Open PDF p. 27` links)
- [x] `docs/screenshots/fact-checks.jpg` — Fact-Checks & Claim Verification dashboard (`5` analysed, `3` Supported, `2` Unsupported, `60%` verifier support rate)
- [x] `docs/screenshots/research-history.jpg` — Research Briefs history (`BRF-1796457551529` & `BRF-1796455259185` separated from Demo Fixture)
- [x] `docs/screenshots/evaluations.jpg` — Evaluations & Reliability Suite (`EVR-OFFLINE-*`, `25/25` passed, `0%` unsupported leakage)
- [x] `docs/screenshots/evaluation-test-cases.jpg` — Individual Test Case Outcomes table (`EVL-001`–`EVL-009`)
- [x] `docs/screenshots/gemini-research.jpg` — Bounded Live Gemini Brief header (`BRF-1796457551529`, `3/5` verified, `17s`)
- [x] `docs/screenshots/gemini-research-details.jpg` — Live Gemini Key Takeaways, insufficient time-series chart state, Drivers, Challenges, Outlook
- [x] `docs/screenshots/pdf-export.png` — Exported single-page A4 PDF (`BRF-1796455259185`, full-page readable layout and external links)

---

## 4. Differentiating Features Summary

1. **Zero-Tolerance Deterministic Verification Layer:** Unlike LLM self-critique prompts alone, Verifica runs mathematical unit conversion (`INR Crore` / `USD Billion` / `TWh` / `GWh`), source-precision rounding, same-sentence subject co-occurrence, metric-basis distinction (`sales` vs `registrations` vs `stock`), and non-global regional/period contradiction rejection cleanly in TypeScript (`src/lib/citationEngine.ts`).
2. **Physical PDF Page & Table-Warning Provenance:** Tracks physical PDF page numbers, separates report edition year from archive upload year and data reporting period, and warns analysts whenever an underlying PDF page exhibits `potential_table_or_chart_layout` or shifted-ASCII OCR artifacts (`server/pdfExtractor.ts`).
3. **True ₹0 Offline Viability + Quota-Safe Live Mode:** Complete 5-stage synthesis works 100% offline via SQLite FTS5 + BM25 (`server/localResearchPipeline.ts`), while `live_gemini` strictly bounds total API calls including retries (`GEMINI_MAX_REQUESTS_PER_RUN=6`), terminates immediately on HTTP `429`, and disables Google Search grounding by default.
4. **Automated Post-Synthesis Citation Integrity Audit:** `validateBriefCitations` audits every narrative section and bullet after synthesis, rejecting dangling `[99]` citations, uncited numbers, or numbers hallucinated by the LLM that never existed in verified claims (demonstrated live on `BRF-1796457551529` when `gemini-3.5-flash-lite` had `1` ungrounded synthesis number group cleanly withheld).
5. **Exact Single-Page A4 PDF Rendering Guarantee:** `server/pdfExporter.ts` performs progressive layout sizing and page-count verification using `pdfkit`, guaranteeing `numPages === 1` without arbitrary mid-sentence ellipsis slicing.
