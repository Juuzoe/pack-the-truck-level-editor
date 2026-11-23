import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ITEM_CATALOG, defaultItemSettings, originalItemSettings, itemBasePoints } from './items.ts';
import { CLASSIC_COUNT, JOBS, ORIGINAL_JOBS, bonusOf, piecesOf, totalPieces } from './levels.ts';
import { maxPoints, parseResult, piecePoints, pieceValues } from './score.ts';

void test('larger cartons score more, and condition scales their value', () => {
  const small = ITEM_CATALOG.get('carton');
  const medium = ITEM_CATALOG.get('medium');
  assert.ok(small && medium);
  assert.equal(itemBasePoints(small, originalItemSettings(small.id)), 100);
  assert.ok(itemBasePoints(medium, originalItemSettings(medium.id)) > itemBasePoints(small, originalItemSettings(small.id)));
  assert.equal(piecePoints(50, 400), 200);
  assert.equal(piecePoints(Number.NaN, 400), 0);
  assert.equal(piecePoints(100, Number.POSITIVE_INFINITY), 0);
  const settings = originalItemSettings(small.id);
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
    // The committed balance (team-balance.json) sets the values the server checks against.
    const points = pieces.reduce((sum, d) => sum + d.limit * itemBasePoints(d, defaultItemSettings(d.id)), 0);
    assert.equal(points, maxPoints(level));
    assert.equal(parseResult({ level, delivered: totalPieces(job), lost: 0, broken: 0, points, bonus: itemBasePoints(bonusOf(job)) }).ok, true, job.name);
  }
});

void test('a lost high-value piece cannot still contribute to a reported score', () => {
  const level = 5;
  const piece = piecesOf(JOBS[level]!).find(d => !d.bonus)!;
  const losses = [{ id: piece.id, lost: 1, broken: 0 }];
  const cap = pieceValues(level, losses).reduce((a, b) => a + b, 0);
  const result = { level, delivered: totalPieces(JOBS[level]!) - 1, lost: 1, broken: 0, points: cap, bonus: 0, losses };
  assert.equal(parseResult(result).ok, true);
  assert.equal(parseResult({ ...result, points: cap + 1 }).ok, false);
});

void test('black holes award no default points, including the optional bonus', () => {
  for (const d of ITEM_CATALOG.values()) if (d.shape === 'gravityorb') {
    assert.equal(originalItemSettings(d.id).score, 0);
    assert.equal(itemBasePoints(d), 0);
    assert.equal(itemBasePoints(d, { ...originalItemSettings(d.id), size: 4 }), 0);
  }
  const level = ORIGINAL_JOBS.findIndex(job => bonusOf(job).shape === 'gravityorb');
  assert.ok(level >= 0);
  const result = { level, delivered: totalPieces(JOBS[level]!), lost: 0, broken: 0, points: maxPoints(level), bonus: itemBasePoints(bonusOf(JOBS[level]!)) };
  assert.equal(parseResult(result).ok, true);
  assert.equal(parseResult({ ...result, points: result.points + 1, bonus: result.bonus + 1 }).ok, false);
});

void test('later deliveries carry denser loads without changing the opening levels', () => {
  assert.deepEqual(ORIGINAL_JOBS.slice(0, 8).map(totalPieces), [8, 9, 8, 9, 10, 14, 15, 8]);
  assert.deepEqual(ORIGINAL_JOBS.slice(8, CLASSIC_COUNT).map(totalPieces), [12, 12, 16, 14, 13, 11, 15, 12, 14, 13, 14, 15, 11, 9, 10]);
  assert.deepEqual(ORIGINAL_JOBS.slice(CLASSIC_COUNT, CLASSIC_COUNT + 11).map(totalPieces), [15, 17, 11, 14, 15, 14, 15, 12, 22, 30, 15]);
  assert.ok(JOBS.every(job => totalPieces(job) >= 1 && totalPieces(job) <= 150));
});

void test('an antique is worth its price, and the classic pieces keep their size-based value', () => {
  const lamp = piecesOf(JOBS[CLASSIC_COUNT + 1]!).find((d) => d.id === 'antique_lamp');
  assert.ok(lamp);
  // Twice what its size alone would make it worth.
  assert.equal(itemBasePoints(lamp), 800);
  const { worth: _price, ...plain } = lamp;
  assert.equal(itemBasePoints(plain), 400);
  assert.equal(ITEM_CATALOG.get('antique_lamp')?.worth, undefined);
  assert.ok(ORIGINAL_JOBS.slice(0, CLASSIC_COUNT).every((job) => piecesOf(job).every((d) => d.worth === undefined)));
});
