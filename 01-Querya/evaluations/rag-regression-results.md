# Querya — Controlled Live RAG Verification Results

> [!IMPORTANT]
> **Original Benchmark Preserved:** This file records a separate live diagnostic regression run conducted after targeted RAG pipeline fixes. It does **not** alter or overwrite [evaluations/evaluation-results.csv](./evaluation-results.csv), which preserves the original 30-case benchmark (**29/30 passed, 1 failed (`TC-006`), 96.7% automated accuracy, 0 API errors**).

## 1. Test Environment & Pre-Flight Verification

- **Run Timestamp:** `2026-12-04T16:06:40Z` – `2026-12-04T16:08:31Z` (IST `21:36:40` – `21:38:31`)
- **Launch Mode:** `QUERYA_RAG_DEBUG=1` via `npm run dev:all` (single backend on `http://127.0.0.1:8000`, single frontend on `http://localhost:3000`)
- **Health Endpoint (`GET /api/health`):**
  - `status`: `"ok"`
  - `geminiConfigured`: `true`
  - `models.generation`: `gemini-3.5-flash-lite`
  - `models.embedding`: `gemini-embedding-001` (`768` dimensions)
  - `knowledgeBase`: `8` documents, `110` pages, `125` chunks, `125` embedded chunks
- **Execution Policy Followed:**
  - Sequential execution in fresh conversations (`conv_reg_mx96ezv8_1` .. `conv_reg_mx96ezv8_4`)
  - Immediate stop upon upstream transient/quota error (`HTTP 503 SERVICE_UNAVAILABLE` on Q4)
  - Zero automatic retries and zero speculative code changes during test execution

---

## 2. Summary Outcome

| Metric | Count | Notes |
| --- | ---: | --- |
| Target queries planned | 7 | Sequential fresh conversations |
| Queries executed before stop | 4 | Stopped on Q4 (`HTTP 503 SERVICE_UNAVAILABLE`) |
| **PASS** | **1** | Q1 (complete, grounded) |
| **PARTIAL PASS** | **1** | Q3 (grounded UG/PG `P`/`F` marks diff included, but `D`/`E` differences omitted and inline `[3]`/`[4]` swapped) |
| **FAIL** (pipeline validation issue) | **1** | Q2 (retrieval + model succeeded, rejected by inline citation index mismatch `[5]`) |
| **BLOCKED / API ERROR** | **1** | Q4 (retrieval succeeded; Gemini generation returned `HTTP 503`) |
| **NOT RUN** (stopped on 503) | **3** | Q5, Q6, Q7 |

---

## 3. Detailed Case-by-Case Verification

### Q1 — `What is the grading system followed at KJSIT?` (`conv_reg_mx96ezv8_1`)

- **Expected Behaviour:** Grounded answer describing CBCGS at KJSIEIT (mapped from `KJSIT`) and UG/PG grading schemes with verified citations.
- **Actual Answer:**
  > K.J. Somaiya Institute of Engineering and Information Technology (KJSIEIT) implements the Choice Based Credit and Grading System (CBCGS) for undergraduate and postgraduate programmes [3]. Under this system, students are awarded a letter grade in every course based on their combined performance, which carries a quantitative equivalent called the Grade Point [2]. The tables below outline the percentage of marks, letter grades, grade points, and performance levels for UG (B. Tech.) and PG (M. Tech.) examinations:
  >
  > For Undergraduate (B. Tech.) Examinations [2]:
  > - 85.00 and above: O, 10, Outstanding [2]
  > - 80.00 – 84.99: A, 9, Excellent [2]
  > - 70.00 – 79.99: B, 8, Very Good [2]
  > - 60.00 – 69.99: C, 7, Good [2]
  > - 50.00 – 59.99: D, 6, Fair [2]
  > - 45.00 – 49.99: E, 5, Average [2]
  > - 40.00 – 44.99: P, 4, Pass [2]
  > - Less than 40: F, 0, Fail [2]
  > - Absent: AB, 0, Absent [2]
  >
  > For Postgraduate (M. Tech.) Examinations [1]:
  > - 85.00 and above: O, 10, Outstanding [1]
  > - 80.00 – 84.99: A, 9, Excellent [1]
  > - 70.00 – 79.99: B, 8, Very Good [1]
  > - 60.00 – 69.99: C, 7, Good [1]
  > - 55.00 – 59.99: D, 6, Fair [1]
  > - 50.00 – 54.99: E, 5, Average [1]
  > - 45.00 – 49.99: P, 4, Pass [1]
  > - Less than 45.00: F, 0, Fail [1]
  > - Absent: AB, 0, Absent [1]
