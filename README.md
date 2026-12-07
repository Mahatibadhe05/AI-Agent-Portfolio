<div align="center">

![AI Agents in Action — Portfolio Hero](assets/branding/portfolio-hero.svg)

<br/>

![Focus](https://img.shields.io/badge/Internship-BHASA%20AI--Agent%20Portfolio-7953B0?style=flat-square)
![Systems](https://img.shields.io/badge/Systems%20Built-4%20Full--Stack%20Agents-A16AA8?style=flat-square)
![Grounding](https://img.shields.io/badge/Architecture-Deterministic%20%2B%20LLM-75608F?style=flat-square)
![Oversight](https://img.shields.io/badge/Responsible%20AI-Citations%20%26%20Human%20Gates-9556A0?style=flat-square)

</div>

---

## Overview

**AI Agents in Action** is an evidence-driven AI engineering internship portfolio developed for the **BHASA AI-Agent Internship** initiative associated with **K. J. Somaiya Institute of Engineering and Information Technology (KJSIEIT / KJSIT)**, Sion, Mumbai.

Across four distinct real-world domains—campus policy Q&A, hospitality review intelligence, market research fact-checking, and hotel operations auditing—these systems demonstrate a consistent engineering principle: **use LLMs where semantic synthesis helps, but anchor numbers, citations, privacy boundaries, and publication gates in deterministic code and empirical evaluation.**

### Quick Navigation

- [Portfolio at a Glance](#portfolio-at-a-glance)
- [Featured Projects](#featured-projects) (`01 Querya` · `02 Verdicta` · `03 Verifica` · `04 Opervia`)
- [Self-Contained Source Snapshots](#self-contained-source-snapshots)
- [Engineering Capabilities](#engineering-capabilities)
- [Evaluation and Evidence Summary](#evaluation-and-evidence-summary)
- [Responsible AI Safeguards](#responsible-ai-safeguards)
- [Internship Requirements Coverage](#internship-requirements-coverage)
- [Demo Recordings](#demo-recordings)
- [Technical Learnings](#technical-learnings)
- [Author and Internship Context](#author-and-internship-context)

---

## Portfolio at a Glance

![Portfolio Overview](assets/branding/portfolio-overview.svg)

![Four-Project Showcase](assets/branding/project-showcase.svg)

---

## Featured Projects

### 01 · Querya — Campus FAQ Agent

![Querya Banner](assets/querya/project-banner.svg)

- **Problem Domain:** Institutional policy & academic handbook retrieval (`KJSIEIT / KJSIT`, historical `2021–2022` PDFs)
- **Problem Statement:** Students and staff waste time searching eight separate handbooks manually, while ungrounded LLM chatbots frequently hallucinate rules, fees, or citation pages.
- **Solution Overview:** Document-only RAG assistant indexing `8` institutional PDFs (`110` pages, `123` chunks, `123` `768d` vectors) using hybrid cosine (`0.78`) + lexical (`0.22`) retrieval, visual Y/X PDF layer reconstruction, deterministic `citationKey` mapping, and fail-closed verbatim quote validation.

<p align="center">
  <img src="assets/querya/screenshots/chat-grounded-answer.png" alt="Querya grounded answer with sequential citation cards" width="88%"/>
</p>

- **Core Capabilities:** Sequential `[1]`, `[2]` citations with PDF/printed page modals · Document scope filtering · Fail-closed refusal on absent/unverified facts · Prompt-injection isolation via XML tags.
- **Technology Stack:** `React 19`, `TypeScript`, `Vite 8`, `Tailwind CSS v4`, `Express 4`, `pdfjs-dist`, `@google/genai` (`gemini-3.5-flash-lite`, `gemini-embedding-001`), `node:test`.
- **Verified Evaluation Highlight:** **`29 / 30` (`96.7%`)** on the unmodified historical 30-case benchmark (`0` hallucinated claims; `9/9` refusal & out-of-scope pass) + **`36 / 36`** offline tests passing locally (`30` portable + `6` local-corpus) + 3 controlled live diagnostic regression runs.
- **Key Limitation / Learning:** `TC-006` failed strict keyword grading (`"outstanding"` absent), and Run #3 exposed heading carryover (`1.3.2 ESE`) causing PG grading page `p.5` to drop outside top-10 on broad grading queries.

> **Links:** [Browse Source Code](01-Querya/) · [Detailed Case Study](projects/01-querya.md) · [Evaluation Evidence](evaluation/EVALUATION_SUMMARY.md#01-querya-campus-faq-agent) · [Demo Video (`2m 35s`)](https://drive.google.com/file/d/1jtmEHwLrYaz_5vsG6aP9dfcE7GJ9f7L4/view?usp=sharing) · [Original Repo *(private)*](https://github.com/Mahatibadhe05/Querya)

---

### 02 · Verdicta — Review Summariser

![Verdicta Banner](assets/verdicta/project-banner.svg)

- **Problem Domain:** Hospitality guest feedback intelligence & response drafting (`100` Hyderabad Zomato reviews across `64` restaurants)
- **Problem Statement:** Reading large review CSVs manually is slow, yet unmoderated AI auto-replies risk leaking guest/staff PII or inventing unauthorised refunds and escalation claims.
- **Solution Overview:** Full-stack review intelligence pipeline with automatic column stripping and PII redaction (`piiRedactor.ts`), paced 10-review Gemini batching (`gemini-4-hydrogen`), explicit `Local Rules` fallback on API failures, promise/compensation guardrails, and a mandatory Human Approval Queue before CSV export.

<p align="center">
  <img src="assets/verdicta/screenshots/01-dashboard.png" alt="Verdicta executive dashboard showing 90 Live Gemini and 10 Local Rules coverage" width="88%"/>
</p>

- **Core Capabilities:** RFC-4180 CSV parser with `source_row` tracking · Pre-send PII/staff-name/URL redaction · 7-theme multi-label taxonomy · Tone-selectable `Response Studio` · `Approval Queue` (`Approve`, `Edit`, `Reject` with notes) · Blind retrospective evaluation mode.
- **Technology Stack:** `React 19`, `TypeScript`, `Vite 8`, `Tailwind CSS v4`, `Recharts`, `Express 4`, `@google/genai` (`gemini-4-hydrogen`), browser `localStorage`, `node:test`.
- **Verified Evaluation Highlight:** **`88.0%` (`22 / 25`)** sentiment accuracy and **`84.5%`** Theme Macro F1 (`93.3%` avg case F1, `100%` guardrail pass) on 25 blind-locked retrospective Gemini reviews, plus **`87.5%` (`21 / 24`)** on a separate synthetic rule benchmark and **`22 / 22`** automated unit tests.
- **Key Limitation / Learning:** Batch 10 (`10/100` reviews) and final Gemini synthesis hit `503`/rate limits (resolved transparently via `Local Rules` fallback), and `9` live discrepancy cases (`R022`, `R065`, `R085`) highlighted missed implicit pricing cues and brief 3-star complaints.

> **Links:** [Browse Source Code](02-Verdicta/) · [Detailed Case Study](projects/02-verdicta.md) · [Evaluation Evidence](evaluation/EVALUATION_SUMMARY.md#02-verdicta-review-summariser) · [Demo Video (~`2m 20s`)](https://drive.google.com/file/d/1DdZiIpvXtEzfEskb5gZf1WNCjcmcLoGs/view?usp=sharing) · [Original Repo *(private)*](https://github.com/Mahatibadhe05/Verdicta)

---

### 03 · Verifica — Research Brief Generator

![Verifica Banner](assets/verifica/project-banner.svg)

- **Problem Domain:** Evidence-grounded electric mobility market research & claim verification (`5` primary NITI Aayog / IEA / WRI India PDFs)
- **Problem Statement:** General-purpose LLMs invent market figures, swap units (`GWh` vs. `TWh`), conflate US/global numbers with India data, and present `2030` targets as current facts.
- **Solution Overview:** A `₹0`-cost research agent combining a **SQLite FTS5 + BM25 Local Knowledge Base** (`671` pages, `626` usable, `1,537` chunks) and optional quota-capped Gemini mode (`gemini-3.5-flash-lite`, max `6` calls, Search disabled) with exact unit-converted claim auditing and guaranteed single-page A4 PDF export.

<p align="center">
  <img src="assets/verifica/screenshots/offline-research-brief.jpg" alt="Verifica offline research brief showing verified claims and Needs Review isolation" width="88%"/>
</p>

- **Core Capabilities:** Dual `local_kb` (`₹0` offline) & `live_gemini` modes · 5-stage SSE progress stream · Exact unit/geography/period verification (`Supported`, `Needs Review`, `Unsupported`) · `[Forecast]` vs. `[Policy Target]` horizon tagging · Clickable 1-page A4 `pdfkit` export.
- **Technology Stack:** `React 19`, `TypeScript`, `Vite 8`, `Tailwind CSS v4`, `Recharts`, `Node.js v24` (`node:sqlite` + `FTS5`), `Express 4`, `Zod 4`, `pdfjs-dist`, `pdfkit`, `@google/genai`, `node:test`.
- **Verified Evaluation Highlight:** **`25 / 25`** synthetic fixtures (`0%` unsupported leakage) · **`16 / 17` (`94.1%`)** Hit@3 retrieval (`74/74` page validity, `RET-17` fail) · **`16 / 25` -> `25 / 25`** real-doc E2E after tuning · **`32 / 32`** unit tests · Bounded live Gemini (`4/6` calls, `₹0`, `3/5` rule-supported, `1` ungrounded synthesis figure withheld).
- **Key Limitation / Learning:** `RET-17` still fails target page rankings without overfitting; `45` scanned pages lack OCR; and while `Unsupported` claims are withheld and `Needs Review` is flagged in a banner, PDF/Markdown export buttons do not yet require an explicit human confirmation lock.

> **Links:** [Browse Source Code](03-Verifica/) · [Detailed Case Study](projects/03-verifica.md) · [Evaluation Evidence](evaluation/EVALUATION_SUMMARY.md#03-verifica-research-brief-generator) · [Demo Video](https://drive.google.com/file/d/17jv9hODjjQu0tWAjEC0CdPXw9iBO39FA/view?usp=sharing) · [Original Repo *(private)*](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent)

---

### 04 · Opervia — Hotel Operations Exception & Briefing Agent

![Opervia Banner](assets/opervia/project-banner.svg)

- **Problem Domain:** Hospitality spreadsheet data-quality auditing, exception triage, and shift handover briefings
- **Problem Statement:** Manual spreadsheet checks miss overdue tasks or conflicting room statuses (`available` + `open` maintenance), while sending raw rows to an LLM risks miscounted operational totals and schema drift.
- **Solution Overview:** A fixed-order, tool-using Python workflow where deterministic modules handle CSV/XLSX ingestion, `10` data-quality checks, `5` operational rules, and all metrics; optional Gemini (`gemini-3.8-flash`) receives only aggregate `{key, count, severity}` counts validated via strict Pydantic `NotePlan` (`extra="forbid"`, `strict=True`), and exports require server-side SHA-256 human approval.

<p align="center">
  <img src="assets/opervia/screenshots/01_overview.png" alt="Opervia hotel operations dashboard showing 56 records needing attention and 67 findings" width="88%"/>
</p>

- **Core Capabilities:** Bounded CSV/XLSX ingestion (`5 MiB`, `10k` rows) · `5` operational rules + `10` data-quality checks · Formula-escaped findings CSV · Strict `NotePlan` AI ranking (`Deterministic` vs. `Gemini-assisted` vs. `Fallback`) · SHA-256 content-bound approval gate (`HTTP 409` on unapproved or edited drafts).
- **Technology Stack:** `Python 3.11+`, `pandas`, `openpyxl`, `pydantic`, `google-genai` (`gemini-3.8-flash`), `React`, `TypeScript`, `Tailwind CSS`, `Streamlit` (secondary UI), `pytest`.
- **Verified Evaluation Highlight:** **`1.000`** Precision/Recall/F1 across both **`100`** baseline rows (`56` row TP, `67` label TP) and **`32`** independent edge cases (`22` row TP, `23` label TP) · **`6 / 6`** pipeline/approval checks · **`49 / 49`** pytest tests (Gemini mocked) · Controlled live `gemini-2.5-flash` (`404` -> `Fallback`) and `gemini-3.8-flash` (`200 OK` -> `Gemini-assisted`) runs.
- **Key Limitation / Learning:** Evaluation uses synthetic fixtures (`20` repeated templates + `32` edge cases); `RUN_STORE` is session-scoped in RAM (up to `32` runs); and isolating Gemini strictly to aggregate category ordering prevented any metric corruption during the live `404` model failure.

> **Links:** [Browse Source Code](04-Opervia/) · [Detailed Case Study](projects/04-opervia.md) · [Evaluation Evidence](evaluation/EVALUATION_SUMMARY.md#04-opervia-hotel-operations-exception-and-briefing-agent) · [Demo Video](https://drive.google.com/file/d/1UWladihw0hfm7e5X81Pnttd5ym1EZ2cn/view?usp=sharing) · [Original Repo *(public)*](https://github.com/Mahatibadhe05/Opervia-AI-Workflow-Automation-Agent)

---

## Self-Contained Source Snapshots

To ensure evaluators can inspect all frontend/backend code, configurations, automated tests, and public evaluation artifacts directly inside this portfolio (even while `Querya`, `Verdicta`, and `Verifica` remain private repositories), publication-safe snapshots of each published GitHub revision are included at the top level:

| Portfolio Folder | Source Repository & Visibility | Authoritative Commit | Files | Excluded Materials & Reproducibility Notes |
| :--- | :--- | :--- | :---: | :--- |
| [`01-Querya/`](01-Querya/) | [Querya](https://github.com/Mahatibadhe05/Querya) *(private)* | `c21ca5df` | `85` | Excludes `.env`, `node_modules/`, `dist/`, `knowledge_base/*.pdf` (8 institutional PDFs), `data/` JSON/vector stores, `demo/querya-demo.mp4` (deleted in `c21ca5d`), and 2 unused `public/assets/aistudio/*.png` files (`>1.3 MB`). Portable tests (`30`) run offline; full RAG ingestion/chat requires placing the 8 PDFs and setting `GEMINI_API_KEY`. |
| [`02-Verdicta/`](02-Verdicta/) | [Verdicta](https://github.com/Mahatibadhe05/Verdicta) *(private)* | `11cc0e72` | `55` | Excludes `.env`, `node_modules/`, `dist/`, raw Kaggle Zomato CSVs, and 1 unused `public/assets/aistudio/*.png` file (`1.56 MB`). Automated tests (`22/22`) and `src/data/demoReviews.ts` synthetic demo run offline; live Gemini calls require `GEMINI_API_KEY`. |
| [`03-Verifica/`](03-Verifica/) | [Verifica](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent) *(private)* | `bd93f28b` | `72` | Excludes `.env`, `node_modules/`, `dist/`, `data/sources/*.pdf` (5 public EV PDFs linked in `03-Verifica/README.md`), `data/verifica.db*`, and 1 unused `public/assets/aistudio/*.png` file (`2.21 MB`). Unit tests (`32/32`) and 25 synthetic fixtures run offline; local KB ingestion/retrieval benchmarks require downloading the 5 PDFs. |
| [`04-Opervia/`](04-Opervia/) | [Opervia](https://github.com/Mahatibadhe05/Opervia-AI-Workflow-Automation-Agent) *(public)* | `099c87d0` | `63` | Exact publication-safe snapshot of `099c87d0`; excludes `.env`, `.venv/`, `node_modules/`, `dist/`, and local rollback `.zip` archives. All `49` pytest tests, synthetic `100`-row/`32`-row evaluations, and `Deterministic` mode run offline; optional Gemini prioritization requires `GEMINI_API_KEY`. |

*All original project licensing and attribution notices (including [Opervia `LICENSING.md`](04-Opervia/LICENSING.md) and `metadata.json` / `package.json` dependency manifests) are preserved without adding an unauthorized repository-wide license.*

---

## Engineering Capabilities

![Cross-Project Engineering Capabilities](assets/branding/agent-capabilities.svg)

Across the four projects, LLM components are deliberately paired with deterministic engineering layers rather than left unconstrained:

- **Retrieval & Grounding:** Hybrid cosine + lexical retrieval (`Querya`) and SQLite `FTS5` + `BM25` with domain synonyms and coverage thresholds (`Verifica`).
- **Schema-Constrained Generation:** Typed JSON schemas with `citationKey` bindings (`Querya`), Gemini `ResponseSchema` (`Verdicta`), Zod validation (`Verifica`), and Pydantic `NotePlan` with `extra="forbid"` (`Opervia`).
- **Deterministic Validation & Guardrails:** Fail-closed verbatim substring verification (`Querya`), compensation/escalation regex + context checks (`Verdicta`), zero-tolerance unit-converted claim auditing (`Verifica`), and `5` operational + `10` data-quality rules (`Opervia`).
- **Resilience & Cost Control:** Paced `5 RPM` batching with partial recovery and `Local Rules` fallback (`Verdicta`), `₹0` offline mode and `max 6` request budget (`Verifica`), and `15s` no-retry `Fallback` isolation (`Opervia`).

---

## Evaluation and Evidence Summary

![Verified Evaluation Snapshot](assets/branding/evaluation-overview.svg)

Each system requires its own evaluation methodology—comparing RAG Q&A pass rates directly against multi-label F1 or deterministic spreadsheet rule F1 would be misleading. Full case-by-case outcomes and raw artifact links are documented in **[evaluation/EVALUATION_SUMMARY.md](evaluation/EVALUATION_SUMMARY.md)**.

| Project | Evaluation Set Size | Verified Primary Results | Recorded Failure / Discrepancy Evidence | Evidence Link |
| :--- | :--- | :--- | :--- | :--- |
| **01 · Querya** | `30` benchmark Q&A + `7` live queries (Runs #1–#3) + `36` unit tests | `29/30` (`96.7%`) historical; `36/36` offline tests locally | `TC-006` strict keyword fail; `ref="[5]"` bug; PG `p.5` retrieval drop; `503` halt | [Evaluation Summary](evaluation/EVALUATION_SUMMARY.md#01-querya-campus-faq-agent) |
| **02 · Verdicta** | `25` blind live reviews + `24` synthetic cases + `22` unit tests | Live: `88.0%` sent., `84.5%` Macro F1; Synth: `87.5%`; `22/22` tests | `9` live discrepancies (`R022`, `R065`, `R085`); Batch 10 `503` + synthesis rate limit | [Evaluation Summary](evaluation/EVALUATION_SUMMARY.md#02-verdicta-review-summariser) |
| **03 · Verifica** | `25` fixtures + `20` retrieval + `25` E2E + `1` live run + `32` tests | `25/25` fixt; `16/17` Hit@3; `16->25/25` E2E; `3/5` live rule match | `RET-17` remains `pass=false`; `9` baseline E2E fails; `2/5` live `Unsupported` | [Evaluation Summary](evaluation/EVALUATION_SUMMARY.md#03-verifica-research-brief-generator) |
| **04 · Opervia** | `32` edge cases + `6` pipeline checks + `100` baseline + `49` pytest | `1.000` F1 on baseline & edge cases; `6/6` pipeline; `49/49` pytest | Live `gemini-2.5-flash` `HTTP 404` -> `Fallback`; mocked `EP-05` schema rejection | [Evaluation Summary](evaluation/EVALUATION_SUMMARY.md#04-opervia-hotel-operations-exception-and-briefing-agent) |

---

## Responsible AI Safeguards

| Safeguard Dimension | Implemented Across Portfolio | Verified Boundaries & Remaining Risks |
| :--- | :--- | :--- |
| **Privacy & Data Minimization** | **Verdicta** strips reviewer columns and redacts PII/staff names/URLs before Gemini calls; **Opervia** sends only `{key, count, severity}` category totals; **Querya** & **Verifica** transmit zero user PII. | Regex PII redaction in Verdicta cannot catch 100% of un-prefixed standalone names without human preview inspection. |
| **Source Attribution & Grounding** | **Querya** binds `[1]`, `[2]` to verbatim excerpts & PDF/printed pages; **Verifica** binds every number to physical PDF pages, editions, and official URLs. | Grounding checks verify passage alignment—not whether historical `2021–2022` manuals or external PDFs contain upstream errors. |
| **Prompt Injection & Error Honesty** | XML untrusted delimiters isolate user/document text (**Querya**, **Verdicta**, **Verifica**); API keys stay server-side with error redaction; `429`/`503`/`404` errors surface distinctly from normal outputs. | Free-tier upstream providers can still return transient `503`/`429` errors under demand spikes. |
| **Human Approval Before Export** | **Verdicta** locks CSV export strictly to human-approved items; **Opervia** binds `.md`/`.txt` exports to SHA-256 content hashes (`HTTP 409` if edited). | **Verifica** highlights `Needs Review` items in a banner and ledger but does not lock its `PDF`/`Markdown` export buttons (`Partially verified`). **Querya** is read-only Q&A (`Not applicable`). |

---

## Internship Requirements Coverage

Full evidence mapping and remaining submission actions are maintained in **[evaluation/REQUIREMENTS_TRACEABILITY.md](evaluation/REQUIREMENTS_TRACEABILITY.md)**.

| Requirement | 01 · Querya | 02 · Verdicta | 03 · Verifica | 04 · Opervia |
| :--- | :--- | :--- | :--- | :--- |
| **Short write-up** (problem, approach, failures, metrics) | Verified | Verified | Verified | Verified |
| **~20–30 evaluation cases** | Verified (`30`) | Verified (`25` + `24`) | Verified (`25` + `20` + `25`) | Verified (`32` + `6` + `100`) |
| **Correct & incorrect outputs recorded** | Verified | Verified | Verified | Partially verified *(live `404` fallback; `0` rule errors)* |
| **No personal data in prompts** | Verified | Verified | Verified | Verified |
| **Sources cited where applicable** | Verified | Not applicable *(reviews)* | Verified | Not applicable *(ops CSV)* |
| **Human approval before publish/export** | Not applicable *(read-only)* | Verified | Partially verified *(banner/ledger, no export lock)* | Verified |
| **Two-minute demo recording** | Verified | Verified | Verified | Verified |

---

## Demo Recordings

All four narrated walkthroughs are indexed in **[DEMOS.md](DEMOS.md)** with plain-English walkthrough summaries:

- **01 · Querya (`2m 35s`):** [Watch on Google Drive](https://drive.google.com/file/d/1jtmEHwLrYaz_5vsG6aP9dfcE7GJ9f7L4/view?usp=sharing)
- **02 · Verdicta (~`2m 20s`):** [Watch on Google Drive](https://drive.google.com/file/d/1DdZiIpvXtEzfEskb5gZf1WNCjcmcLoGs/view?usp=sharing)
- **03 · Verifica:** [Watch on Google Drive](https://drive.google.com/file/d/17jv9hODjjQu0tWAjEC0CdPXw9iBO39FA/view?usp=sharing)
- **04 · Opervia:** [Watch on Google Drive](https://drive.google.com/file/d/1UWladihw0hfm7e5X81Pnttd5ym1EZ2cn/view?usp=sharing)

---

## Technical Learnings

1. **Prompt wording cannot fix broken document extraction:** Auditing raw `pdfjs-dist` coordinates in Querya exposed `98` overlapping `(x, y)` runs in `06+Examination++Policy.pdf`; visual Y/X reconstruction solved table extraction defects that prompting alone could not.
2. **Numeric prompt labels leak into LLM citations:** Exposing `ref="[5]"` inside Querya prompts caused the model to emit `[5]` instead of output array indices—switching to semantic `citationKey` identifiers eliminated index drift deterministically.
3. **Deterministic guardrails catch what LLMs miss:** In Verifica's live run, `gemini-3.5-flash-lite` produced `2/5` unsupported claims and `1` ungrounded synthesis figure, all intercepted by `citationEngine.ts` and `validateBriefCitations` before PDF generation.
4. **Shrink the LLM blast radius:** Opervia proved that giving an LLM only `{key, count, severity}` category totals—validated by strict Pydantic `NotePlan` schemas—delivers helpful prioritization while guaranteeing `100%` arithmetic fidelity even when `gemini-2.5-flash` returns `HTTP 404`.
5. **Honest baselines beat inflated metrics:** Preserving Querya's `TC-006` failure (`96.7%`), Verifica's `16/25` baseline and failing `RET-17`, and Verdicta's `90/100` mixed coverage gives reviewers verifiable engineering signal.

---

## Author and Internship Context

- **Author:** Mahati Badhe ([GitHub `@Mahatibadhe05`](https://github.com/Mahatibadhe05))
- **Initiative:** **BHASA AI-Agent Internship**
- **Academic Context:** Projects developed around institutional and applied engineering use cases associated with **K. J. Somaiya Institute of Engineering and Information Technology (KJSIEIT / KJSIT)**, Sion, Mumbai *(all four repositories are independent student portfolio prototypes, not official college or commercial services).*
- **Original Repositories:** [Querya *(private)*](https://github.com/Mahatibadhe05/Querya) · [Verdicta *(private)*](https://github.com/Mahatibadhe05/Verdicta) · [Verifica *(private)*](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent) · [Opervia *(public)*](https://github.com/Mahatibadhe05/Opervia-AI-Workflow-Automation-Agent)
