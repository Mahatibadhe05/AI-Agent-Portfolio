# Demo Recording Index — AI Agents in Action

[← Back to Portfolio Overview](README.md) · [Evaluation Summary](evaluation/EVALUATION_SUMMARY.md) · [Requirements Traceability](evaluation/REQUIREMENTS_TRACEABILITY.md)

Every project in this portfolio includes a plain-English video walkthrough demonstrating the running interface, core AI pipeline, evaluation evidence, known limitations, and responsible AI safeguards. All four walkthrough videos are hosted on Google Drive to keep GitHub repositories lightweight.

---

## Demo Availability Summary

| # | Project | Domain | Status | Video Link | Case Study |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **01** | **Querya** | Campus FAQ Agent | **Available (`2m 35s`)** | [Watch Querya Demo](https://drive.google.com/file/d/1jtmEHwLrYaz_5vsG6aP9dfcE7GJ9f7L4/view?usp=sharing) | [01-querya.md](projects/01-querya.md) |
| **02** | **Verdicta** | Review Summariser | **Available (~`2m 20s`)** | [Watch Verdicta Demo](https://drive.google.com/file/d/1DdZiIpvXtEzfEskb5gZf1WNCjcmcLoGs/view?usp=sharing) | [02-verdicta.md](projects/02-verdicta.md) |
| **03** | **Verifica** | Research Brief Generator | **Available** | [Watch Verifica Demo](https://drive.google.com/file/d/17jv9hODjjQu0tWAjEC0CdPXw9iBO39FA/view?usp=sharing) | [03-verifica.md](projects/03-verifica.md) |
| **04** | **Opervia** | Hotel Ops Exception Agent | **Available** | [Watch Opervia Demo](https://drive.google.com/file/d/1UWladihw0hfm7e5X81Pnttd5ym1EZ2cn/view?usp=sharing) | [04-opervia.md](projects/04-opervia.md) |

> **Submission Note:** Confirm sharing permissions (*"Anyone with the link can view"*) on all four Google Drive links prior to final BHASA internship submission.

---

## 01 Querya: Campus FAQ Agent

![Querya Banner](assets/querya/project-banner.svg)

| Detail | Value |
| :--- | :--- |
| **Status** | **Available** (`2m 35s` walkthrough) |
| **Demo Link** | [Watch Querya Walkthrough on Google Drive](https://drive.google.com/file/d/1jtmEHwLrYaz_5vsG6aP9dfcE7GJ9f7L4/view?usp=sharing) |
| **Source Repository** | [Mahatibadhe05/Querya](https://github.com/Mahatibadhe05/Querya) *(private repo on GitHub; note: `demo/querya-demo.mp4` was removed from GitHub in commit `c21ca5d` in favor of Drive streaming)* |
| **Source Snapshot** | [`01-Querya/`](01-Querya/) (`c21ca5df`) |
| **Case Study** | [projects/01-querya.md](projects/01-querya.md) |

![Querya Grounded Answer](assets/querya/screenshots/chat-grounded-answer.png)

**Walkthrough Coverage:**
- Problem of hallucinated college rules vs. Querya's document-only RAG over `8` KJSIEIT handbooks (`110` pages, `123` chunks).
- Grounded answer with sequential `[1]`, `[2]` citations and PDF/printed page verification.
- Fail-closed safe refusal on out-of-scope and prompt-injection queries.
- `30`-case historical benchmark (`29/30`, `96.7%`) and honest failure analysis (`TC-006` and live regression runs).

---

## 02 Verdicta: Review Summariser

![Verdicta Banner](assets/verdicta/project-banner.svg)

| Detail | Value |
| :--- | :--- |
| **Status** | **Available** (~`2m 20s` narrated walkthrough) |
| **Demo Link** | [Watch Verdicta Walkthrough on Google Drive](https://drive.google.com/file/d/1DdZiIpvXtEzfEskb5gZf1WNCjcmcLoGs/view?usp=sharing) |
| **Source Repository** | [Mahatibadhe05/Verdicta](https://github.com/Mahatibadhe05/Verdicta) *(private repo on GitHub)* |
| **Source Snapshot** | [`02-Verdicta/`](02-Verdicta/) (`11cc0e72`) |
| **Case Study** | [projects/02-verdicta.md](projects/02-verdicta.md) |

![Verdicta Dashboard](assets/verdicta/screenshots/01-dashboard.png)

**Walkthrough Coverage:**
- Executive Dashboard (`100/100` processed: `90/100` Live Gemini + `10` explicit Local Rules fallback).
- CSV Ingestion & Pre-Send PII Screening (`Reviewer` stripping, regex/context redaction, dataset reuse gate).
- Themes Explorer, Response Studio guardrails (blocking unapproved refunds/discounts), and mandatory Approval Queue (`Approve` / `Edit` / `Reject`).
- Blind Live AI Evaluation (`25/25` locked, `88%` sentiment accuracy, `84.5%` Macro F1) separated from the `24`-case synthetic benchmark.

---

## 03 Verifica: Research Brief Generator

![Verifica Banner](assets/verifica/project-banner.svg)

| Detail | Value |
| :--- | :--- |
| **Status** | **Available** |
| **Demo Link** | [Watch Verifica Walkthrough on Google Drive](https://drive.google.com/file/d/17jv9hODjjQu0tWAjEC0CdPXw9iBO39FA/view?usp=sharing) |
| **Source Repository** | [Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent](https://github.com/Mahatibadhe05/Verifica-AI-Research-Fact-Checking-Agent) *(private repo on GitHub)* |
| **Source Snapshot** | [`03-Verifica/`](03-Verifica/) (`bd93f28b`) |
| **Case Study** | [projects/03-verifica.md](projects/03-verifica.md) |

![Verifica Offline Brief](assets/verifica/screenshots/offline-research-brief.jpg)

**Walkthrough Coverage:**
- Research Workspace (`Auto` Gemini + Local KB fallback) and Source Library (`5` EV PDFs, `626/671` usable pages, `1,537` SQLite FTS5 chunks).
- BM25 passage search with physical PDF page links and `[Forecast]` vs. `[Policy Target]` separation.
- Offline brief (`BRF-1796455259185`) vs. bounded live Gemini brief (`BRF-1796457551529`, `4/6` API calls, `₹0`) and Fact-Checks claim ledger (`3/5` Supported, `2` Unsupported excluded).
- `25`-case deterministic evaluations and single-page A4 PDF export with clickable official report URLs.

---

## 04 Opervia: Hotel Operations Exception and Briefing Agent

![Opervia Banner](assets/opervia/project-banner.svg)

| Detail | Value |
| :--- | :--- |
| **Status** | **Available** |
| **Demo Link** | [Watch Opervia Walkthrough on Google Drive](https://drive.google.com/file/d/1UWladihw0hfm7e5X81Pnttd5ym1EZ2cn/view?usp=sharing) |
| **Source Repository** | [Mahatibadhe05/Opervia-AI-Workflow-Automation-Agent](https://github.com/Mahatibadhe05/Opervia-AI-Workflow-Automation-Agent) *(public repo; redirected from `Opervia`)* |
| **Source Snapshot** | [`04-Opervia/`](04-Opervia/) (`099c87d0`) |
| **Case Study** | [projects/04-opervia.md](projects/04-opervia.md) |

![Opervia Overview](assets/opervia/screenshots/01_overview.png)

**Walkthrough Coverage:**
- Operations overview (`56 of 100` records needing attention, `20` Critical, `36` Warning, `67` findings, `21` data errors) and Execution Logs.
- Upload modal with Gemini toggle off by default (`Deterministic` mode) vs. optional bounded Gemini category prioritization (`NotePlan` validation).
- Exception Queue filtering, `OP-003` detail drawer (overlapping `overdue_maintenance` and `available_room_maintenance` findings), and formula-safe raw findings CSV.
- Management Note SHA-256 content-bound human approval (`HTTP 409` export block until exact draft is approved).