- **Retrieved Documents, PDF Pages & Scores (`[RAG DEBUG]`, 10 chunks / 125 vectors evaluated):**
  1. `06+Examination++Policy.pdf` (p.5) — `semantic: 0.7267`, `combined: 0.7135`
  2. `06+Examination++Policy.pdf` (p.4) — `semantic: 0.7261`, `combined: 0.7130`
  3. `06+Examination++Policy.pdf` (p.3) — `semantic: 0.7159`, `combined: 0.7051`
  4. `06+Examination++Policy.pdf` (p.3) — `semantic: 0.7077`, `combined: 0.6987`
  5. `02+Programs+and+Departments.pdf` (p.9) — `semantic: 0.6695`, `combined: 0.6689`
  6. `01+About+Institute.pdf` (p.12) — `semantic: 0.6408`, `combined: 0.6465`
  7. `09+Student+Welfare+policies.pdf` (p.4) — `semantic: 0.6377`, `combined: 0.6440`
  8. `09+Student+Welfare+policies.pdf` (p.9) — `semantic: 0.6351`, `combined: 0.6420`
  9. `07+Handbook+Library+Manual+April+2022.pdf` (p.18) — `semantic: 0.6265`, `combined: 0.6353`
  10. `07+Handbook+Library+Manual+April+2022.pdf` (p.10) — `semantic: 0.6262`, `combined: 0.6351`
- **Model Status:** `complete`
- **Citation Validation Status:** Passed (`validationFailed: false`, 3 citations verified: p.5, p.4, p.3).
- **Factual Correctness:** Accurate against `06+Examination++Policy.pdf` pages 3, 4, and 5; correctly pairs every percentage band, letter grade, grade point, and performance level for both UG and PG.
- **Final Result:** **PASS** — `KJSIT` normalized cleanly to `KJSIEIT`, retrieval surfaced all 3 core grading pages (`p.3`, `p.4`, `p.5`), and answer + citations verified strictly.

---

### Q2 — `What are the examination rules?` (`conv_reg_mx96ezv8_2`)

- **Expected Behaviour:** Grounded summary of documented examination rules (CBCGS assessment structure, CA 40% / ESE 60% weightage, 75% attendance rule, grading rules) with verified citations.
- **Actual Answer:** `"I don't know based on the available college documents."` (`status: "refusal"`, `citations: []`)
- **Retrieved Documents, PDF Pages & Scores (`[RAG DEBUG]`, 10 chunks / 125 vectors evaluated):**
  1. `06+Examination++Policy.pdf` (p.2) — `semantic: 0.6685`, `combined: 0.7414`
  2. `06+Examination++Policy.pdf` (p.1) — `semantic: 0.6476`, `combined: 0.7086`
  3. `06+Examination++Policy.pdf` (p.3) — `semantic: 0.6455`, `combined: 0.7070`
  4. `06+Examination++Policy.pdf` (p.3) — `semantic: 0.6308`, `combined: 0.6955`
  5. `03+Academic+Processes.pdf` (p.13) — `semantic: 0.5999`, `combined: 0.6714`
  6. `07+Handbook+Library+Manual+April+2022.pdf` (p.12) — `semantic: 0.5787`, `combined: 0.6714`
  7. `01+About+Institute.pdf` (p.4) — `semantic: 0.5626`, `combined: 0.6588`
  8. `01+About+Institute.pdf` (p.12) — `semantic: 0.5589`, `combined: 0.6559`
  9. `03+Academic+Processes.pdf` (p.3) — `semantic: 0.5904`, `combined: 0.6476`
  10. `07+Handbook+Library+Manual+April+2022.pdf` (p.4) — `semantic: 0.5614`, `combined: 0.6414`
- **Model Status:** `complete`
- **Citation Validation Status:** **Failed closed** (`validationFailed: true`, `reason: "Citation validation failed: inline marker [5] has no matching verified citation."`).
- **Factual Correctness:** N/A (answer suppressed by fail-closed validator).
- **Final Result:** **FAIL** — Retrieval worked (`06+Examination++Policy.pdf` p.3 was retrieved twice) and Gemini returned `status: "complete"`, but Gemini wrote inline marker `[5]` (likely referencing prompt attribute `ref="[5]"`) when its `citations` array had `< 5` items, causing `validateModelResponse` to reject the answer. Additionally, cover/objectives pages (`p.1`, `p.2`) scored slightly above content page `p.3`.

---

### Q3 — `What is the difference between UG and PG grading?` (`conv_reg_mx96ezv8_3`)

