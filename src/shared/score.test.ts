import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLeaderboard } from './api.ts';
import { BONUS_POINTS, JOBS, called, calledCap, describeJob, jobAt, levelIndex, passengersOf, totalPieces } from './levels.ts';
import { isReplay } from './replay.ts';
import { maxPoints, parseResult, piecePoints, pointsFromRankScore, rankScore } from './score.ts';

void test('level indexes wrap in both directions', () => {
  assert.equal(levelIndex(0), 0);
  assert.equal(levelIndex(JOBS.length), 0);
  assert.equal(levelIndex(-1), JOBS.length - 1);
});

void test('piece totals include the passenger', () => {
  assert.equal(totalPieces(jobAt(0)), 8); // rabbit job: 7 cargo + rabbit
  assert.equal(totalPieces(jobAt(5)), 14); // elephant job: 13 cargo + elephant
  assert.equal(totalPieces(jobAt(8)), 12); // low-clearance van: cargo only
  assert.equal(totalPieces(jobAt(1)), 9); // petting zoo: 4 cargo + 5 animals
  assert.equal(totalPieces(jobAt(12)), 13); // sleepy sloth: 12 cargo + sloth
  assert.equal(maxPoints(0), 1550 + BONUS_POINTS); // the bonus crate is on top
});

void test('the original twelve levels keep their place', () => {
  assert.equal(jobAt(0).name, 'Rabbit relocation');
  assert.equal(jobAt(11).name, 'Workshop shuffle');
  assert.equal(jobAt(12).name, 'Sleepy sloth');
});

void test('special missions name a piece the job really carries', () => {
  const missions = JOBS.filter((j) => j.mission);
  assert.deepEqual(
    missions.map((j) => j.name),
    ['Wedding cake', 'Duck family', 'Fragile aquarium']
  );
  for (const job of missions) {
    const ids = [...job.cargo, ...passengersOf(job)].map((d) => d.id);
    assert.ok(ids.includes(job.mission?.piece ?? ''), job.name);
  }
});

void test('a family of animals counts every member', () => {
  const ducks = jobAt(14);
  assert.equal(ducks.name, 'Duck family');
  assert.equal(totalPieces(ducks), 15); // 10 cargo + Daisy + 4 ducklings
  assert.equal(describeJob(ducks), '10 pieces and 5 animals, 6.0 m bed');
  const ducklings = passengersOf(ducks).find((p) => p.id === 'duckling');
  assert.equal(ducklings?.limit, 4);
  assert.equal(ducklings?.name, 'Ducklings');
});

void test('animals have names in sentences', () => {
  const [giraffe] = passengersOf(jobAt(6));
  assert.ok(giraffe);
  assert.equal(called(giraffe), 'Toby the giraffe');
  assert.equal(calledCap({ single: 'small carton' }), 'The small carton');
});

void test('each passenger shape appears once per job', () => {
  for (const job of JOBS) {
    const shapes = passengersOf(job).map((p) => p.shape);
    assert.equal(new Set(shapes).size, shapes.length, job.name);
  }
});

void test('jobs are described in plain words', () => {
  assert.equal(describeJob(jobAt(0)), '7 pieces and a rabbit, 3.9 m bed');
  assert.equal(describeJob(jobAt(5)), '13 pieces and an elephant, 9.6 m bed');
  assert.equal(describeJob(jobAt(7)), '7 pieces and an impact bomb, 5.8 m bed');
  assert.equal(describeJob(jobAt(8)), '12 pieces, 5.5 m bed');
  assert.equal(describeJob(jobAt(1)), '4 pieces and 5 animals, 8.8 m bed');
});

void test('valid results pass', () => {
  const result = { level: 0, delivered: 7, broken: 0, lost: 1, points: 690, bonus: 0, losses: [{ id: 'rabbit', lost: 1, broken: 0 }] };
  assert.deepEqual(parseResult(result), { ok: true, value: result });
  // Older clients sent no bonus or losses.
  const old = { level: 0, delivered: 7, broken: 0, lost: 1, points: 690 };
  assert.deepEqual(parseResult(old), { ok: true, value: { ...old, bonus: 0, losses: [] } });
  // The bonus crate can lift points above 100 per delivered piece.
  assert.equal(parseResult({ ...old, points: 840, bonus: 150 }).ok, true);
});

void test('losses must match the result', () => {
  const base = { level: 0, delivered: 7, broken: 0, lost: 1, points: 690, bonus: 0 };
  assert.equal(parseResult({ ...base, losses: [{ id: 'carton', lost: 2, broken: 0 }] }).ok, false); // sum is not 1
  assert.equal(parseResult({ ...base, losses: [{ id: 'piano', lost: 1, broken: 0 }] }).ok, false); // not in this level
  assert.equal(parseResult({ ...base, losses: [{ id: 'bonus', lost: 1, broken: 0 }] }).ok, false); // bonus is not counted
});

void test('replays are checked before use', () => {
  const frame = [0, 0, 0, 0, 0, 10, 20, 0, 1];
  assert.ok(isReplay({ v: 1, level: 0, step: 3, pieces: ['carton'], frames: [frame] }));
  assert.equal(isReplay({ v: 1, level: 0, step: 3, pieces: ['carton', 'rabbit'], frames: [frame] }), false);
  assert.equal(isReplay({ v: 1, level: 0, step: 0, pieces: [], frames: [] }), false);
  assert.equal(isReplay({ v: 1, level: 0, step: 3, pieces: ['carton'], frames: [[0, 0, 0, 0, 0, 1.5, 2, 0, 1]] }), false);
});

void test('impossible results are rejected', () => {
  const bad = [
    null,
    'score',
    { level: 99, delivered: 8, broken: 0, lost: 0, points: 800 },
    { level: 0, delivered: 8, broken: 1, lost: 0, points: 800 },
    { level: 0, delivered: 7, broken: 0, lost: 1, points: maxPoints(0) + 1 },
    { level: 0, delivered: 7.5, broken: 0, lost: 0.5, points: 700 },
    { level: 0, delivered: -1, broken: 9, lost: 0, points: 0 },
    { level: 0, delivered: 8, broken: 0, lost: 0 },
    { level: 0, delivered: 8, broken: 0, lost: 0, points: 900, bonus: 200 },
    { level: 0, delivered: 8, broken: 0, lost: 0, points: 100, bonus: 150 },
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
