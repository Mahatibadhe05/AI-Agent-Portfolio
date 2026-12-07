import fs from 'node:fs';
import path from 'node:path';
import { db } from '../server/db';
import { evidenceRetriever } from '../server/evidenceRetriever';
import { knowledgeBase } from '../server/knowledgeBase';

interface ExpectedPageRef {
  docId: string;
  pages: number[];
}

interface RetrievalEvalCase {
  id: string;
  category: string;
  query: string;
  filters?: {
    publisher?: string;
    year?: number;
    geography?: string;
    numericOnly?: boolean;
  };
  expectNoEvidence: boolean;
  expectedTargets: ExpectedPageRef[];
}

/**
 * 20 genuine retrieval benchmark questions independently grounded in manually
 * inspected pages of the 5 supplied EV research PDFs (plus 3 out-of-corpus queries).
 */
const RETRIEVAL_BENCHMARK: RetrievalEvalCase[] = [
  {
    id: 'RET-01',
    category: 'EV sales and adoption',
    query: 'India EV sales 50,000 in 2016 to 2.08 million in 2024 total EV stock 5.45 million',
    filters: { numericOnly: true },
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-NITI-EV-200B-2025', pages: [13, 18] }],
  },
  {
    id: 'RET-02',
    category: 'EV sales and adoption',
    query: 'Global electric car sales exceeded 17 million in 2024 reaching more than 20% sales share',
    filters: { numericOnly: true },
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-IEA-GEVO-2025', pages: [10] }],
  },
  {
    id: 'RET-03',
    category: 'Market growth',
    query: 'EV penetration in India reached 8.25% with more than 8.7 million EVs on roads 2025-26',
    filters: { numericOnly: true },
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-NITI-WRI-IEMI-2025', pages: [24, 30] }],
  },
  {
    id: 'RET-04',
    category: 'Market growth',
    query: 'automotive sector accounts for 7.1% of national gross domestic product employing 19 million people',
    filters: { numericOnly: true },
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-NITI-WRI-IEMI-2025', pages: [24, 28] }],
  },
  {
    id: 'RET-05',
    category: 'Electric two-wheelers',
    query: 'electric two-wheelers dominated by electric scooters hardly electric motorcycle in India',
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-NITI-EV-200B-2025', pages: [26] }],
  },
  {
    id: 'RET-06',
    category: 'Electric two-wheelers',
    query: 'global sales of electric two- and three-wheelers remain 15% receding sales in China',
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-IEA-GEVO-2025', pages: [57, 58] }],
  },
  {
    id: 'RET-07',
    category: 'Electric three-wheelers',
    query: 'India electric three-wheeler market growth surpass 1 million vehicles PM E-DRIVE 300 000 commercial',
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-IEA-GEVO-2025', pages: [60, 61] }],
  },
  {
    id: 'RET-08',
    category: 'Charging infrastructure',
    query: 'Ministry of Power charging station in a grid of 3km x 3km and every 25km on highways',
    filters: { numericOnly: true },
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-CHARGING-HANDBOOK-V1', pages: [36] }],
  },
  {
    id: 'RET-09',
    category: 'Charging infrastructure',
    query: 'Single-phase AC chargers maximum power rating 7kW and three-phase AC chargers 22kW',
    filters: { numericOnly: true },
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-CHARGING-HANDBOOK-V1', pages: [16] }],
  },
  {
    id: 'RET-10',
    category: 'Charging infrastructure',
    query: 'Battery swapping feasible solution for commercial e-2W and e-3W fleets advantages barriers',
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-CHARGING-HANDBOOK-V1', pages: [18] }],
  },
  {
    id: 'RET-11',
    category: 'Charging infrastructure',
    query: 'Public chargers doubled since 2022 to reach more than 5 million China 65% share',
    filters: { numericOnly: true },
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-IEA-GEVO-2025', pages: [99] }],
  },
  {
    id: 'RET-12',
    category: 'Policy and incentives',
    query: 'FAME-1 allocation 895 crores FAME-2 11,500 crores PM e-Drive 10,900 crores',
    filters: { numericOnly: true },
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-NITI-EV-200B-2025', pages: [17] }],
  },
  {
    id: 'RET-13',
    category: 'Policy and incentives',
    query: 'committed more than ₹90,000 crore FAME-I FAME-II PM E-DRIVE PM-eBus Sewa',
    filters: { numericOnly: true },
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-NITI-WRI-IEMI-2025', pages: [31] }],
  },
  {
    id: 'RET-14',
    category: 'Historical vs forecast figures',
    query: 'share of electric cars exceed 40% in 2030 United States 20% by 2030 Southeast Asia',
    filters: { numericOnly: true },
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-IEA-GEVO-2025', pages: [11] }],
  },
  {
    id: 'RET-15',
    category: 'Geography-specific',
    query: 'public charging points grew 35% in 2024 to over 1 million AFIR 150 kW Germany France',
    filters: { geography: 'Europe', numericOnly: true },
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-IEA-GEVO-2025', pages: [99] }],
  },
  {
    id: 'RET-16',
    category: 'Geography-specific',
    query: 'As of October 2024 India had 25,000 public EV charging stations Karnataka Maharashtra Delhi',
    filters: { year: 2024, geography: 'India', numericOnly: true },
    expectNoEvidence: false,
    expectedTargets: [{ docId: 'KB-NITI-IEMI-2024', pages: [27] }],
  },
  {
    id: 'RET-17',
    category: 'Ambiguous multi-document query',
    query: 'EV charging infrastructure rollout India 2024',
    expectNoEvidence: false,
    expectedTargets: [
      { docId: 'KB-NITI-IEMI-2024', pages: [27, 28] },
      { docId: 'KB-IEA-GEVO-2025', pages: [100] },
      { docId: 'KB-CHARGING-HANDBOOK-V1', pages: [9, 10, 35, 36] },
      { docId: 'KB-NITI-WRI-IEMI-2025', pages: [24, 39] },
    ],
  },
  {
    id: 'RET-18',
    category: 'Unsupported / out-of-corpus',
    query: 'cryogenic superconducting qubit gate fidelity error correction rates 2025',
    expectNoEvidence: true,
    expectedTargets: [],
  },
  {
    id: 'RET-19',
    category: 'Unsupported / out-of-corpus',
    query: 'Brazilian Arabica coffee harvest export volume frost damage',
    expectNoEvidence: true,
    expectedTargets: [],
  },
  {
    id: 'RET-20',
    category: 'Unsupported / out-of-corpus',
    query: 'confidential bilateral lithium hydroxide contract pricing per tonne Q4 2026',
    expectNoEvidence: true,
    expectedTargets: [],
  },
];

