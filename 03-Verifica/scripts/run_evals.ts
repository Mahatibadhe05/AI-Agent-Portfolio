import fs from 'node:fs';
import path from 'node:path';
import { EVALUATION_DATASET } from '../src/data/evalDataset';
import { runOfflineEvaluationSuite } from '../server/evaluator';

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });

fs.writeFileSync(
  path.join(dataDir, 'evaluation_dataset.json'),
  JSON.stringify(EVALUATION_DATASET, null, 2),
  'utf-8'
);

const results = runOfflineEvaluationSuite();
fs.writeFileSync(
  path.join(dataDir, 'evaluation_results.json'),
  JSON.stringify(results, null, 2),
  'utf-8'
);

console.log(
  `Evaluated ${results.totalCases} cases: ${results.passedCases} passed, ${results.failedCases} failed in ${results.durationMs}ms`
);
for (const m of results.metrics) {
  console.log(` - ${m.label}: ${m.valuePct}% (${m.numerator}/${m.denominator})`);
}
