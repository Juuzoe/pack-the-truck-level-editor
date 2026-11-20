import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLeaderboard } from './api.ts';
import { SPREAD_BARS, barOf, isSpread, spreadOf, topShare } from './spread.ts';

void test('scores fall in equal bars from 0 to the best possible score, which counts in the top bar', () => {
  assert.equal(barOf(0, 1000), 0);
  assert.equal(barOf(99, 1000), 0);
  assert.equal(barOf(100, 1000), 1);
  assert.equal(barOf(999, 1000), SPREAD_BARS - 1);
  assert.equal(barOf(1000, 1000), SPREAD_BARS - 1);
  // Out of range or nonsense still lands in a bar.
  assert.equal(barOf(1500, 1000), SPREAD_BARS - 1);
  assert.equal(barOf(-5, 1000), 0);
  assert.equal(barOf(50, 0), 0);
  assert.equal(barOf(Number.NaN, 1000), 0);
});

void test('a spread counts every player, the ones below the part read included', () => {
  const spread = spreadOf([950, 920, 610, 600, 120], 1000);
  assert.deepEqual(spread, { max: 1000, counts: [0, 1, 0, 0, 0, 0, 2, 0, 0, 2] });
  // Read from the top of a board of 8: the 3 not read scored no more than 120.
  const big = spreadOf([950, 920, 610, 600, 120], 1000, 8);
  assert.equal(big.counts.reduce((a, b) => a + b, 0), 8);
  assert.equal(big.counts[1], 4);
  assert.deepEqual(spreadOf([], 1000, 0).counts, new Array<number>(SPREAD_BARS).fill(0));
});

void test('the top share rounds up and stays between 1% and 100%', () => {
  assert.equal(topShare(1, 1), 100);
  assert.equal(topShare(1, 500), 1);
  assert.equal(topShare(12, 180), 7);
  assert.equal(topShare(180, 180), 100);
  assert.equal(topShare(3, 0), 100);
});

void test('a spread from the server is checked, on its own and on a leaderboard', () => {
  assert.equal(isSpread({ max: 1000, counts: [0, 2, 5] }), true);
  assert.equal(isSpread({ max: 1000, counts: [] }), false);
  assert.equal(isSpread({ max: 1000, counts: [1.5] }), false);
  assert.equal(isSpread({ max: 'x', counts: [1] }), false);
  assert.equal(isSpread(null), false);
  const board = { level: 0, total: 8, players: 2, entries: [], you: null };
  assert.equal(isLeaderboard(board), true);
  assert.equal(isLeaderboard({ ...board, spread: { max: 900, counts: [1, 1] } }), true);
  assert.equal(isLeaderboard({ ...board, spread: { max: 900, counts: [-1] } }), false);
});
