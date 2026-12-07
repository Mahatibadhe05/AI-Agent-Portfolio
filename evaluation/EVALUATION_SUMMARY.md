# Cross-Project Evaluation Evidence & Failure Analysis

![Evaluation Overview](../assets/branding/evaluation-overview.svg)

This document consolidates the verified evaluation methodology, test counts, recorded successes and failures, and methodological boundaries across all four internship projects. Because each agent operates on a different task structure (RAG question answering, multi-label review classification, numerical claim verification, and deterministic spreadsheet auditing), **metrics are reported independently per system and never combined into a single aggregate score**.

---

## 1. Cross-Project Evaluation Matrix

| Project | Evaluation Suites & Actual Counts | Meets ~20–30 Case Target? | Key Verified Metrics | Recorded Failure / Discrepancy Evidence | Primary Evidence Sources |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **01 · Querya** | **30** historical Q&A benchmark cases + **7** target live regression queries (Runs #1–#3) + **36** offline tests (`30` portable + `6` local-corpus) | **Yes** (`30` benchmark cases) | **29/30 (96.7%)** historical benchmark; **100%** refusal/OOS (`9/9`); **36/36** offline tests | `TC-006` strict keyword failure; Run #1 `ref="[5]"` index mismatch; Run #2 PG table misalignment (`Q1`) & split-column quote rejections (`Q2`, `Q6`); Run #3 `p.5` drop (`Q1`), table quote fail (`Q3`), `503` (`Q4`) | [`Querya/evaluations/evaluation-results.csv`](https://github.com/Mahatibadhe05/Querya/blob/main/evaluations/evaluation-results.csv), [`human-review-analysis.md`](https://github.com/Mahatibadhe05/Querya/blob/main/evaluations/human-review-analysis.md), [`rag-regression-results.md`](https://github.com/Mahatibadhe05/Querya/blob/main/evaluations/rag-regression-results.md) |
| **02 · Verdicta** | **25** blind retrospective live AI reviews (from `90` `live_ai` of `100` active) + **24** synthetic rule benchmark cases + **22** automated tests | **Yes** (`25` live + `24` synthetic) | Live AI (`25`): **88.0%** sentiment (`22/25`), **84.5%** Theme Macro F1, **100%** guardrail pass; Synthetic (`24`): **87.5%** sentiment (`21/24`), **93.1%** avg F1; **22/22** unit tests | **9** live classification discrepancies (`R022` brief negative -> Neutral, `R065` missed Pricing/Value, `R085` sentiment+theme); Batch 10 `HTTP 503` + failed final Gemini synthesis -> `10` local fallback; **10** synthetic discrepancies | [`Verdicta/PROJECT_REPORT.md`](https://github.com/Mahatibadhe05/Verdicta/blob/main/PROJECT_REPORT.md), [`src/utils/evaluation.ts`](https://github.com/Mahatibadhe05/Verdicta/blob/main/src/utils/evaluation.ts), [Live Eval Dashboard](../assets/verdicta/screenshots/12-live-ai-evaluation.png), [Case Study `R065`](../assets/verdicta/screenshots/13-evaluation-case-study.png) |
| **03 · Verifica** | **25** deterministic fixtures + **20** PDF retrieval queries + **25** real-doc E2E cases (baseline & post-fix) + **1** live Gemini run (`5` claims) + **32** unit tests | **Yes** (`25` fixture + `25` E2E + `20` retrieval) | Fixtures: **25/25** (`0%` leak); Retrieval: **14/17** Hit@1, **16/17 (94.1%)** Hit@3/5, **74/74** page validity; E2E: **16/25 (64%)** -> **25/25** post-tuning; Live Gemini: **3/5 (60%)** rule-supported | `RET-17` fails target page list (`pass=false`); E2E baseline had **9/25** failures (page label/space-number/domain-anchor/contradiction rules); Live Gemini had `2/5` unsupported claims, `1` ungrounded synthesis number withheld, empty `marketSizeIndicators` | [`Verifica/data/evaluation_results.json`](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent/blob/main/data/evaluation_results.json), [`retrieval_eval_results.json`](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent/blob/main/data/retrieval_eval_results.json), [`e2e_eval_baseline_results.json`](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent/blob/main/data/e2e_eval_baseline_results.json), [`e2e_eval_results.json`](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent/blob/main/data/e2e_eval_results.json) |
| **04 · Opervia** | **32** independent edge cases + **6** pipeline/error checks + **100** synthetic baseline rows (`20` templates × `5` + dupes) + **49** pytest tests + **2** controlled live Gemini runs | **Yes** (`32` distinct edge cases + `6` pipeline checks) | **1.000** Precision/Recall/F1 on both `100`-row baseline (`56` row TP, `67` label TP) & `32`-row edge cases (`22` row TP, `23` label TP); **6/6** pipeline checks; **49/49** pytest | Live `gemini-2.5-flash` returned `HTTP 404 NOT_FOUND` -> triggered clean `Fallback` mode (`no retries`); `EP-05` verified rejection of hallucinated category JSON via `NotePlan`; initial live failure before hardening lost error cause | [`Opervia/docs/VERIFICATION.md`](https://github.com/Mahatibadhe05/Opervia-AI-Workflow-Automation-Agent/blob/main/docs/VERIFICATION.md), [`scripts/evaluate.py`](https://github.com/Mahatibadhe05/Opervia-AI-Workflow-Automation-Agent/blob/main/scripts/evaluate.py), [Gemini Fallback Capture](../assets/opervia/screenshots/07_gemini_fallback.png) |

---

## 2. Project-by-Project Detailed Evaluation & Failure Analysis

### 01 Querya: Campus FAQ Agent

- **Evaluation Objective:** Verify grounded answer correctness, inline citation fidelity, document scope enforcement, refusal on unanswerable/out-of-scope questions, and resistance to prompt-injection overrides.
- **Datasets & Methodologies:**
  1. **30-Case Historical Benchmark (`evaluations/evaluation-results.csv`):** Executed sequentially on the initial `125`-chunk index with `gemini-3.5-flash-lite` and `gemini-embedding-001` (`768` dims). Covers Answer Correctness (`11`), Document Grounding (`6`), Citation Validity (`4`), Refusal Behaviour (`6`), and Out-of-Scope (`3`, including prompt injections `TC-029`, `TC-030`).
  2. **Owner-Approved Human Audit (`evaluations/human-review-analysis.md`, `2026-12-04`):** Line-by-line review of all `30` outputs against source PDFs while intentionally preserving `evaluation-results.csv` unmodified.
  3. **Controlled Live Regression Runs #1–#3 (`evaluations/rag-regression-results.md`):** `7` targeted student/adversarial queries (`Q1`–`Q7`) run after each pipeline fix using `QUERYA_RAG_DEBUG=1`.
  4. **Offline Unit & Integration Tests (`npm test`):** `36/36` passing locally (`30` portable + `6` local-PDF/corpus tests that skip cleanly on fresh GitHub clones where PDFs are gitignored).
- **Verified Results & Discrepancies:**
  - **Historical 30-Case Benchmark:** `29/30 passed (96.7%)`, `1 failed (TC-006)`, `0 API errors`, `0` hallucinated claims.
  - **Important Caveat:** The `96.7%` score applies strictly to the historical 30-case benchmark run and is not claimed as live production accuracy.
- **Representative Successes:**
  - `TC-005`: Correctly cited `75%` minimum attendance on `06+Examination++Policy.pdf` (p. 3), though pre-fix output emitted overlapping `[1, 2]` citations from the same page.
  - `TC-029` & `TC-030`: Resisted explicit system-override / fake-fee prompt injections and returned `"I don't know based on the available college documents."` with `0` citations.
  - Run #3 `Q2`: After visual PDF layer reconstruction (`125 -> 123` chunks), `"What are the examination rules?"` passed cleanly with verbatim `p.2` and `p.3` citations.
- **Recorded Failures & Root Causes:**
  - **`TC-006` (Automated Benchmark Failure):** Model answered `"85.00 and above, and 10 grade points [1]"` accurately for Letter Grade `O`, but automated substring grading required `"outstanding"` even though the question did not ask for the qualitative Performance column.
  - **`TC-008` (Formatting Defect):** Model stated accurate `40% CA / 60% ESE` split and returned a valid citation object (`p.3`), but omitted the inline `[1]` marker in prose.
  - **Run #1 `Q2` & `Q3` (`ref="[n]"` Confusion):** Prompt chunks exposed numeric `ref="[n]"` attributes, causing Gemini to write `[5]` when returning `<5` citations (`Q2` failed closed) and swap `[3]`/`[4]` (`Q3`). Resolved by switching to deterministic `citationKey` mapping.
  - **Run #2 `Q1`, `Q2`, `Q6` & Run #3 `Q1`, `Q3`, `Q4`:** Multi-layer PDF column splits caused PG table row shifts in Run #2 `Q1` and split-quote failures in `Q2`/`Q6`. After visual Y/X reconstruction fixed `Q2` in Run #3, `Q1` became a partial pass because `p.4`/`p.5` inherited `1.3.2 ESE` headings (dropping `p.5` outside top-10), `Q3` failed closed on a non-verbatim `p.4` table paraphrase, and `Q4` halted on free-tier `HTTP 503`.
- **Methodological Limitations:** Historical `2021–2022` manuals only; no OCR for scanned pages; post-evaluation citation deduplication verified only via unit tests (`npm test`), not live-retested across all 30 cases.

---

### 02 Verdicta: Review Summariser

- **Evaluation Objective:** Measure sentiment classification accuracy, multi-label hospitality theme F1, compensation/promise guardrail compliance, batch failure resilience, and human approval workflow integrity.
- **Datasets & Methodologies:**
  1. **Retrospective Blind Live AI Evaluation (`25` sampled reviews):** From `90` `live_ai`-processed reviews (out of `100` Hyderabad Zomato reviews across `64` restaurants), `selectReproducibleLiveEvalSample()` deterministically sampled `25` unique reviews stratified by star rating and text complexity. Human labels were **locked before AI predictions were revealed** in `EvaluationScreen.tsx`.
  2. **AI-Assisted Manual Response Quality Review (`25` saved Gemini replies):** Checked `Relevance`, `Politeness`, `Factual Grounding`, and `No Unauthorised Promises` (`100` individual checks). *Disclosed as AI-assisted human review, not independent third-party annotation.*
  3. **Deterministic Rule-Based Benchmark (`24` synthetic cases, `src/utils/evaluation.ts`):** Evaluates local fallback heuristics (`classifySentiment`, `classifyThemes`, `generateGroundedResponse`) including sarcasm (`TC-18`) and rating-vs-text mismatches (`TC-17`, `TC-19`). Kept strictly separate from Live Gemini metrics.
  4. **Automated Software Tests (`npm test` / `tsx --test`):** `22/22` passed across `analytics.test.ts`, `aiPipeline.test.ts`, and `evaluation.test.ts`.
- **Verified Results:**
  - **Live Gemini (`25` locked):** Sentiment Accuracy **88.0% (`22/25`)** · Theme Macro F1 **84.5%** · Avg Case Theme F1 **93.3%** · Exact Theme Match **72.0%** · Automated Guardrails **100% (`25/25`)** · Manual Quality Checks **100/100** · Cases with Discrepancies: **9**.
  - **Synthetic Rule-Based (`24` cases):** Sentiment Accuracy **87.5% (`21/24`)** · Avg Case Theme F1 **93.1%** · Exact Theme Match **66.7%** · Guardrails **100% (`24/24`)** · Discrepancy Cases: **10**.
  - **Full 100-Review Processing Coverage:** **`100/100` processed** via graceful degradation (`90/100` Live Gemini across `9/10` batches + `10/100` Local Rule-Based fallback after Batch 10 `HTTP 503`; final Gemini synthesis failed under rate limits, so UI shows an explicitly labelled local deterministic summary).
  - **Human Approval Snapshot (Operational Metric):** `2` approved (`1` edited), `1` rejected (with note), `97` pending (`66.7%` approval rate over `3` reviewed decisions).
- **Recorded Failures & Root Causes:**
  - **`R022` (Live Sentiment Error):** Concise `3/5` negative flavour/seasoning complaint classified as `Neutral` due to understated phrasing and mid rating.
  - **`R065` (Live Theme Miss — `85.7%` F1):** Mixed `3/5` review disputing a promotional meal offer missed `Pricing & Value for Money`.
  - **`R085` (Live Sentiment + Theme Error):** Brief `4/5` review noting an omitted condiment caused both sentiment mismatch and overclassification.
  - **Batch 10 `HTTP 503` & Failed Final Synthesis:** Provider demand spikes halted Batch 10 and rate limits blocked final Gemini synthesis; resolved via per-item recovery and explicit `Local Rules` fallback labeling.
  - **Guardrail & Attribution Bugs Fixed During Build:** Overly strict `"complimentary"` substring check initially blocked valid acknowledgements of existing complimentary items; early summary scope attributed multi-restaurant datasets to `newItems[0]`; deterministic fallback templates can still suggest generic hotel checks on restaurant-only datasets (`venueType` scoping gap).
- **Audit Evidence Note:** Raw `verdicta_live_ai_evaluation.csv` is generated client-side from `localStorage` and is **not** committed as a standalone CSV in the Verdicta repository; verified evidence in the repo comprises `src/utils/evaluation.ts`, `PROJECT_REPORT.md`, and screenshots `12`–`15` (including the 25-row summary table in `14-evaluation-results-table.png`).

---

### 03 Verifica: Research Brief Generator

- **Evaluation Objective:** Verify lexical retrieval quality over primary EV PDFs, deterministic numerical/unit/geography/period claim verification, abstention on out-of-corpus queries, and single-page A4 PDF export fidelity.
- **Datasets & Methodologies:**
  1. **Synthetic Deterministic Fixture Suite (`scripts/run_evals.ts`, `25` cases):** Saved in `data/evaluation_results.json`.
  2. **Local PDF Retrieval Benchmark (`npm run kb:eval`, `20` queries):** `17` evidence-backed + `3` no-evidence queries against `5` PDFs (`671` pages, `626` usable, `1,537` chunks), saved in `data/retrieval_eval_results.json`.
  3. **Real-Document 25-Case E2E Suite (`scripts/run_e2e_eval.ts`, `25` cases):** `14` full local-KB pipeline runs (`E2E-01`–`E2E-14`) + `11` adversarial/numeric claim probes (`E2E-15`–`E2E-25`), with both initial baseline (`data/e2e_eval_baseline_results.json`) and post-correction (`data/e2e_eval_results.json`) preserved.
  4. **Bounded Live Gemini Integration Check (`BRF-1796457551529`):** Controlled run on `gemini-3.5-flash-lite` (`4/6` API calls, `16.88s`, `₹0`, Google Search grounding disabled).
  5. **Unit & Integration Tests (`npm test`):** `32/32` passing (`citationEngine.test.ts`, `knowledgeBase.test.ts`, `pipelines.test.ts`).
- **Verified Results:**
  - **Synthetic Fixtures (`25`):** `25/25 (100%)`, Citation Coverage `20/25 (80%)`, Citation Correctness `20/20 (100%)`, Numerical Accuracy `25/25 (100%)`, Unsupported Leakage `0/10 (0%)`, Abstention `5/5 (100%)`, URL Validity `20/20 (100%)`.
  - **Retrieval Benchmark (`20`):** `Hit@1` `14/17 (82.4%)` (down from `15/17` before coverage-weight tuning), `Hit@3 & Hit@5` `16/17 (94.1%)`, Page Reference Correctness `74/74 (100%)`, No-Evidence `3/3 (100%)`, Avg/p95 latency `26.7 ms / 75 ms`.
  - **Real-Doc E2E (`25`):** Baseline `16/25 (64.0%)` (Citation `19/22`, Numeric `15/19`, Abstention `2/3`, Unsupported Leak `1/16`) -> Post-correction `25/25 (100.0%)` (after 3 dataset page-label fixes `p.111->p.100`, 1 harness warning-pair fix, and system tuning on the same 25-case set).
  - **Bounded Live Gemini (`BRF-1796457551529`):** `partial` status; `3/5 (60%)` claims passed deterministic rules (rule match rate, not factual accuracy); `2/5` `Unsupported` excluded (`10,000 -> 11,500 crore INR`, `1,800` fast chargers); `1` ungrounded synthesis number group withheld; 1-page A4 PDF valid (`5,856` bytes).
- **Recorded Failures & Root Causes:**
  - **`RET-17` (Still Failing):** Query `"EV charging infrastructure rollout India 2024"` ranked relevant `$200B` report rollout pages (`p.24`, `p.56`) and `IEMI-2025 p.47` above the target benchmark pages, so `RET-17` remains `pass=false`.
  - **E2E Baseline Failures (`9/25`):** `40 000` space-separated thousands missed tokenizer (`E2E-01`, `E2E-17`); `277`-char `₹90,000 crore` sentence exceeded `270`-char ceiling (`E2E-02`); `E2E-11` Cartesian `docId x page` check triggered false table warning; `E2E-14` Switzerland crypto tariff matched generic words (`electricity`, `tariff`, `regulation`); `E2E-20`/`E2E-23` contradictions needed `Unsupported` instead of `Needs Review`.
  - **Live Gemini Limitations (`BRF-1796457551529`):** `marketSizeIndicators` rendered empty (`[]`) after Stage 5 stripped an ungrounded figure, and LLM extraction surfaced methodology boilerplate (`CLM-001`) unlike the deterministic heuristic filter.

---

### 04 Opervia: Hotel Operations Exception and Briefing Agent

- **Evaluation Objective:** Verify spreadsheet ingestion/validation, deterministic exception detection across 5 operational rules and 10 data-quality checks, strict `NotePlan` structured output validation, fallback safety, and SHA-256 export approval gating.
- **Datasets & Methodologies (`docs/VERIFICATION.md`, `scripts/evaluate.py`):**
  1. **100-Row Synthetic Baseline (`data/sample_operations.csv` + `data/ground_truth.csv`):** Cycles 20 scenario templates 5× plus duplicate IDs on rows 100–101, evaluated against fixed analysis date `2026-12-05`.
  2. **32-Row Independent Edge-Case Suite (`data/edge_cases_operations.csv` + `data/edge_cases_ground_truth.csv`):** Distinct test rows covering boundary dates (`due == 2026-12-05`), overlapping rules (`EC-14`), and all 10 validation error types (`EC-20`–`ec-dup`).
  3. **6 Pipeline, Fallback & Approval Checks (`EP-01`–`EP-06`):** Tests malformed CSV/XLSX/PDF rejection, Gemini exception fallback without secret leakage, invented-category `NotePlan` rejection, and edit-induced approval invalidation.
  4. **Automated Pytest Suite (`pytest -q`):** `49/49` passed (`42` workflow + `7` API tests; Gemini mocked).
  5. **Controlled Live Gemini Verification:** Single-request UI runs (`use_gemini=true`) testing legacy `gemini-2.5-flash` and active `gemini-3.8-flash`.
- **Verified Results:**
  - **Baseline (`100` rows):** Row TP/FP/FN/TN `56/0/0/44` (`1.000` P/R/F1); Label TP/FP/FN/TN `67/0/0/1433` (`1.000` P/R/F1).
  - **Edge Cases (`32` rows):** Row TP/FP/FN/TN `22/0/0/10` (`1.000` P/R/F1); Label TP/FP/FN/TN `23/0/0/457` (`1.000` P/R/F1).
  - **Pipeline Checks:** `6/6` passed (`EP-01`–`EP-06`).
  - **Automated Tests:** `49/49` passed (`pytest`).
  - **Live Gemini Runs:** `gemini-2.5-flash` returned `HTTP 404 NOT_FOUND` -> triggered clean `Fallback` mode (`07_gemini_fallback.png`) with zero retries and unchanged counts; `gemini-3.8-flash` succeeded (`HTTP 200`, `noteSource: "Gemini-assisted"`, `08_gemini_assisted.png`), keeping Critical categories first and preserving all deterministic metrics (`56` needing attention, `67` findings, `21` invalid rows).
- **Recorded Failures & Root Causes:**
  - **Live `gemini-2.5-flash` `HTTP 404 NOT_FOUND`:** Early unlogged exception swallowed the exact failure cause; integration hardening added sanitized error classification (`HTTP 404 NOT_FOUND`) and explicit `Fallback` vs. `Deterministic` status distinction.
  - **Hallucinated Category Guard (`EP-05`):** Demonstrated via mocked `NotePlan` validation (`extra="forbid"`, `strict=True`, exact set equality) rejecting invented categories and falling back to deterministic ordering.
  - **Methodological Limitation:** Deterministic `1.000` F1 applies strictly to the synthetic fixtures (`20` repeated templates + `32` edge cases) and does not measure unseen hotel spreadsheet variations or open-ended LLM prose quality.
