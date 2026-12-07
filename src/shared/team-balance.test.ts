import assert from 'node:assert/strict';
import { test } from 'node:test';
import { balanceFingerprint, parseTeamBalance } from './team-balance.ts';
import { JOBS, ORIGINAL_JOBS, applyLevelBalance, bonusOf, getPreviewLevels, jobAt, piecesOf, setPreviewLevels, totalPieces } from './levels.ts';

const empty = () => ({ version: 1, items: {}, levels: {}, glue: {} });
void test('balance downloads reject invalid numbers, switches, unknown fields and fractional cargo counts', () => {
  for (const input of [null, [], { ...empty(), version: 2 }, { ...empty(), items: { carton: { weight: Infinity } } }, { ...empty(), items: { carton: { bounce: 2 } } }, { ...empty(), items: { carton: { invulnerable: 'yes' } } }, { ...empty(), items: { carton: { typo: 2 } } }, { ...empty(), levels: { 0: { pieces: { carton: { limit: 1.5, scale: 1 } } } } }, { ...empty(), levels: { 0: { w: 0 } } }, { ...empty(), levels: { 0: { faster: 61 } } }, { ...empty(), levels: { 0: { slower: 1.5 } } }, { ...empty(), glue: { applications: 2.5 } }]) assert.throws(() => parseTeamBalance(input));
});
void test('valid item, truck and glue changes round-trip as JSON data', () => {
  const input = { ...empty(), items: { carton: { weight: 2, invulnerable: true } }, levels: { 0: { w: 260, faster: 9, slower: 0, pieces: { carton: { limit: 4, scale: 0.6 } } } }, glue: { applications: 2 } };
  assert.deepEqual(parseTeamBalance(JSON.parse(JSON.stringify(input))), input);
});
void test('a level edit changes cargo and passengers without mutating the original or its bonus index', () => {
  const base = ORIGINAL_JOBS[6]!;
  const before = JSON.stringify(base);
  const edited = applyLevelBalance(base, { w: 500, name: 'Test convoy', pieces: { carton: { limit: 2, scale: 0.7 }, crocodile: { limit: 2, scale: 1.2 } } }, 6);
  assert.equal(edited.w, 500);
  assert.equal(piecesOf(edited).find(d => d.id === 'carton')?.limit, 2);
  assert.equal(piecesOf(edited).find(d => d.id === 'crocodile')?.limit, 2);
  assert.equal(bonusOf(edited).id, bonusOf(base).id);
  assert.equal(JSON.stringify(base), before);
});
void test('zero quantities remove ordinary cargo and a mission always keeps a target', () => {
  const base = ORIGINAL_JOBS[0]!;
  const changed = applyLevelBalance(base, { pieces: { carton: { limit: 0, scale: 0.5 } } }, 0);
  assert.equal(changed.cargo.some(d => d.id === 'carton'), false);
  assert.equal(totalPieces(changed), totalPieces(base) - 3);
  assert.throws(() => applyLevelBalance(ORIGINAL_JOBS[13]!, { pieces: { cake: { limit: 0, scale: 0.7 } } }, 13));
});
void test('preview settings survive scene restarts and callers cannot mutate the saved draft', t => {
  const previous = getPreviewLevels(); t.after(() => setPreviewLevels(previous));
  setPreviewLevels({ 0: { w: 321 } });
  assert.equal(jobAt(0).w, 321);
  const copy = getPreviewLevels(); copy[0]!.w = 111;
  assert.equal(jobAt(0).w, 321);
  setPreviewLevels({}); assert.equal(jobAt(0).w, JOBS[0]!.w);
});
void test('balance fingerprints ignore object key order and change with the rules', () => {
  assert.equal(balanceFingerprint({ a: 1, b: { c: 2, d: 3 } }), balanceFingerprint({ b: { d: 3, c: 2 }, a: 1 }));
  assert.notEqual(balanceFingerprint({ score: 100 }), balanceFingerprint({ score: 101 }));
});
