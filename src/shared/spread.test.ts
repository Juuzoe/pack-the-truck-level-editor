import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLeaderboard } from './api.ts';
import { SPREAD_BARS, barOf, bellAt, isSpread, runPlace, runSpread, spreadOf, topShare } from './spread.ts';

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
  assert.deepEqual(spread.counts, [0, 1, 0, 0, 0, 0, 2, 0, 0, 2]);
  // Read from the top of a board of 8: the 3 not read scored no more than 120.
  const big = spreadOf([950, 920, 610, 600, 120], 1000, 8);
  assert.equal(big.counts.reduce((a, b) => a + b, 0), 8);
  assert.equal(big.counts[1], 4);
  assert.deepEqual(spreadOf([], 1000, 0).counts, new Array<number>(SPREAD_BARS).fill(0));
});

void test('the curve has the scores\' mean and standard deviation, the unread ones included', () => {
  const spread = spreadOf([400, 600], 1000);
  assert.equal(spread.mean, 500);
  assert.equal(spread.sd, 100);
  // Two more players below the 2 read count at the lowest score read, 400.
  const big = spreadOf([400, 600], 1000, 4);
  assert.equal(big.mean, 450);
  assert.equal(big.sd, 86.6);
  assert.deepEqual(spreadOf([], 1000, 0), { max: 1000, counts: new Array<number>(SPREAD_BARS).fill(0), mean: 0, sd: 0 });
});

void test('every run in the tally counts on the curve, repeats of the same score included', () => {
  // Three runs on 400, one on 800.
  const spread = runSpread({ 400: '3', 800: '1' }, 1000);
  assert.deepEqual(spread.counts, [0, 0, 0, 0, 3, 0, 0, 0, 1, 0]);
  assert.equal(spread.mean, 500);
  assert.equal(spread.sd, 173.2);
  // One more run moves the curve and adds to the count.
  const after = runSpread({ 400: '3', 800: '1', 1000: '1' }, 1000);
  assert.equal(after.counts.reduce((a, b) => a + b, 0), 5);
  assert.equal(after.mean, 600);
  // Anything that isn't a count of runs is skipped.
  assert.deepEqual(runSpread({ x: '2', 300: 'many', 500: '0', 700: '1' }, 1000).counts, [0, 0, 0, 0, 0, 0, 0, 1, 0, 0]);
  assert.deepEqual(runSpread({}, 1000), { max: 1000, counts: new Array<number>(SPREAD_BARS).fill(0), mean: 0, sd: 0 });
});

void test('a run is placed among all runs, sharing its place with runs on the same score', () => {
  const tally = { 400: '3', 800: '1', 1000: '1' };
  assert.deepEqual(runPlace(tally, 1000), { rank: 1, runs: 5 });
  assert.deepEqual(runPlace(tally, 800), { rank: 2, runs: 5 });
  assert.deepEqual(runPlace(tally, 400), { rank: 3, runs: 5 });
  // A run the tally doesn't hold yet still counts itself.
  assert.deepEqual(runPlace({}, 300), { rank: 1, runs: 1 });
});

void test('the bell is 1 at the mean, falls off either side, and is never too narrow to draw', () => {
  const spread = { max: 1000, mean: 500, sd: 100 };
  assert.equal(bellAt(500, spread), 1);
  assert.ok(Math.abs(bellAt(600, spread) - Math.exp(-0.5)) < 1e-12);
  assert.equal(bellAt(400, spread), bellAt(600, spread));
  // Everyone on 700: the curve is widened to a twentieth of the range, 50 points.
  assert.ok(Math.abs(bellAt(750, { max: 1000, mean: 700, sd: 0 }) - Math.exp(-0.5)) < 1e-12);
});

void test('the top share rounds up and stays between 1% and 100%', () => {
  assert.equal(topShare(1, 1), 100);
  assert.equal(topShare(1, 500), 1);
  assert.equal(topShare(12, 180), 7);
  assert.equal(topShare(180, 180), 100);
  assert.equal(topShare(3, 0), 100);
});

void test('a spread from the server is checked, on its own and on a leaderboard', () => {
  const ok = { max: 1000, counts: [0, 2, 5], mean: 640, sd: 120 };
  assert.equal(isSpread(ok), true);
  assert.equal(isSpread({ ...ok, counts: [] }), false);
  assert.equal(isSpread({ ...ok, counts: [1.5] }), false);
  assert.equal(isSpread({ ...ok, max: 'x' }), false);
  assert.equal(isSpread({ ...ok, sd: -1 }), false);
  assert.equal(isSpread({ max: 1000, counts: [1] }), false);
  assert.equal(isSpread(null), false);
  const board = { level: 0, total: 8, players: 2, entries: [], you: null };
  assert.equal(isLeaderboard(board), true);
  assert.equal(isLeaderboard({ ...board, spread: { max: 900, counts: [1, 1], mean: 450, sd: 10 } }), true);
  assert.equal(isLeaderboard({ ...board, spread: { max: 900, counts: [-1], mean: 450, sd: 10 } }), false);
  assert.equal(isLeaderboard({ ...board, run: { rank: 3, runs: 12 } }), true);
  assert.equal(isLeaderboard({ ...board, run: { rank: 13, runs: 12 } }), false);
  assert.equal(isLeaderboard({ ...board, run: { rank: 0, runs: 12 } }), false);
  assert.equal(isLeaderboard({ ...board, run: { rank: 3 } }), false);
});