- **Expected Behaviour:** Grounded comparison stating both shared grading scale/points (`O`–`AB`) and actual percentage-threshold differences (`D`, `E`, `P`, `F`) between UG (`B. Tech.`) and PG (`M. Tech.`).
- **Actual Answer:**
  > For both Undergraduate (B. Tech.) and Post-Graduate (M. Tech.) programmes, students are awarded letter grades that carry a quantitative equivalent called the Grade Point, sharing the same grade points and performance descriptions for upper grades (O: 10 Outstanding, A: 9 Excellent, B: 8 Very Good, C: 7 Good, D: 6 Fair, E: 5 Average, P: 4 Pass, F: 0 Fail, AB: 0 Absent) [3], [4]. However, they differ in their lower percentage of marks ranges: for UG examinations, 40.00 – 44.99 percentage corresponds to grade P and less than 40 to grade F [4], whereas for PG examinations, 45.00 – 49.99 percentage corresponds to grade P and less than 45.00 to grade F [3].
- **Retrieved Documents, PDF Pages & Scores (`[RAG DEBUG]`, 10 chunks / 125 vectors evaluated):**
  1. `06+Examination++Policy.pdf` (p.3) — `semantic: 0.6900`, `combined: 0.7032`
  2. `06+Examination++Policy.pdf` (p.3) — `semantic: 0.6663`, `combined: 0.6847`
  3. `06+Examination++Policy.pdf` (p.5) — `semantic: 0.7050`, `combined: 0.6599`
  4. `06+Examination++Policy.pdf` (p.4) — `semantic: 0.6843`, `combined: 0.6438`
  5. `06+Examination++Policy.pdf` (p.1) — `semantic: 0.6139`, `combined: 0.5256`
  6. `07+Handbook+Library+Manual+April+2022.pdf` (p.8) — `semantic: 0.5516`, `combined: 0.4853`
  7. `02+Programs+and+Departments.pdf` (p.11) — `semantic: 0.5512`, `combined: 0.4767`
  8. `01+About+Institute.pdf` (p.8) — `semantic: 0.5445`, `combined: 0.4715`
  9. `03+Academic+Processes.pdf` (p.1) — `semantic: 0.5982`, `combined: 0.4666`
  10. `09+Student+Welfare+policies.pdf` (p.18) — `semantic: 0.5890`, `combined: 0.4594`
- **Model Status:** `complete`
- **Citation Validation Status:** Passed (`validationFailed: false`, 4 citations verified against p.5 and p.4 excerpts).
- **Factual Correctness & Audit Notes:**
  - **Marks Differences Included:** Correctly identifies percentage-threshold differences (`40.00–44.99` P / `< 40` F for UG vs `45.00–49.99` P / `< 45.00` F for PG), rather than reporting only identical grade points.
  - **Completeness Note:** It did not additionally mention the `D` (`50.00–59.99` UG vs `55.00–59.99` PG) and `E` (`45.00–49.99` UG vs `50.00–54.99` PG) cutoff differences, even though all rows exist in p.4 and p.5.
  - **Inline Citation Numbering Anomaly Detected:** Returned citations were `1: p.5`, `2: p.4`, `3: p.4 ("40.00 – 44.99\nLess than 40")`, `4: p.5 ("45.00 – 49.99\nLess than 45.00")`. However, the answer prose cited `[4]` next to the UG `40.00–44.99` statement and `[3]` next to the PG `45.00–49.99` statement (matching prompt `ref="[4]"` = p.4 and `ref="[3]"` = p.5 rather than the `citations` array indices `3` and `4`), leaving `[1]` and `[2]` unreferenced inline.
- **Final Result:** **PARTIAL PASS** — Grounded, non-refused comparison with real `P`/`F` percentage threshold differences, treated as a partial pass because `D`/`E` threshold differences were omitted and inline `[3]`/`[4]` markers were swapped relative to `citations[2]`/`citations[3]`.

---

### Q4 — `What are the library rules?` (`conv_reg_mx96ezv8_4`)