function isTargetHit(
  res: { docId: string; pageNumber: number },
  expected: ExpectedPageRef[]
): boolean {
  return expected.some(
    (t) => t.docId === res.docId && t.pages.includes(res.pageNumber)
  );
}

function main() {
  const docs = knowledgeBase.listDocuments();
  const totalPages = docs.reduce((s, d) => s + d.pageCount, 0);
  const usablePages = docs.reduce((s, d) => s + d.usablePages, 0);
  const emptyPages = docs.reduce((s, d) => s + d.emptyPages, 0);
  const totalChunks = docs.reduce((s, d) => s + d.chunkCount, 0);

  let evidenceCases = 0;
  let hitAt1 = 0;
  let hitAt3 = 0;
  let hitAt5 = 0;
  let noEvidenceCases = 0;
  let noEvidenceCorrect = 0;
  let pageRefsChecked = 0;
  let pageRefsValid = 0;
  const latencies: number[] = [];

  const caseOutcomes = RETRIEVAL_BENCHMARK.map((tc) => {
    const resp = evidenceRetriever.retrieve({
      query: tc.query,
      topK: 5,
      ...tc.filters,
    });
    latencies.push(resp.latencyMs);

    // Check every returned page reference exists as a usable page in kb_pages
    for (const r of resp.results) {
      pageRefsChecked++;
      const pageRow = db
        .prepare(
          `SELECT is_usable FROM kb_pages WHERE doc_id = ? AND page_number = ?`
        )
        .get(r.docId, r.pageNumber) as { is_usable: number } | undefined;
      if (pageRow && pageRow.is_usable === 1) {
        pageRefsValid++;
      }
    }

    if (tc.expectNoEvidence) {
      noEvidenceCases++;
      const passed = resp.noEvidence && resp.results.length === 0;
      if (passed) noEvidenceCorrect++;
      return {
        id: tc.id,
        category: tc.category,
        query: tc.query,
        expectNoEvidence: true,
        noEvidenceReturned: resp.noEvidence,
        passed,
        hitRank: null,
        latencyMs: resp.latencyMs,
        topMatches: resp.results.map((r) => ({
          evidenceId: r.evidenceId,
          docId: r.docId,
          pageNumber: r.pageNumber,
          retrievalScore: r.retrievalScore,
        })),
      };
    }

    evidenceCases++;
    const hitIndex = resp.results.findIndex((r) => isTargetHit(r, tc.expectedTargets));
    const rank = hitIndex >= 0 ? hitIndex + 1 : null;
    if (rank === 1) hitAt1++;
    if (rank !== null && rank <= 3) hitAt3++;
    if (rank !== null && rank <= 5) hitAt5++;

    return {
      id: tc.id,
      category: tc.category,
      query: tc.query,
      expectNoEvidence: false,
      expectedTargets: tc.expectedTargets,
      passed: rank !== null && rank <= 5,
      hitRank: rank,
      latencyMs: resp.latencyMs,
      topMatches: resp.results.slice(0, 3).map((r) => ({
        evidenceId: r.evidenceId,
        docId: r.docId,
        documentTitle: r.documentTitle,
        pageNumber: r.pageNumber,
        retrievalScore: r.retrievalScore,
      })),
    };
  });

  const sortedLat = [...latencies].sort((a, b) => a - b);
  const avgLatencyMs =
    Math.round((latencies.reduce((a, b) => a + b, 0) / latencies.length) * 100) / 100;
  const p95LatencyMs =
    sortedLat[Math.min(sortedLat.length - 1, Math.floor(sortedLat.length * 0.95))];

  const summary = {
    executedAt: new Date().toISOString(),
    note: 'Offline lexical retrieval benchmark (BM25 + SQLite FTS5) over local PDFs. Measures passage retrieval performance only—not factual claim verification.',
    corpusStats: {
      documentsIndexed: docs.length,
      totalPages,
      usablePages,
      emptyOrUnreadablePages: emptyPages,
      evidenceChunks: totalChunks,
      fts5Enabled: knowledgeBase.isFts5Enabled(),
    },
    metrics: {
      totalQuestions: RETRIEVAL_BENCHMARK.length,
      evidenceBackedQuestions: evidenceCases,
      noEvidenceQuestions: noEvidenceCases,
      hitAt1: `${hitAt1}/${evidenceCases} (${Math.round((hitAt1 / evidenceCases) * 1000) / 10}%)`,
      hitAt3: `${hitAt3}/${evidenceCases} (${Math.round((hitAt3 / evidenceCases) * 1000) / 10}%)`,
      hitAt5: `${hitAt5}/${evidenceCases} (${Math.round((hitAt5 / evidenceCases) * 1000) / 10}%)`,
      pageReferenceCorrectness: `${pageRefsValid}/${pageRefsChecked} (${
        pageRefsChecked > 0 ? Math.round((pageRefsValid / pageRefsChecked) * 1000) / 10 : 100
      }%)`,
      noEvidenceHandling: `${noEvidenceCorrect}/${noEvidenceCases} (${
        Math.round((noEvidenceCorrect / noEvidenceCases) * 1000) / 10
      }%)`,
      avgLatencyMs,
      p95LatencyMs,
    },
    outcomes: caseOutcomes,
  };

  fs.writeFileSync(
    path.resolve('data/retrieval_eval_results.json'),
    JSON.stringify(summary, null, 2),
    'utf-8'
  );

  console.log('=== Local Retrieval Benchmark Results ===');
  console.log('Corpus:', JSON.stringify(summary.corpusStats));
  console.log('Metrics:', JSON.stringify(summary.metrics, null, 2));
  for (const o of caseOutcomes) {
    console.log(
      ` - [${o.id}] (${o.category}) pass=${o.passed} rank=${o.hitRank ?? 'n/a'} latency=${o.latencyMs}ms`
    );
  }
}

main();
