# Internship Requirements Traceability Matrix

This document maps every official **BHASA AI-Agent Internship** portfolio requirement against verified evidence across all four projects. Statuses are assigned conservatively using strict audit rules:

- **Verified:** Directly supported by committed code, evaluation artifacts, screenshots, or published links.
- **Partially verified:** Core capability exists, but an explicit boundary, missing raw file, or workflow gap remains.
- **Missing:** Required evidence does not yet exist in the repositories.
- **Not applicable:** Requirement does not apply to the system's architecture, with explicit justification.

---

## 1. Master Traceability Table

| Requirement | 01 · Querya | 02 · Verdicta | 03 · Verifica | 04 · Opervia |
| :--- | :--- | :--- | :--- | :--- |
| **A1. Problem statement** | **Verified** ([Case Study](../projects/01-querya.md#2-problem-statement)) | **Verified** ([Case Study](../projects/02-verdicta.md#2-problem-statement)) | **Verified** ([Case Study](../projects/03-verifica.md#2-problem-statement)) | **Verified** ([Case Study](../projects/04-opervia.md#2-problem-statement)) |
| **A2. Implementation approach** | **Verified** ([Case Study](../projects/01-querya.md#5-implementation-approach)) | **Verified** ([Case Study](../projects/02-verdicta.md#5-implementation-approach)) | **Verified** ([Case Study](../projects/03-verifica.md#5-implementation-approach)) | **Verified** ([Case Study](../projects/04-opervia.md#5-implementation-approach)) |
| **A3. What failed / did not work** | **Verified** (`TC-006`, `ref="[5]"`, table quotes, `503`) | **Verified** (`R022`, `R065`, `R085`, Batch 10 `503`, synthesis limit) | **Verified** (`RET-17`, `9` baseline E2E fails, `2/5` live Gemini fails) | **Verified** (Live `gemini-2.5-flash` `HTTP 404` fallback; synthetic rules had `0` fails) |
| **A4. Performance measurement** | **Verified** (`96.7%` historical + Runs #1–#3 + `36/36` tests) | **Verified** (`88%` sent. / `84.5%` Macro F1 + `24` synth + `22/22` tests) | **Verified** (`25/25` fixt + `94.1%` Hit@3 + `16->25/25` E2E + `32/32` tests) | **Verified** (`1.000` F1 on `100`+`32` rows + `6/6` pipeline + `49/49` pytest) |
| **B1. ~20–30 evaluation cases** | **Verified** (`30` cases in `evaluation-results.csv`) | **Verified** (`25` live blind + `24` synthetic cases) | **Verified** (`25` fixtures + `20` retrieval + `25` E2E cases) | **Verified** (`32` independent edge cases + `6` pipeline + `100` baseline) |
| **B2. Correct outputs recorded** | **Verified** (`29/30` in CSV + Run #2/#3 passes) | **Verified** (`16/25` exact match, `25/25` guardrails in UI & report) | **Verified** (`data/e2e_eval_results.json`, `evaluation_results.json`, `3/5` live) | **Verified** (`docs/VERIFICATION.md`, `08_gemini_assisted.png`) |
| **B3. Incorrect outputs recorded** | **Verified** (`TC-006` CSV + Runs #1–#3 failure logs) | **Verified** (`R022`, `R065`, `R085` in report & screenshots `12`–`14`) | **Verified** (`RET-17`, `9` baseline fails in `e2e_eval_baseline_results.json`, `2/5` live) | **Partially verified** (Live `gemini-2.5-flash` `404` fallback & mocked `EP-05` documented; `0` rule errors on synthetic set) |
| **C1. No personal data in prompts** | **Verified** (No student PII; query + XML-fenced PDFs only) | **Verified** (Column stripping + `piiRedactor.ts` + offline audit) | **Verified** (Public EV reports only; zero user PII sent) | **Verified** (Only `{key, count, severity}` totals sent; zero raw rows) |
| **C2. Sources cited where applicable** | **Verified** (`[1]`, `[2]` + PDF/printed page + verbatim quote) | **Not applicable** (Classifies input reviews; cites `source_row`/Kaggle ID in UI) | **Verified** (`[n]` + physical PDF page + publisher + official URL) | **Not applicable** (Audits user spreadsheet; cites `row`/`record_id` in findings CSV) |
| **C3. Human approval before publish** | **Not applicable** (Read-only Q&A assistant; no publish/export pipeline) | **Verified** (`ApprovalQueueScreen` gate; exports `approved` only) | **Partially verified** (`Unsupported` withheld & `Needs Review` banner shown, but `PDF`/`Markdown` export lacks an explicit sign-off lock) | **Verified** (SHA-256 content-bound approval required; edits trigger `HTTP 409`) |
| **D1. Two-minute demo recording** | **Verified** (`2m 35s` Google Drive video linked; local `mp4` removed from remote) | **Verified** (~`2m 20s` Google Drive video linked in `README.md`) | **Verified** (Google Drive video linked in `README.md` & `PORTFOLIO.md`) | **Verified** (Google Drive video linked in GitHub `README.md`) |

---

## 2. Detailed Audit Notes & Edge-Case Justifications

### 1. Why Querya `C3` (Human Approval) is Marked *Not applicable*
Querya is a read-only institutional FAQ chat assistant. It does not draft outbound customer replies, publish reports, or modify external records. Every answer is gated deterministically by `validateModelResponse` (fail-closed refusal if any citation or quote fails verification) before display, and users can provide thumbs-up/down feedback in the UI.

### 2. Why Verifica `C3` (Human Approval) is Marked *Partially verified*
Verifica enforces strong pre-display automated safeguards: `Unsupported` claims are stripped from brief takeaways, `Needs Review` items are isolated into a warning banner (`"2 claim(s) require manual review"`) and the `Fact-Checks` ledger, and there is zero automated external publishing. However, inspecting [`BriefPreview.tsx`](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent/blob/main/src/components/BriefPreview.tsx) confirms that the `PDF`, `Markdown`, and `Copy` export buttons remain immediately clickable even when `Needs Review` claims exist—there is no explicit human sign-off / approval lock blocking export as in Verdicta and Opervia.

### 3. Why Verdicta `B2/B3` Notes Client-Side CSV Absence
Verdicta's `EvaluationScreen.tsx` computes and exports `verdicta_live_ai_evaluation.csv` from browser `localStorage`, so the raw CSV file is not committed in the Verdicta repository. However, the exact per-case metrics, `R022`/`R065`/`R085` failure analyses, and 25-row locked summary table are preserved across `PROJECT_REPORT.md` and screenshots `12`–`14`.

### 4. Why Opervia `B3` (Incorrect Outputs) is Marked *Partially verified*
Opervia's deterministic validation and 5 operational rules achieve `1.000` Precision/Recall/F1 with zero incorrect outputs on the `100`-row synthetic baseline and `32`-row edge-case suite. Real failure evidence comes from the live `gemini-2.5-flash` `HTTP 404 NOT_FOUND` error (which triggered clean `Fallback` mode in `07_gemini_fallback.png`) and mocked `EP-05` `NotePlan` rejection, rather than misclassifications by `gemini-3.8-flash`.

### 5. Local vs. Published Repository Discrepancies Identified
- **Querya:** The local Querya checkout is at `7f4a8ce`, whereas GitHub `origin/main` is at `c21ca5d` (`Delete demo/querya-demo.mp4`). The Google Drive walkthrough URL in `README.md` is live on GitHub, and `knowledge_base/*.pdf` + `data/` are gitignored (so `30` portable tests run on GitHub clones while `6` local-corpus tests skip cleanly).
- **Opervia:** Local directory (`master` at `7ff322b` + uncommitted `README.md` edit, no `origin` remote) holds rollback `.zip` archives and earlier commits containing removed AI Studio raster images. The published public GitHub repo (`https://github.com/Mahatibadhe05/Opervia-AI-Workflow-Automation-Agent`, redirected from `Opervia`, `main` at `099c87d`) uses a clean squashed history free of those binaries and includes the Google Drive demo video link.
- **Repository Visibility & Self-Contained Snapshots:** `AI-Agent-Portfolio` and `Opervia-AI-Workflow-Automation-Agent` are currently **public** on GitHub, whereas `Querya`, `Verdicta`, and `Verifica-AI-Research-Fact-Checking-Agent` are currently **private** on GitHub. To make this portfolio self-contained for evaluators, publication-safe source snapshots of all four published commits (`01-Querya/` `c21ca5df`, `02-Verdicta/` `11cc0e72`, `03-Verifica/` `bd93f28b`, `04-Opervia/` `099c87d0`) are directly included in this repository.

---

## 3. Exact Remaining Tasks for Full Internship Submission Readiness

1. **Verify Google Drive Demo Video Permissions:** Confirm all four linked Google Drive walkthrough videos (`Querya`, `Verdicta`, `Verifica`, `Opervia`) are set to *"Anyone with the link can view"* and play back cleanly at ~2 minutes each for evaluators.
2. **Optional — Verifica Human Sign-Off Confirmation (if strictly required by evaluator):** Add a lightweight confirmation checkbox or acknowledgment modal before PDF/Markdown export when `needsReview > 0` (no change made during portfolio creation to preserve original app state).
3. **Optional — Commit Verdicta Live Evaluation CSV Export:** Export `verdicta_live_ai_evaluation.csv` from a clean session if an evaluator requests raw machine-readable rows alongside screenshots `12`–`14`.
4. **Optional — Sync Local Querya & Opervia Remotes:** Run `git pull` on local `Querya` (`7f4a8ce -> c21ca5d`) if you want local Querya aligned with GitHub.
5. **Commit & Push Portfolio:** Review this portfolio locally, approve commit/push, and submit `https://github.com/Mahatibadhe05/AI-Agent-Portfolio` for BHASA internship evaluation.