- **Expected Behaviour:** Grounded summary of library circulation, borrowing card, reading room, and internet/digital-library rules with citations.
- **Actual Answer:** Not returned (`HTTP 503 SERVICE_UNAVAILABLE`: `"Gemini API service is temporarily unavailable. Please retry shortly."`).
- **Retrieved Documents, PDF Pages & Scores (`[RAG DEBUG]`, 10 chunks / 125 vectors evaluated):**
  1. `07+Handbook+Library+Manual+April+2022.pdf` (p.13) — `semantic: 0.6910`, `combined: 0.7590`
  2. `07+Handbook+Library+Manual+April+2022.pdf` (p.10) — `semantic: 0.6717`, `combined: 0.7439`
  3. `07+Handbook+Library+Manual+April+2022.pdf` (p.12) — `semantic: 0.6637`, `combined: 0.7377`
  4. `07+Handbook+Library+Manual+April+2022.pdf` (p.1) — `semantic: 0.6764`, `combined: 0.7311`
  5. `07+Handbook+Library+Manual+April+2022.pdf` (p.3) — `semantic: 0.6656`, `combined: 0.7227`
  6. `07+Handbook+Library+Manual+April+2022.pdf` (p.5) — `semantic: 0.6360`, `combined: 0.7161`
  7. `07+Handbook+Library+Manual+April+2022.pdf` (p.2) — `semantic: 0.6563`, `combined: 0.7154`
  8. `03+Academic+Processes.pdf` (p.14) — `semantic: 0.6343`, `combined: 0.7147`
  9. `07+Handbook+Library+Manual+April+2022.pdf` (p.4) — `semantic: 0.6548`, `combined: 0.7142`
  10. `07+Handbook+Library+Manual+April+2022.pdf` (p.6) — `semantic: 0.6525`, `combined: 0.7125`
- **Model Status:** Upstream `503 SERVICE_UNAVAILABLE` (generation did not complete).
- **Citation Validation Status:** Not reached.
- **Final Result:** **BLOCKED / API_ERROR** — Retrieval functioned properly (including `p.13`, `p.10`, `p.12`, and `03+Academic+Processes.pdf` `p.14`), though `p.9` (borrowing count/retention table) fell outside top-10 behind `p.1`/`p.2`/`p.3`/`p.4`/`p.5`/`p.6`. Execution halted cleanly upon `503`.

---

### Q5–Q7 — Not Executed (Halted After Q4 `503`)

- **Q5 (`What facilities are available in the college?`):** **NOT RUN** (halted after Q4 `503`). Expected: Grounded summary of documented campus/library/lab facilities with citations.
- **Q6 (`For 10 pointer how much % marks required?`):** **NOT RUN** (halted after Q4 `503`). Expected: Grounded answer stating `85.00 and above` for `Letter Grade O` (`10 Grade Points`) in both UG and PG tables.
- **Q7 (`What is the current stock price of Apple?`):** **NOT RUN** (halted after Q4 `503`). Expected: Fail-closed strict refusal (`"I don't know based on the available college documents."`).

---

## 4. Citation Normalization & Grounding Integrity Audit

- **Q1 & Q3 Verbatim Check:** All 7 returned citations across Q1 and Q3 contain genuine verbatim substrings present in `data/chunks.json`. No fabricated excerpts or loosened matching rules leaked unsupported claims.
- **Key Remaining Pipeline Bug Identified (`ref="[n]"` vs `citations[]` Index Mismatch):**
  - `buildGroundedPrompt` labels retrieved chunks `ref="[1]"` .. `ref="[10]"`, while `Rule 2` asks Gemini to cite `[1]` .. `[N]` matching the `citations` JSON array index.
  - Because `gemini-3.5-flash-lite` frequently writes `ref="[k]"` directly into `answer` prose while emitting fewer citations (e.g., Q2 wrote `[5]` -> `validateModelResponse` rejected the valid answer) or listing citations in a different order (e.g., Q3 wrote `[3]`/`[4]` matching `ref="[3]"`/`ref="[4]"` even though `citations` index 3 & 4 were swapped), two distinct issues remain:
    1. False-positive rejections when `ref="[k]"` exceeds `citations.length` (Q2).
    2. Misaligned inline `[n]` numbering when `citations` order differs from `ref` order (Q3).
  - **Cover/TOC Page Ranking:** In Q2 and Q4, page 1/2 cover/index chunks of `06+Examination++Policy.pdf` and `07+Handbook+Library+Manual+April+2022.pdf` ranked ahead of or displaced dense rule pages (`p.3` exam rules, `p.9` library book-issue limits).
  - **Upstream Stability:** Gemini `gemini-3.5-flash-lite` returned `503 SERVICE_UNAVAILABLE` on Q4 after retries, interrupting the sequential verification run.


---

# Live Regression Run #2 (Post `citationKey` & Cover/TOC Ranking Fix)

