![Verdicta Project Banner](../assets/verdicta/project-banner.svg)

# 02 · Verdicta — Review Summariser

> **From feedback to foresight.** — An AI-powered hospitality review intelligence and response-drafting system featuring pre-transmission PII redaction, batched Gemini analysis, response guardrails, and a mandatory human approval queue.

[← Back to Portfolio Overview](../README.md) · [Browse Source Code](../02-Verdicta/) · [Original GitHub Repository](https://github.com/Mahatibadhe05/Verdicta) · [Evaluation Summary](../evaluation/EVALUATION_SUMMARY.md#02-verdicta-review-summariser) · [Demo Index](../DEMOS.md#02-verdicta-review-summariser)

---

## 1. Executive Overview

**Verdicta** is a full-stack TypeScript web application that transforms unstructured restaurant and hotel review CSVs into sentiment analytics, 7-category operational theme breakdowns, executive insights, and grounded guest replies. Built and tested against `100` Hyderabad Zomato reviews spanning `64` restaurants, Verdicta enforces **pre-send PII redaction**, **sequential 10-review API batching with graceful local fallback**, **unauthorised-promise guardrails**, and **strict human approval before CSV export**.

---

## 2. Problem Statement

Hospitality managers receive hundreds of unstructured reviews across Zomato, Google Reviews, and TripAdvisor. Manual triage is time-consuming, while unmoderated LLM auto-replies create serious operational hazards: inventing unauthorised refunds or discounts, claiming unconfirmed internal escalations, or transmitting customer and employee personal data to external APIs.

---

## 3. Intended Users & Practical Use Case

- **Restaurant & Hotel Managers:** Identifying recurring operational bottlenecks across food quality, staff service, cleanliness, ambience, pricing, wait times, and room amenities.
- **Guest Relations Teams:** Drafting empathetic, tone-appropriate replies (`Professional`, `Friendly`, `Empathetic`) that remain grounded in review text and await explicit human sign-off.

---

## 4. Project Objectives

1. Ingest and validate `100+` review CSV datasets with `source_row` traceability and duplicate detection.
2. Strip reviewer identifier columns and redact personal data prior to AI API transmission.
3. Process reviews reliably under free-tier `5 RPM` / `20 RPD` limits with per-item partial recovery and explicit fallback labeling (`Live Gemini AI` vs. `Local Rules`).
4. Prevent unauthorised compensation offers via deterministic guardrails and mandatory human approval before export.
5. Evaluate saved Gemini outputs honestly using blind ground-truth locking separate from synthetic rule benchmarks.

---

## 5. Implementation Approach

- **RFC-4180 Ingestion & Privacy Gate (`csvParser.ts`, `piiRedactor.ts`):** Auto-detects Zomato schemas, strips `Reviewer`, `Metadata`, and `Pictures` columns, redacts emails, phone numbers, `@handles`, URLs, financial/ID patterns, employee/person names (`[STAFF NAME]`, `[PERSON NAME]`), and health disclosures (`[SENSITIVE_HEALTH_INFO]`), and requires a dataset-reuse confirmation checkbox before live AI execution.
- **Resilient Batch Runner (`aiPipeline.ts`, `server.ts`):** Sends batches of up to `10` reviews (`90s` timeout, `12.5s` inter-batch pacing, bounded `Retry-After` backoff) to `gemini-4-hydrogen` with `responseSchema` enforcement and `<UNTRUSTED_REVIEW_DATA>` framing.
- **Guardrails & Human Approval (`evaluation.ts`, `ApprovalQueueScreen.tsx`):** `checkResponseGuardrails()` blocks refunds, discounts, vouchers, unconfirmed internal claims, and invented complimentary offers; `ApprovalQueueScreen` gates CSV export (`verdicta_approved_responses.csv`) strictly to human-approved drafts.

---

## 6. System Architecture

```mermaid
flowchart TD
    Upload(["[User] CSV Upload / Paste"]) --> Parse["[Deterministic] RFC-4180 Parser & Dedup (csvParser.ts)"]
    Parse --> Redact["[Deterministic] PII & Column Redactor (piiRedactor.ts)"]
    Redact --> Gate{{"[Human Gate] Privacy Preview & Reuse Confirmation"}}
    Gate --> Batch["[Deterministic] Sequential Batch Runner (10/req, 5 RPM)"]
    Batch --> Proxy["[Deterministic] Express API Proxy (server.ts)"]
    Proxy --> Gemini["[LLM · Gemini] gemini-4-hydrogen (JSON Schema + Untrusted Tags)"]
    Gemini -->|"503 / Rate Limit"| Fallback["[Deterministic] Explicit Local Rules Fallback"]
    Gemini -->|Success| Guard["[Deterministic] Response Guardrails (evaluation.ts)"]
    Fallback --> Store[("Storage: Browser localStorage")]
    Guard --> Store
    Store --> Insights["[Visuals] Dashboard, Themes & Blind Evaluation"]
    Store --> Studio["[Human + LLM] Response Studio (Tone Drafts & Edits)"]
    Studio --> Queue{{"[Human Gate] Approval Queue (Approve / Edit / Reject)"}}
    Queue -->|Approved Only| Export(["[Output] verdicta_approved_responses.csv"])

    classDef det fill:#F3EDFC,stroke:#7953B0,color:#39234F,stroke-width:1.5px;
    classDef llm fill:#E4D6FA,stroke:#9556A0,color:#39234F,stroke-width:2px;
    classDef hum fill:#F3E6F6,stroke:#A16AA8,color:#39234F,stroke-width:2px;
    classDef io fill:#FFFFFF,stroke:#B69AD9,color:#39234F,stroke-width:1.5px;

    class Parse,Redact,Batch,Proxy,Fallback,Guard,Insights det;
    class Gemini llm;
    class Gate,Studio,Queue hum;
    class Upload,Store,Export io;
```

---

## 7. Agent Workflow

1. **Stage & Screen:** CSV rows are parsed, stripped of reviewer columns, redacted via `redactPii()`, and previewed before user confirmation.
2. **Analyze in Paced Batches:** Gemini classifies sentiment (`Positive`, `Negative`, `Neutral`), 1–3 themes from the 7-category taxonomy, and an initial draft reply per review (`approvalStatus: 'pending'`).
3. **Graceful Degradation:** Failed batches retain completed items; remaining items can retry individually or fall back to explicitly labelled `Local Rules` (`aiStatus`).
4. **Refine & Approve:** Staff edit or regenerate replies in `Response Studio` (checked live by `checkResponseGuardrails`), then explicitly **Approve** or **Reject** (with reason notes) in `Approval Queue`.
5. **Controlled Export:** Only `approved` drafts export to `verdicta_approved_responses.csv`.

---

## 8. Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend UI** | React 19 (`^19.0.1`), TypeScript (`^7.0.2`), Vite (`^8.3.0`), Tailwind CSS v4, `lucide-react`, `motion`, `recharts` (`^3.11.3`) |
| **Backend Proxy** | Express (`^4.21.2`), `tsx`, `dotenv` (`GEMINI_API_KEY` server-side only) |
| **AI SDK & Model** | `@google/genai` (`^3.7.0`) — `gemini-4-hydrogen` (`ThinkingLevel.LOW`, `responseSchema`) |
| **Persistence & Testing** | Browser `localStorage`, Node.js `node:test` via `tsx --test` |

---

## 9. Key Implemented Features

- **Pre-Send Privacy Screening:** Strips `Reviewer`/`Metadata`/`Pictures` columns and redacts PII, staff names, URLs, and health disclosures.
- **Explicit AI Provenance Badges:** Distinguishes `Live Gemini AI`, `Local Rules`, `Pending AI`, and `Failed AI` across every review and summary card.
- **Response Studio & Guardrails:** Tone-controlled drafting (`Professional`, `Friendly`, `Empathetic`) with automated blocking of invented refunds, discounts, or escalation claims.
- **Blind Human Evaluation Mode:** Locks human expected sentiment and themes before revealing saved Gemini predictions.

---

## 10. User Interface Screenshots

*(Note: Verbatim third-party Zomato review excerpts and echoing reply text in these captures are intentionally obscured for copyright/privacy hygiene, preserving IDs, statuses, and metrics.)*

| Executive Dashboard (`90` Live + `10` Fallback) | Import & Privacy Screening Workspace |
| :---: | :---: |
| ![Verdicta Dashboard](../assets/verdicta/screenshots/01-dashboard.png) | ![Verdicta Import Reviews](../assets/verdicta/screenshots/02-import-reviews.png) |

| Pending Approval Queue (`97` Pending) | Rejected Response with Audit Note (`R003`) |
| :---: | :---: |
| ![Verdicta Approval Queue](../assets/verdicta/screenshots/09-approval-queue.png) | ![Verdicta Rejected Response](../assets/verdicta/screenshots/11-rejected-response.png) |

| Blind Live AI Evaluation (`25/25` Locked) | Case-Level Mismatch Diagnosis (`R065`) |
| :---: | :---: |
| ![Verdicta Live AI Evaluation](../assets/verdicta/screenshots/12-live-ai-evaluation.png) | ![Verdicta Case Study R065](../assets/verdicta/screenshots/13-evaluation-case-study.png) |

---

## 11. Evaluation Methodology

1. **Retrospective Blind Live AI Evaluation (`25` sampled reviews):** From `90` `live_ai` reviews (of `100` active), `selectReproducibleLiveEvalSample()` stratified `25` reviews across ratings and text complexity without viewing AI outputs. Human ground-truth was locked before predictions were revealed; manual quality checks (`Relevance`, `Politeness`, `Factual Grounding`, `No Unauthorised Promises`) were conducted as AI-assisted human reviews.
2. **Deterministic Rule-Based Benchmark (`24` synthetic cases):** Evaluates local fallback heuristics (`src/utils/evaluation.ts`), including sarcasm and rating-vs-text mismatches, on a separate synthetic set.
3. **Automated Unit & Mocked Pipeline Tests (`tsx --test`):** `22/22` tests covering CSV parsing, PII redaction, guardrails, 100-review batching, `Retry-After` backoff, and blind evaluation locking.

---

## 12. Verified Evaluation Results

| Evaluation Suite | Measured Outcome | Notes & Caveats |
| :--- | :--- | :--- |
| **Live Gemini (`25` locked)** | **88.0%** Sentiment (`22/25`) · **84.5%** Macro F1 · **93.3%** Avg Case F1 · **72.0%** Exact Theme Match | Retrospective saved outputs (`9` discrepancy cases); not an unseen holdout |
| **Live Response Guardrails & Quality** | **100%** Automated Guardrail Pass (`25/25`) · **100/100** AI-assisted manual checks | `25/25` across Relevance, Politeness, Grounding, No Promises |
| **Rule-Based Benchmark (`24` cases)** | **87.5%** Sentiment (`21/24`) · **93.1%** Avg Case F1 · **66.7%** Exact Match · **100%** Guardrail Pass | Separate synthetic dataset (`10` discrepancy cases) |
| **100-Review Processing Coverage** | **`100/100` processed** (`90/100` Live Gemini + `10/100` Local Rules fallback) | Batch 10 hit `503`; final Gemini synthesis failed under rate limits |
| **Human Approval Operations** | `2` approved (`1` edited), `1` rejected, `97` pending (**`66.7%`** across `3` decided) | Operational workflow metric, kept separate from AI accuracy |
| **Automated Tests & Build** | **`22/22` unit tests passed** · `tsc --noEmit` & `vite build` passed | Verified in repository documentation and source tests |

---

## 13. Representative Successful Cases

- **Batch Processing & Recovery:** `9/10` batches (`90/100` reviews) completed via Live Gemini across `64` restaurants with `100%` guardrail compliance on the `25` audited original drafts.
- **Human Approval Auditability (`R001`–`R003`):** `R001` and `R002` passed review/editing and entered the exportable `Approved` queue, while `R003` was explicitly rejected with a persisted audit note blocking export.

---

## 14. Representative Incorrect Outputs & Failure Cases

- **`R022` (Brief Negative Complaint -> Neutral):** A concise `3/5` complaint about dish flavour/seasoning was misclassified by Gemini as `Neutral` due to understated wording and mid rating.
- **`R065` (Missed Implicit Theme — `85.7%` F1):** A mixed `3/5` review disputing a promotional meal offer missed `Pricing & Value for Money` while tagging `Food Quality`, `Staff & Service`, and `Waiting Time`.
- **`R085` (Sentiment + Theme Divergence):** A short `4/5` review reporting an omitted condiment caused both a sentiment mismatch and an extra theme tag.
- **Batch 10 `503 UNAVAILABLE` & Synthesis Rate Limit:** Provider demand spikes blocked Batch 10 (`10` reviews) and halted final Gemini synthesis, requiring explicit fallback to local deterministic summaries (`03-ai-analysis.png`).

---

## 15. Failure Analysis

Live failures clustered around two linguistic boundaries: (1) **implicit theme cues** (promotional disputes implying `Pricing & Value` without words like `"expensive"`), and (2) **understated 3-star complaints** lacking strong negative adjectives. On the systems side, an overly strict `"complimentary"` substring guardrail initially blocked legitimate acknowledgements of complimentary items mentioned in source reviews (fixed via context-aware `sourceReviewText` checks), and early multi-restaurant summaries attributed portfolio metrics to `newItems[0]?.venueName` (fixed via `resolveDatasetScope()`).

---

## 16. Known Limitations

- **Mixed Coverage (`90/100` Live + `10/100` Fallback):** Final executive summary relies on the local deterministic engine due to API rate limits.
- **Generic Fallback Recommendation Templates:** `buildDeterministicAnalysis` can emit hotel-oriented advice (room readiness, Wi-Fi) on restaurant-only datasets when unmatched fallback branches trigger.
- **Browser-Only `localStorage` Persistence:** State is limited to single-browser ~5 MB storage with no server database or multi-user sync.
- **Client-Side Eval CSV & Retrospective Scope:** `verdicta_live_ai_evaluation.csv` is generated client-side and not committed as raw CSV in the GitHub repo; live evaluation audits saved outputs rather than an unseen holdout set.
- **Regex PII Boundaries & Unix Scripts:** Pattern redaction cannot catch 100% of un-prefixed standalone names; `npm start` and `clean` use Unix shell syntax.

---

## 17. Responsible AI Safeguards

- **Pre-Send PII Scrubbing:** Strips reviewer columns and redacts contact info, URLs, staff/person names, and health disclosures before AI transmission.
- **Untrusted Input Delimiters:** Encloses guest reviews in `<UNTRUSTED_REVIEW_DATA>` to prevent prompt injection.
- **Compensation & Escalation Guardrails:** Blocks hallucinated refunds, discounts, vouchers, and unconfirmed escalation claims.
- **Mandatory Human Approval:** All drafts start `pending`; zero auto-posting exists, and only human-approved items export.

---

## 18. Technical Decisions & Trade-Offs

- **5 RPM Pacing (`12.5s`) + `10`-Review Batches:** Prioritized staying safely under free-tier `5 RPM` / `20 RPD` quotas over raw throughput, trading speed for predictable partial-batch recovery.
- **Blind Locking in UI:** Forced annotators to lock expected labels before seeing Gemini predictions to reduce confirmation bias during retrospective auditing.

---

## 19. Engineering Learnings

- Partial-batch preservation and explicit `Local Rules` status badges prevent silent quality degradation when upstream APIs return `503`.
- Guardrails must inspect the source input (`sourceReviewText`)—context-blind keyword bans cause false positives on legitimate acknowledgements.
- Separating operational approval rates (`66.7%`) from AI classification metrics (`88.0%`) keeps evaluation reporting honest.

---

## 20. Planned Future Improvements

- Replace browser `localStorage` with SQLite/PostgreSQL persistence and multi-user authentication.
- Scope deterministic recommendation templates strictly by `venueType` (`restaurant` vs. `hotel`).
- Evaluate updated prompts on an independent, multi-annotator unseen holdout dataset and export `verdicta_live_ai_evaluation.csv` directly to versioned evaluation artifacts.

---

## 21. Links & Evidence

- **Portfolio Source Snapshot:** [`02-Verdicta/`](../02-Verdicta/) (`55` files from published commit `11cc0e72`, excluding `.env`, raw Kaggle CSVs, and unused 1.56 MB AI Studio PNG)
- **Original GitHub Repository:** [Mahatibadhe05/Verdicta](https://github.com/Mahatibadhe05/Verdicta) *(Currently **private** on GitHub; local and remote in sync at `11cc0e7`)*
- **Evaluation Evidence:** [Cross-Project Evaluation Summary](../evaluation/EVALUATION_SUMMARY.md#02-verdicta-review-summariser) · [Original Project Report](https://github.com/Mahatibadhe05/Verdicta/blob/main/PROJECT_REPORT.md) · [Evaluation Source](https://github.com/Mahatibadhe05/Verdicta/blob/main/src/utils/evaluation.ts)
- **Demo Recording:** [Watch on Google Drive (~`2m 20s`)](https://drive.google.com/file/d/1DdZiIpvXtEzfEskb5gZf1WNCjcmcLoGs/view?usp=sharing) · [Portfolio Demo Index](../DEMOS.md#02-verdicta-review-summariser)

[← Back to Portfolio Overview](../README.md)
