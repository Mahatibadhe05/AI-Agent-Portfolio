![Opervia Project Banner](../assets/opervia/project-banner.svg)

# 04 · Opervia — Hotel Operations Exception & Briefing Agent

> **Deterministic ops audit & briefing.** — A fixed-order, tool-using Python workflow agent that validates hotel operations spreadsheets, flags exceptions deterministically, optionally prioritizes categories via strict Pydantic-validated Gemini output, and enforces SHA-256 content-bound human approval before report export.

[← Back to Portfolio Overview](../README.md) · [Browse Source Code](../04-Opervia/) · [Original GitHub Repository](https://github.com/Mahatibadhe05/Opervia-AI-Workflow-Automation-Agent) · [Evaluation Summary](../evaluation/EVALUATION_SUMMARY.md#04-opervia-hotel-operations-exception-and-briefing-agent) · [Demo Index](../DEMOS.md#04-opervia-hotel-operations-exception-and-briefing-agent)

---

## 1. Executive Overview

**Opervia** (Project 4 of the **BHASA AI-Agent Internship**) solves operational spreadsheet auditing for hotel teams without trusting LLMs with raw row data or arithmetic. Deterministic Python modules handle CSV/XLSX ingestion, 10 data-quality validations, 5 operational exception rules, and all severity/category counts. An optional Gemini step (`gemini-3.8-flash`) receives **only aggregated `{key, count, severity}` category totals**—never raw rows—and must pass strict Pydantic `NotePlan` validation (`extra="forbid"`, `strict=True`). Management and record notes require server-side **SHA-256 content-bound approval** before `.md`/`.txt` export.

---

## 2. Problem Statement

Hotel operations teams track maintenance, housekeeping, guest payments, and safety incidents across daily spreadsheets. Manual row-by-row auditing misses overdue tasks or conflicting room statuses (such as a room marked `available` while maintenance is still `open`), while passing raw spreadsheets directly to an LLM risks miscounted metrics, schema hallucinations, and exposure of operational records.

---

## 3. Intended Users & Practical Use Case

- **Duty Operations Managers:** Reviewing daily exception queues (`Critical` vs. `Warning`), triaging conflicting room statuses, and approving shift handover briefings.
- **Department Leads (Engineering, Housekeeping, Revenue Desk):** Inspecting individual record drawers (`OP-003`) and exporting approved follow-up notes or formula-safe raw findings CSVs.

> **Disclaimer:** Opervia is a student portfolio prototype using synthetic fixtures (`100` baseline + `32` edge-case rows) and does not reflect real hotel production traffic.

---

## 4. Project Objectives

1. Ingest bounded UTF-8 CSV and first-sheet XLSX files (`<= 5 MiB`, `<= 10,000` rows, `<= 64` columns) safely.
2. Separate data-quality validation (`10` error checks, excluding invalid rows from rule evaluation) from `5` deterministic operational exception rules.
3. Constrain optional Gemini usage strictly to category prioritization over aggregate counts via `NotePlan` (`extra="forbid"`, `strict=True`) with clean `Deterministic` vs. `Fallback` provenance.
4. Enforce server-side SHA-256 content-bound human approval (`HTTP 409` on unapproved or edited drafts) and formula-escaped CSV exports.

---

## 5. Implementation Approach

The Python orchestrator (`opervia/orchestrator.py`) executes six fixed-order callable tools:
1. **`ingestion.py`:** Parses CSV/XLSX with ZIP-bomb expansion bounds (`32 MiB`).
2. **`validation.py`:** Enforces 8 required columns (`record_id`, `department`, `room_id`, `kind`, `status`, `due_date`, `priority`, `room_status`), ISO/Excel dates, non-formula department text, enum consistency, and case-insensitive `record_id` uniqueness.
3. **`exceptions.py`:** Evaluates `overdue_maintenance`, `available_room_maintenance` (`Critical`), `overdue_housekeeping`, `overdue_payment`, and `high_priority_incident` (`Critical`).
4. **`metrics.py`:** Computes row-level highest-severity totals and category counts locally.
5. **`summarizer.py`:** Renders factual Markdown locally; if Gemini is opted in, sends only `{key, count, severity}` aggregates and validates `NotePlan`.
6. **`export.py` & `api.py`:** Produces formula-escaped findings CSV (`=`, `+`, `-`, `@` prefixed) and SHA-256 approval-gated `.md`/`.txt` exports.

---

## 6. System Architecture

```mermaid
flowchart TD
    User(["[User] Duty Operations Manager"]) --> UI["[Frontend] React + TypeScript UI (or Streamlit app.py)"]
    UI <--> API["[Deterministic] Python HTTP API (api.py :8765)"]
    API --> Orch["[Deterministic] Workflow Orchestrator (orchestrator.py)"]
    Orch --> Ing["[Deterministic] CSV / XLSX Ingestion (5 MiB, 10k rows)"]
    Ing --> Val["[Deterministic] Schema & Data-Quality Validation (10 Checks)"]
    Val -->|"Valid rows"| Exc["[Deterministic] 5 Operational Rules (exceptions.py)"]
    Val -->|"Invalid rows"| Met["[Deterministic] Verified Metrics & Category Totals"]
    Exc --> Met
    Met --> Gate{"Gemini Enabled & Key Set?"}
    Gate -->|No| ModeDet["[Deterministic] Deterministic Mode"]
    Gate -->|Yes| Gem["[LLM · Gemini] gemini-3.8-flash (Aggregates Only, 15s Timeout)"]
    Gem --> Plan{"Strict NotePlan & Exact Keys Valid?"}
    Plan -->|Yes| ModeGem["[LLM · Gemini] Gemini-Assisted Prioritization"]
    Plan -->|"API Error / Invalid JSON"| ModeFB["[Deterministic] Explicit Fallback Mode"]
    ModeDet --> Draft["[Deterministic] Local Factual Note Renderer (summarizer.py)"]
    ModeGem --> Draft
    ModeFB --> Draft
    Draft --> Approve{{"[Human Gate] Review & SHA-256 Content-Bound Approval"}}
    Approve -->|"Edits invalidate hash (HTTP 409)"| Approve
    Approve -->|Exact Hash Match| ExportNote(["[Output] Approved .md / .txt Report"])
    Exc --> ExportCSV(["[Output] Formula-Escaped Findings CSV"])

    classDef det fill:#F3EDFC,stroke:#7953B0,color:#39234F,stroke-width:1.5px;
    classDef llm fill:#E4D6FA,stroke:#9556A0,color:#39234F,stroke-width:2px;
    classDef hum fill:#F3E6F6,stroke:#A16AA8,color:#39234F,stroke-width:2px;
    classDef io fill:#FFFFFF,stroke:#B69AD9,color:#39234F,stroke-width:1.5px;

    class API,Orch,Ing,Val,Exc,Met,Gate,ModeDet,Plan,ModeFB,Draft det;
    class Gem,ModeGem llm;
    class Approve hum;
    class User,UI,ExportNote,ExportCSV io;
```

---

## 7. Agent Workflow

1. **Upload & Opt-In:** User uploads a CSV/XLSX file and sets the analysis date (`Gemini` toggle is **off** by default).
2. **Validate & Detect:** Fixed-order Python tools isolate invalid rows (`21` records / `27` data-quality findings in the `100`-row baseline) and evaluate the 5 operational rules on valid rows (`40` operational findings, totaling `67` findings across `56` records needing attention).
3. **Optional Bounded Ranking:** When enabled, Gemini receives only category keys, counts, and severities (`15s` timeout, zero retries) and returns a `NotePlan` validated via Pydantic (`extra="forbid"`, `strict=True`, exact key set match).
4. **Review & Approve:** Management note and individual record follow-up notes start in `Draft` status; approving binds a SHA-256 hash to the exact content (`HTTP 409` if unapproved or edited).
5. **Export:** Approved `.md`/`.txt` notes unlock; formula-escaped findings CSV remains available for immediate triage.

---

## 8. Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Primary UI** | React, TypeScript, Vite, Tailwind CSS, Lucide icons (`frontend-import/Opervia-main/`) |
| **Secondary UI** | Streamlit (`app.py`) |
| **Backend & Orchestrator** | Python 3.11+, standard-library HTTP server (`api.py`), `opervia/` package |
| **Data & Validation** | `pandas`, `openpyxl` (read-only XLSX), `pydantic` (`NotePlan` strict schema), `hashlib` (SHA-256) |
| **AI Integration** | Google Gen AI SDK (`google-genai`), `gemini-3.8-flash` (optional) |
| **Testing** | `pytest`, `tsc --noEmit`, `vite build`, `scripts/evaluate.py` |

---

## 9. Key Implemented Features

- **Deterministic Core + Bounded AI:** Zero LLM dependency for operational counts, severities, or factual phrasing; runs cleanly offline.
- **Explicit Source Provenance & Execution Logs:** Clearly labels `Deterministic`, `Gemini-assisted`, and `Fallback` runs with sanitized stage logs.
- **Record-Level Detail Drawer (`OP-003`):** Inspects overlapping findings on a single row (`overdue_maintenance` + `available_room_maintenance`) with individual follow-up approvals.
- **Formula-Safe CSV & Content-Bound Approval:** Neutralizes spreadsheet formula injection (`=CMD()` in `EC-27`) and blocks exporting unapproved or modified drafts.

---

## 10. User Interface Screenshots

| Operations Overview (`56/100` Attention, `67` Findings) | Upload Modal & Optional Gemini Toggle |
| :---: | :---: |
| ![Opervia Overview](../assets/opervia/screenshots/01_overview.png) | ![Opervia Upload Modal](../assets/opervia/screenshots/02_upload_modal.png) |

| Exception Queue & Category Breakdown | Exception Detail Drawer (`OP-003`) |
| :---: | :---: |
| ![Opervia Exception Queue](../assets/opervia/screenshots/03_exception_queue.png) | ![Opervia Detail Drawer](../assets/opervia/screenshots/04_exception_detail_drawer.png) |

| Approved Management Note (SHA-256 Gate) | Live `gemini-2.5-flash` `404` Fallback vs. `gemini-3.8-flash` |
| :---: | :---: |
| ![Opervia Management Note](../assets/opervia/screenshots/05_management_note.png) | ![Opervia Gemini Fallback](../assets/opervia/screenshots/07_gemini_fallback.png) |

| Successful Live `gemini-3.8-flash` Prioritization |
| :---: |
| ![Opervia Gemini Assisted](../assets/opervia/screenshots/08_gemini_assisted.png) |

---

## 11. Evaluation Methodology

Evaluation executes via `scripts/evaluate.py` against fixed analysis date `2026-12-05` (`$0.00` API cost):
1. **100-Row Synthetic Baseline (`sample_operations.csv` + `ground_truth.csv`):** Cycles 20 scenario templates 5× plus duplicate IDs on rows 100–101 to verify pipeline scale and reproducibility.
2. **32-Row Independent Edge-Case Suite (`edge_cases_operations.csv` + `edge_cases_ground_truth.csv`):** Distinct rows testing boundary dates (`due == 2026-12-05`), overlapping rules (`EC-14`), and all 10 validation error types (`EC-20`–`ec-dup`).
3. **6 Pipeline, Fallback & Approval Checks (`EP-01`–`EP-06`):** Malformed CSV/XLSX/PDF rejection, Gemini exception fallback without secret leakage, invented-category `NotePlan` rejection, and edit invalidation.
4. **Automated Tests & Controlled Live Runs:** `49/49` `pytest` tests (`42` workflow + `7` API, Gemini mocked) plus live UI checks against `gemini-2.5-flash` and `gemini-3.8-flash`, and an isolated `git archive HEAD` fresh-install build without `.env`.

---

## 12. Verified Evaluation Results

| Verification Layer | Verified Outcome | Scope & Notes |
| :--- | :--- | :--- |
| **Baseline (`100` synthetic rows)** | **Row P/R/F1: `1.000`** (`56/0/0/44`) · **Label P/R/F1: `1.000`** (`67/0/0/1433`) | Deterministic rules on 20 repeated templates + dupes |
| **Independent Edge Cases (`32` rows)** | **Row P/R/F1: `1.000`** (`22/0/0/10`) · **Label P/R/F1: `1.000`** (`23/0/0/457`) | Distinct boundary, overlap, and validation-error cases |
| **Pipeline & Guardrail Checks (`6`)** | **`6 / 6` passed** (`EP-01`–`EP-06`, `0` failed) | Error handling, `NotePlan` rejection, approval lock |
| **Automated Tests (`pytest`)** | **`49 / 49` passed** (`42` workflow + `7` API, Gemini mocked) | Plus `tsc --noEmit`, `vite build`, and clean `git archive` boot |
| **Controlled Live Gemini Checks** | `gemini-2.5-flash`: **`HTTP 404` -> `Fallback`** · `gemini-3.8-flash`: **`HTTP 200` `Gemini-assisted`** | Deterministic counts unchanged (`56` attention, `67` findings, `21` invalid) |

---

## 13. Representative Successful Cases

- **`EC-14` & `OP-003` (Overlapping Findings):** Detected both `overdue_maintenance` and `available_room_maintenance` simultaneously on the same room record while counting the row once at highest severity (`Critical`).
- **`EC-27` (Formula Injection Defense):** Flagged `=CMD()` in the `department` field as `invalid_department` during validation and escaped formula prefixes in findings CSV exports.
- **Live `gemini-3.8-flash` Prioritization (`08_gemini_assisted.png`):** Returned `HTTP 200`, passed strict `NotePlan` validation, kept `Critical` categories (`High priority incident`, `Available room maintenance`) first, and preserved exact counts (`100` rows, `56` attention, `67` findings).

---

## 14. Representative Incorrect Outputs & Failure Cases

- **Live `gemini-2.5-flash` `HTTP 404 NOT_FOUND` (`07_gemini_fallback.png`):** Controlled live request against legacy `gemini-2.5-flash` failed with `HTTP 404`. Opervia logged `WARNING | Gemini API error (HTTP 404 NOT_FOUND). Used deterministic fallback.`, preserved all `67` findings, and kept the workflow operational.
- **Initial Unlogged Fallback Cause (Fixed During Hardening):** An earlier live failure fell back safely without recording the precise exception reason; hardening added sanitized error classification and zero-retry timeout enforcement (`15s`).
- **Mocked Hallucinated Category Rejection (`EP-05`):** Verified that if an LLM injects an unlisted category key into JSON, `NotePlan` (`extra="forbid"`, `strict=True`, exact key-set equality) rejects it and triggers `Fallback` mode.
- **Audit Note on Deterministic Accuracy:** Because deterministic rules match the synthetic ground truth at `1.000` F1 (`0` FP / `0` FN), there are zero rule-classification errors recorded on the synthetic suite (`Partially verified` on Requirement B3).

---

## 15. Failure Analysis

The primary real-world failure mode in tool-using spreadsheet workflows is **upstream model deprecation or schema drift** (`HTTP 404` on `gemini-2.5-flash` and potential category hallucination). By isolating Gemini strictly to category key ordering over aggregate counts—never row parsing or arithmetic—and validating responses with `extra="forbid"` Pydantic schemas, Opervia ensures model failures degrade gracefully to deterministic ordering without corrupting a single operational metric.

---

## 16. Known Limitations

- **Synthetic Evaluation Scope:** Baseline and edge-case fixtures are synthetic; `1.000` F1 does not establish real hotel production accuracy.
- **Single-Worksheet XLSX Scope:** Reads only the first worksheet without joining external PMS, billing, or maintenance databases.
- **In-Memory Session Persistence:** `RUN_STORE` retains up to `32` runs in server RAM; server restarts or browser refreshes clear unexported edits and approvals.
- **Prototype Licensing & Local Scope:** Intended for localhost demonstration (`127.0.0.1:8765`); no project-wide open-source license assigned without owner authorization (`LICENSING.md`).

---

## 17. Responsible AI Safeguards

- **Strict Data Minimization:** Zero raw spreadsheet rows, `record_id`s, dates, or department text ever leave the local machine—Gemini receives only `{key, count, severity}` category totals.
- **SHA-256 Content-Bound Human Approval:** Any edit to an approved note invalidates its hash and blocks `.md`/`.txt` export (`HTTP 409`) until re-approved.
- **Formula-Injection & Path-Traversal Defense:** Escapes leading `=`, `+`, `-`, `@` in CSV exports and rejects traversal/dotfile paths (`HTTP 403`).
- **Clean Publication Provenance:** Replaced uncertain-provenance AI Studio raster images with locally authored SVGs in the clean GitHub publication history (`LICENSING.md`).

---

## 18. Technical Decisions & Trade-Offs

- **Aggregate-Only LLM Boundary vs. End-to-End LLM Summarization:** Eliminated hallucinated counts and raw data leakage by keeping all prose templates and numbers deterministic, trading stylistic variety for guaranteed numerical fidelity.
- **In-Memory `RUN_STORE` vs. Database:** Kept setup zero-config (`api.py` + `vite build`) for fast local demos, trading multi-session durability.

---

## 19. Engineering Learnings

- Restricting LLMs to narrow, schema-validated coordination roles (`NotePlan`) dramatically reduces failure blast radius compared to free-form text generation.
- Content-bound SHA-256 approval gates ensure human sign-off applies to the *exact* exported text rather than a stale pre-edit version.
- Explicit provenance badges (`Deterministic` vs. `Gemini-assisted` vs. `Fallback`) turn API errors into transparent, debuggable operational states.

---

## 20. Planned Future Improvements

- Add SQLite/PostgreSQL persistence so runs, edits, and SHA-256 approvals survive server restarts.
- Support multi-sheet XLSX workbooks and configurable rule thresholds per property.
- Validate against anonymized real hospitality operations logs once data-sharing permissions are secured.

---

## 21. Links & Evidence

- **Portfolio Source Snapshot:** [`04-Opervia/`](../04-Opervia/) (`63` files from published commit `099c87d0`, preserving `LICENSING.md` and excluding `.env`, `.venv/`, and local rollback `.zip` archives)
- **Original GitHub Repository:** [Mahatibadhe05/Opervia-AI-Workflow-Automation-Agent](https://github.com/Mahatibadhe05/Opervia-AI-Workflow-Automation-Agent) *(Public repo, redirected from `Opervia`; GitHub `main` at `099c87d` uses a clean squashed publication history without removed AI Studio raster binaries and includes the Demo Video link; local directory on `master` at `7ff322b` contains local rollback archives and an uncommitted `README.md` demo link.)*
- **Evaluation Evidence:** [Cross-Project Evaluation Summary](../evaluation/EVALUATION_SUMMARY.md#04-opervia-hotel-operations-exception-and-briefing-agent) · [Verification Docs](https://github.com/Mahatibadhe05/Opervia-AI-Workflow-Automation-Agent/blob/main/docs/VERIFICATION.md) · [Evaluation Script](https://github.com/Mahatibadhe05/Opervia-AI-Workflow-Automation-Agent/blob/main/scripts/evaluate.py)
- **Demo Recording:** [Watch on Google Drive](https://drive.google.com/file/d/1UWladihw0hfm7e5X81Pnttd5ym1EZ2cn/view?usp=sharing) · [Portfolio Demo Index](../DEMOS.md#04-opervia-hotel-operations-exception-and-briefing-agent)

[← Back to Portfolio Overview](../README.md)