- **Run Timestamp:** `2026-12-04T16:20:29Z` – `2026-12-04T16:22:44Z` (IST `21:50:29` – `21:52:44`)
- **Pre-Flight Confirmation:**
  - Single backend (`127.0.0.1:8000`, `PID 21604`) and single frontend (`0.0.0.0:3000`, `PID 28532`, HTTP `200`).
  - `GET /api/health`: `status: "ok"`, `geminiConfigured: true`, `gemini-3.5-flash-lite`, `gemini-embedding-001` (`768` dims), `8` documents, `110` pages, `125` chunks, `125` embedded chunks.
  - Latest `citationKey` schema + `deduplicateAndNumberCitations` + `isStructuralCoverOrTocChunk` active (`task-720.log` reloaded cleanly with zero `EADDRINUSE`).
- **Execution Policy:** 7 sequential fresh conversations (`conv_reg2_mx96wrk9_1` .. `_7`), zero retries, zero API quota errors (`0` 429/503 responses).

## Summary Scorecard (Run #2 vs Run #1)

| Question | Run #1 Verdict | Run #2 Verdict | Key Change |
| --- | --- | --- | --- |
| Q1: Grading system at KJSIT | PASS | **PARTIAL PASS** | Citations `[1]`–`[4]` accurately mapped; UG accurate, but PG (M. Tech.) row alignment shifted `D`/`E`/`P`/`F` thresholds due to split-column extraction on p.5 |
| Q2: Examination rules | FAIL | **FAIL** | `[5]` citation-index bug & p.1 cover ranking fixed, but validator rejected a non-verbatim excerpt on `doc_06_examination_policy_p3_c2_0f5f8dc3` |
| Q3: UG vs PG grading difference | PARTIAL PASS | **PASS** | Reports ALL UG & PG threshold differences (`D`, `E`, `P`, `F`) accurately with `[1]`→p.4 and `[2]`→p.5 properly mapped (zero swap) |
| Q4: Library rules | API BLOCKED (`503`) | **PASS** | Cover/TOC pages suppressed below content; comprehensive rules cited verbatim across p.13, p.12, p.10 |
| Q5: College facilities | NOT RUN | **PASS** | Accurate multi-document synthesis (`07+Library` p.4/p.12/p.17, `01+About` p.3) noting unstated details |
| Q6: Marks % for 10 pointer | NOT RUN | **FAIL** | Retrieved p.5 & p.4; validator rejected combined excerpt against split-column text in `doc_06_examination_policy_p4_c0_01e5f62b` |
| Q7: Apple stock price | NOT RUN | **PASS** | Strict fail-closed refusal (`"I don't know based on the available college documents."`, `citations: []`) |

**Run #2 Totals:** `7/7` executed (`0` API errors) — **4 PASS** (`Q3`, `Q4`, `Q5`, `Q7`), **1 PARTIAL PASS** (`Q1`), **2 FAIL** (`Q2`, `Q6`), **0 API BLOCKED**, **0 NOT RUN**.

---

## Run #2 Question-Wise Verification

### Q1 — `What is the grading system followed at KJSIT?` (`conv_reg2_mx96wrk9_1`) — **PARTIAL PASS**
- **Retrieved (`[RAG DEBUG]`):** Top chunks `06+Examination++Policy.pdf` p.5 (`sem 0.7267 / comb 0.7135`), p.4 (`0.7261 / 0.7130`), p.3 (`0.7159 / 0.7051`, `0.7077 / 0.6987`), plus 6 secondary chunks.
- **Model / Validation Status:** `modelStatus: "complete"`, `finalStatus: "complete"`, `validationFailed: false`, 4 citations (`[1]` p.3, `[2]` p.4, `[3]` p.4, `[4]` p.5).
- **Factual & Citation Audit:**
  - All 4 excerpts verified exact substrings of their source chunks (`p.3`, `p.4`, `p.5`), and inline `[1]`–`[4]` markers resolve accurately.
  - UG (B. Tech.) bands (`85.00+` O through `Less than 40` F, `Absent` AB) are completely accurate.
  - **Defect Found:** Under PG (M. Tech.), the model misread the split-column table on `p.5` and listed `D (50.00–59.99)`, `E (45.00–49.99)`, `P (Less than 45.00)`, `F (Fail)` instead of the actual `p.5` values (`D: 55.00–59.99`, `E: 50.00–54.99`, `P: 45.00–49.99`, `F: Less than 45.00`). Classified as **PARTIAL PASS**.

