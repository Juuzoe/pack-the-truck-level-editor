import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLeaderboard } from './api.ts';
import { JOBS, describeJob, jobAt, levelIndex, totalPieces } from './levels.ts';
import { maxPoints, parseResult, piecePoints, pointsFromRankScore, rankScore } from './score.ts';

void test('level indexes wrap in both directions', () => {
  assert.equal(levelIndex(0), 0);
  assert.equal(levelIndex(JOBS.length), 0);
  assert.equal(levelIndex(-1), JOBS.length - 1);
});

void test('piece totals include the passenger', () => {
  assert.equal(totalPieces(jobAt(0)), 8); // rabbit job: 7 cargo + rabbit
  assert.equal(totalPieces(jobAt(5)), 14); // elephant job: 13 cargo + elephant
  assert.equal(totalPieces(jobAt(8)), 9); // low-clearance van: cargo only
  assert.equal(maxPoints(0), 800);
});

void test('jobs are described in plain words', () => {
  assert.equal(describeJob(jobAt(0)), '7 pieces and a rabbit, 3.9 m bed');
  assert.equal(describeJob(jobAt(5)), '13 pieces and an adult elephant, 9.6 m bed');
  assert.equal(describeJob(jobAt(7)), '7 pieces and an impact bomb, 5.8 m bed');
  assert.equal(describeJob(jobAt(8)), '9 pieces, 5.5 m bed');
});

void test('valid results pass', () => {
  const result = { level: 0, delivered: 7, broken: 0, lost: 1, points: 690 };
  assert.deepEqual(parseResult(result), { ok: true, value: result });
});

void test('impossible results are rejected', () => {
  const bad = [
    null,
    'score',
    { level: 99, delivered: 8, broken: 0, lost: 0, points: 800 },
    { level: 0, delivered: 8, broken: 1, lost: 0, points: 800 },
    { level: 0, delivered: 7, broken: 0, lost: 1, points: 701 },
    { level: 0, delivered: 7.5, broken: 0, lost: 0.5, points: 700 },
    { level: 0, delivered: -1, broken: 9, lost: 0, points: 0 },
    { level: 0, delivered: 8, broken: 0, lost: 0 },
  ];
  for (const input of bad) assert.equal(parseResult(input).ok, false, JSON.stringify(input));
});

void test('piece points are clamped to 0-100', () => {
  assert.equal(piecePoints(140), 100);
  assert.equal(piecePoints(-5), 0);
  assert.equal(piecePoints(72.4), 72);
});

void test('rank score orders by points, then by who got there first', () => {
  const early = rankScore(700, 1_800_000_000);
  const late = rankScore(700, 1_900_000_000);
  const better = rankScore(701, 1_900_000_000);
  assert.ok(early > late);
  assert.ok(better > early);
  assert.equal(pointsFromRankScore(early), 700);
  assert.equal(pointsFromRankScore(better), 701);
  assert.equal(pointsFromRankScore(rankScore(0, 0)), 0);
  assert.equal(pointsFromRankScore(rankScore(1400, Date.now() / 1000)), 1400);
});

void test('leaderboard payloads are checked before use', () => {
  const entry = { rank: 1, username: 'a', points: 800, delivered: 8 };
  assert.ok(isLeaderboard({ level: 0, total: 8, players: 1, entries: [entry], you: entry }));
  assert.ok(isLeaderboard({ level: 0, total: 8, players: 0, entries: [], you: null }));
  assert.equal(isLeaderboard({ level: 0, total: 8, players: 1, entries: [{ rank: 1 }], you: null }), false);
  assert.equal(isLeaderboard('<!doctype html>'), false);
});
