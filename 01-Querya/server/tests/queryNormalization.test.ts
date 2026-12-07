import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeStudentQuery, computeLexicalScore } from '../rag/retrieval';
test('normalizes informal grade point terminology without inventing marks', () => {
  assert.equal(normalizeStudentQuery('for 10 pointer how much % marks required'), 'for 10 grade points how much percent marks required');
  assert.equal(normalizeStudentQuery('O grade means what'), 'letter grade O means what');
});
test('retains grade letters and avoids substring keyword matches', () => {
  assert.equal(computeLexicalScore('O grade', 'O grade'), 1);
  assert.equal(computeLexicalScore('10', '100'), 0);
  assert.equal(computeLexicalScore('percent', '75%'), 1);
});
test('unrelated questions are not rewritten into campus questions', () => {
  assert.equal(normalizeStudentQuery('What is the stock price of Apple?'), 'What is the stock price of Apple?');
});