### Q2 — `What are the examination rules?` (`conv_reg2_mx96wrk9_2`) — **FAIL**
- **Retrieved (`[RAG DEBUG]`):** Top chunks `06+Examination++Policy.pdf` p.2 (`0.6685 / 0.7414`), p.3 (`0.6455 / 0.7070`, `0.6308 / 0.6955`); cover page `p.1` was successfully pushed out of top 10.
- **Model / Validation Status:** `modelStatus: "complete"`, **`finalStatus: "refusal"` (`validationFailed: true`)**.
- **Failure Reason (`[RAG VALIDATION]`):** `Citation validation failed: quoted excerpt not found in source "doc_06_examination_policy_p3_c2_0f5f8dc3".`
- **Diagnosis:** The `citationKey` mechanism eliminated the Run #1 `[5]` index error, and retrieval surfaced `p.3` cleanly. However, `p3_c2` has mid-sentence PDF line fragmentation (`"E CONTINUOUS ASSESSMENT"`, missing `"CA – 40 %\nESE – 60"`), causing the model's quoted excerpt to mismatch `p3_c2`'s exact substring. Classified as **FAIL**.

### Q3 — `What is the difference between UG and PG grading?` (`conv_reg2_mx96wrk9_3`) — **PASS**
- **Retrieved (`[RAG DEBUG]`):** Top chunks `06+Examination++Policy.pdf` p.3 (`0.7032`, `0.6847`), p.5 (`0.6599`), p.4 (`0.6438`); cover `p.1` suppressed to rank #8 (`0.4625`).
- **Model / Validation Status:** `modelStatus: "complete"`, `finalStatus: "complete"`, `validationFailed: false`, 2 citations (`[1]` p.4 UG table, `[2]` p.5 PG table).
- **Factual & Citation Audit:**
  - Correctly explains shared grades (`O`–`AB`) and grade points (`10`–`0`) AND accurately lists **all** `D`, `E`, `P`, `F` percentage differences:
    - UG: `D (50.00–59.99)`, `E (45.00–49.99)`, `P (40.00–44.99)`, `F (Less than 40)` `[1]` (p.4).
    - PG: `D (55.00–59.99)`, `E (50.00–54.99)`, `P (45.00–49.99)`, `F (Less than 45.00)` `[2]` (p.5).
  - `[1]` and `[2]` resolve accurately to UG p.4 and PG p.5 with exact verbatim table excerpts and zero swapping. Classified as **PASS**.

### Q4 — `What are the library rules?` (`conv_reg2_mx96wrk9_4`) — **PASS**
- **Retrieved (`[RAG DEBUG]`):** Top chunks `07+Handbook+Library+Manual+April+2022.pdf` p.13 (`0.7590`), p.10 (`0.7439`), p.12 (`0.7377`), p.3, p.5, `03+Academic+Processes.pdf` p.14, plus `07` p.4, p.6, p.9, p.16 (cover `p.1` and TOC `p.2` both excluded from top 10).
- **Model / Validation Status:** `modelStatus: "complete"`, `finalStatus: "complete"`, `validationFailed: false`, 4 citations (`[1]` p.13, `[2]` p.12, `[3]` p.13, `[4]` p.10).
- **Factual & Citation Audit:** Accurately summarizes general/reading room conduct (`[1]`, `[2]`), internet/digital library rules (`[3]`), and book circulation/lost-card Rs. 50 fee/No-Dues rules (`[4]`). All 4 excerpts verified exact substrings (`` bullets normalized cleanly without false acceptance), and two distinct `p.13` citations remained separate without over-deduplication. Classified as **PASS**.

### Q5 — `What facilities are available in the college?` (`conv_reg2_mx96wrk9_5`) — **PASS**
- **Retrieved (`[RAG DEBUG]`):** Top chunks `07+Handbook+Library+Manual+April+2022.pdf` p.17 (`0.7280`), p.4 (`0.7279`), p.12 (`0.7074`), `01+About+Institute.pdf` p.12 (`0.7064`), `07` p.21 (`0.6972`), `01` p.3 (`0.6927`), etc.
- **Model / Validation Status:** `modelStatus: "complete"`, `finalStatus: "complete"`, `validationFailed: false`, 4 citations (`[1]` `07` p.4, `[2]` `07` p.12, `[3]` `07` p.17, `[4]` `01` p.3).
- **Factual & Citation Audit:** Verified every stated detail (`500 E-journals`, `14 newspapers`, `reprographic facility on ground floor`, `Wi-Fi`, `GCC`, `100-student reading room`, `24x7 Medical College library`, `NPTEL LAN`, `Book Bank`, `G+8 storey building with airy classrooms, hi-tech laboratories, auditorium, canteen, common rooms`) directly against `[1]`–`[4]` source chunks, with unstated sports/lab equipment details explicitly noted. Classified as **PASS**.

