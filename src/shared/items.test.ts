import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ITEM_CATALOG, defaultItemSettings, itemBasePoints } from './items.ts';
import { BONUS_POINTS, JOBS, piecesOf, totalPieces } from './levels.ts';
import { maxPoints, parseResult, piecePoints, pieceValues } from './score.ts';

void test('larger cartons score more, and condition scales their value', () => {
  const small = ITEM_CATALOG.get('carton');
  const medium = ITEM_CATALOG.get('medium');
  assert.ok(small && medium);
  assert.equal(itemBasePoints(small), 100);
  assert.ok(itemBasePoints(medium) > itemBasePoints(small));
  assert.equal(piecePoints(50, 400), 200);
  assert.equal(piecePoints(Number.NaN, 400), 0);
  assert.equal(piecePoints(100, Number.POSITIVE_INFINITY), 0);
  const settings = defaultItemSettings(small.id);
  assert.equal(itemBasePoints(small, { ...settings, size: 2 }), 400);
});

void test('every current cargo and passenger has finite settings and scores', () => {
  for (const [level, job] of JOBS.entries()) {
    const pieces = piecesOf(job);
    for (const d of pieces) {
      const settings = defaultItemSettings(d.id);
      assert.ok(Object.values(settings).every(v => typeof v === 'boolean' || Number.isFinite(v)), d.id);
      assert.ok(Number.isInteger(itemBasePoints(d)) && itemBasePoints(d) >= 0, d.id);
    }
    const points = pieces.reduce((sum, d) => sum + d.limit * itemBasePoints(d), 0);
    assert.equal(points, maxPoints(level));
    assert.equal(parseResult({ level, delivered: totalPieces(job), lost: 0, broken: 0, points, bonus: BONUS_POINTS }).ok, true, job.name);
  }
});

void test('a lost high-value piece cannot still contribute to a reported score', () => {
  const level = 5;
  const losses = [{ id: 'elephant', lost: 1, broken: 0 }];
  const cap = pieceValues(level, losses).reduce((a, b) => a + b, 0);
  const result = { level, delivered: totalPieces(JOBS[level]!) - 1, lost: 1, broken: 0, points: cap, bonus: 0, losses };
  assert.equal(parseResult(result).ok, true);
  assert.equal(parseResult({ ...result, points: cap + 1 }).ok, false);
});