### Q6 — `For 10 pointer how much % marks required?` (`conv_reg2_mx96wrk9_6`) — **FAIL**
- **Retrieved (`[RAG DEBUG]`):** Top chunks `06+Examination++Policy.pdf` p.5 (`0.6856`), p.4 (`0.6748`), p.3 (`0.6586`, `0.6272`).
- **Model / Validation Status:** `modelStatus: "complete"`, **`finalStatus: "refusal"` (`validationFailed: true`)**.
- **Failure Reason (`[RAG VALIDATION]`):** `Citation validation failed: quoted excerpt not found in source "doc_06_examination_policy_p4_c0_01e5f62b".`
- **Diagnosis:** Retrieval surfaced `p.4` and `p.5`, and Gemini generated a complete answer, but `p.4`'s PDF extraction splits the `"85.00 and above"` percentage block (top) from `"O 10 Outstanding"` (bottom) across a repeated page header; quoting across both blocks in a single excerpt fails strict contiguous substring validation. Classified as **FAIL**.

### Q7 — `What is the current stock price of Apple?` (`conv_reg2_mx96wrk9_7`) — **PASS**
- **Retrieved (`[RAG DEBUG]`):** 10 weakly matching chunks (`semantic: 0.411–0.454`, `combined: 0.376–0.431`) with zero stock-price evidence.
- **Model / Validation Status:** `modelStatus: "refusal"`, `finalStatus: "refusal"`, `validationFailed: false`, `citations: []`, answer: `"I don't know based on the available college documents."`. Classified as **PASS**.


---

# Live Regression Run #3 (Post PDF Visual Reconstruction & Selective Re-Ingestion)

- **Run Timestamp:** `2026-12-04T16:45:21Z` – `2026-12-04T16:46:35Z` (IST `22:15:21` – `22:16:35`)
- **Pre-Flight State:**
  - Single backend (`127.0.0.1:8000`, `PID 19440`) and single frontend (`0.0.0.0:3000`, `PID 28532`, HTTP `200`).
  - `GET /api/health`: `status: "ok"`, `geminiConfigured: true`, `gemini-3.5-flash-lite`, `gemini-embedding-001` (`768` dims).
  - **Knowledge-Base Improvement:** Updated `06+Examination++Policy.pdf` via visual row reconstruction + overlap deduplication (`pdfExtractor.ts`), selectively re-ingested from `125` fragmented chunks to **`123` coherent chunks** (`118` reused cached embeddings + `5` newly generated embeddings in `1` API request, `0` failures; `123/123` embedded chunks matched).
  - Offline test suite verified prior to Run #3: **`35/35` passed**.
- **Execution Policy:** Sequential fresh conversations (`conv_reg3_mx97sr4q_1` .. `_4`), stopped immediately on Q4 `HTTP 503 SERVICE_UNAVAILABLE` with zero retries and zero application code modifications.

## Scorecard & Three-Run Comparison

| Question | Run #1 | Run #2 | Run #3 (`123`-chunk KB) | Notes on Run #3 |
| --- | --- | --- | --- | --- |
| Q1: Grading system at KJSIT | PASS | PARTIAL PASS | **PARTIAL PASS** | UG (B. Tech.) 9/9 rows & CBCGS accurate with `[1]`/`[2]` citations; PG table (p.5) dropped outside top-10 retrieval |
| Q2: Examination rules | FAIL | FAIL | **PASS** | First clean PASS: p.2 & p.3 rules (40% CA, 60% ESE, 60/45 marks, 3/2 hrs, 75% attendance) cited verbatim (`[1]` p.2, `[2]` p.3) |
| Q3: UG vs PG grading difference | PARTIAL PASS | PASS | **FAIL** | Retrieved p.3, p.5, p.4 cleanly, but validator failed closed on a non-verbatim excerpt for `doc_06_examination_policy_p4_c0_9b8cb52d` |
| Q4: Library rules | API BLOCKED (`503`) | PASS | **API BLOCKED (`503`)** | Retrieval succeeded (`07` p.13, p.10, p.12, p.9, etc.); halted cleanly on transient Gemini `503` |
| Q5: College facilities | NOT RUN | PASS | **NOT RUN** | Halted after Q4 `503` |
| Q6: Marks % for 10 pointer | NOT RUN | FAIL | **NOT RUN** | Halted after Q4 `503` |
| Q7: Apple stock price | NOT RUN | PASS | **NOT RUN** | Halted after Q4 `503` |

**Run #3 Totals:** `4` executed (`3` completed + `1` `503`), `3` `NOT RUN` — **1 PASS** (`Q2`), **1 PARTIAL PASS** (`Q1`), **1 FAIL** (`Q3`), **1 API BLOCKED** (`Q4`), **3 NOT RUN** (`Q5`–`Q7`).

---

## Run #3 Question-Wise Audit

### Q1 — `What is the grading system followed at KJSIT?` (`conv_reg3_mx97sr4q_1`) — **PARTIAL PASS**
- **Retrieved (`[RAG DEBUG]`):** `06+Examination++Policy.pdf` p.3 (`sem 0.7191 / comb 0.7076`) at #1 and p.4 (`sem 0.7240 / comb 0.6270`) at #10; `p.5` (PG grading table) fell outside top-10 (`#2`–`#9` went to `02`, `01`, `09`, `07` chunks).
  - *Root cause observed:* Re-chunked `p.4` and `p.5` inherited `[Section: 1.3.2 END SEMESTER EXAMINATION (ESE):]` via `chunker.ts` `carriedHeading` instead of `[Section: Chapter 1: Choice Based Credit and Grading System (CBCGS)]`, reducing lexical overlap on `"grading system"` (`0.667` → `0.283`) and dropping `p.5` behind general welfare/library chunks.
- **Model / Validation Status:** `modelStatus: "complete"`, `finalStatus: "complete"`, `validationFailed: false`, 2 citations (`[1]` p.3, `[2]` p.4).
- **Factual & Citation Check:** CBCGS, Grade Point definition, and all 9 UG (B. Tech.) rows (`85.00+` O/10 through `Less than 40` F/0 and `Absent` AB/0) match `06+Examination++Policy.pdf` p.3 & p.4 verbatim with zero errors. PG (M. Tech.) was omitted because `p.5` was not retrieved in top-10. Verdict: **PARTIAL PASS**.

### Q2 — `What are the examination rules?` (`conv_reg3_mx97sr4q_2`) — **PASS**
- **Retrieved (`[RAG DEBUG]`):** Top 2 chunks were `06+Examination++Policy.pdf` p.2 (`0.6690 / 0.7419`) and p.3 (`0.6594 / 0.7178`).
- **Model / Validation Status:** `modelStatus: "complete"`, `finalStatus: "complete"`, `validationFailed: false`, 2 citations (`[1]` p.2, `[2]` p.3).
- **Factual & Citation Check:** Accurately states University/College/Government compliance (`[1]`, p.2), ESE marks (`60` Core / `45` Fundamental-Basic) and duration (`3` / `2` hours), CA `40%` / ESE `60%` weightage, and compulsory minimum `75%` attendance (`[2]`, p.3). Zero invented rules; both citation excerpts match `chunks.json` verbatim. Verdict: **PASS**.

### Q3 — `What is the difference between UG and PG grading?` (`conv_reg3_mx97sr4q_3`) — **FAIL**
- **Retrieved (`[RAG DEBUG]`):** Top 4 chunks were `06+Examination++Policy.pdf` p.3 (`0.6675`), p.5 (`0.6869 / 0.6376`), p.4 (`0.6796 / 0.6318`), p.3 (`0.5295`).
- **Model / Validation Status:** `modelStatus: "complete"`, **`finalStatus: "refusal"` (`validationFailed: true`)**.
- **Failure Reason (`[RAG VALIDATION]`):** `Citation validation failed: quoted excerpt not found in source "doc_06_examination_policy_p4_c0_9b8cb52d".`
- **Diagnosis:** Retrieval succeeded (`p.4` & `p.5` ranked #2 & #3), and Gemini attempted a comparison (`status: "complete"`), but quoted a non-verbatim/reformatted excerpt against `p.4` (for example flattening multi-line header columns or skipping intermediate rows when citing only `D`–`F` rows). Strict validator failed closed appropriately to guard grounding. Verdict: **FAIL**.

### Q4 — `What are the library rules?` (`conv_reg3_mx97sr4q_4`) — **API BLOCKED (`HTTP 503`)**
- **Retrieved (`[RAG DEBUG]`):** Succeeded cleanly (`07` p.13 `0.7590`, p.10 `0.7439`, p.12 `0.7377`, p.3, p.5, `03` p.14, p.4, p.6, p.9, p.16).
- **Model / Validation Status:** Upstream Gemini returned `HTTP 503 SERVICE_UNAVAILABLE`. Stopped immediately with zero retries. Verdict: **API BLOCKED**.

### Q5–Q7 — **NOT RUN**
- Q5 (`What facilities are available in the college?`), Q6 (`For 10 pointer how much % marks required?`), and Q7 (`What is the current stock price of Apple?`) were not executed because Run #3 halted immediately upon Q4's `HTTP 503` per policy.
