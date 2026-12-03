import { itemBasePoints } from './items.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLeaderboard } from './api.ts';
import { BUILT_IN_COUNT, CLASSIC_COUNT, LEVEL_SETS, JOBS, ORIGINAL_JOBS, bonusOf, piecesOf, called, calledCap, describeJob, jobAt, levelIndex, passengersOf, setOf, stepLevel, totalPieces } from './levels.ts';
import { isReplay } from './replay.ts';
import { clockWorth } from './clock.ts';
import { bestPoints, maxPoints, parseResult, piecePoints, pointsFromRankScore, rankScore } from './score.ts';

const baseJobAt = (index: number) => ORIGINAL_JOBS[levelIndex(index)]!;

void test('level indexes wrap in both directions', () => {
  assert.equal(levelIndex(0), 0);
  assert.equal(levelIndex(JOBS.length), 0);
  assert.equal(levelIndex(-1), JOBS.length - 1);
});

void test('the arrows go round the classic deliveries and the new levels separately', () => {
  assert.equal(stepLevel(CLASSIC_COUNT - 1, 1), 0);
  assert.equal(stepLevel(0, -1), CLASSIC_COUNT - 1);
  // After the ten new levels come the team's ones kept from the level editor, then the first
  // again. The players' picked ones are a set of their own.
  const team = JOBS.map((job, level) => (level >= BUILT_IN_COUNT && !job.by ? level : -1)).filter((level) => level >= 0);
  const afterTen = team[0] ?? CLASSIC_COUNT;
  const lastNew = team.at(-1) ?? CLASSIC_COUNT + 9;
  assert.equal(stepLevel(CLASSIC_COUNT + 9, 1), afterTen);
  assert.equal(stepLevel(lastNew, 1), CLASSIC_COUNT);
  assert.equal(stepLevel(CLASSIC_COUNT, -1), lastNew);
  assert.equal(setOf(CLASSIC_COUNT).id, 'new');
  assert.equal(setOf(CLASSIC_COUNT + 10).id, 'normal');
  assert.equal(setOf(BUILT_IN_COUNT - 1).id, 'maksym');
  for (let level = BUILT_IN_COUNT; level < JOBS.length; level++) assert.equal(setOf(level).id, JOBS[level]?.by ? 'picked' : 'new');
  assert.equal(setOf(CLASSIC_COUNT - 1).id, 'classic');
  assert.deepEqual(LEVEL_SETS.map((s) => [s.id, s.first, s.count]), [['classic', 0, 23], ['new', 23, 10], ['picked', 0, 0], ['normal', 33, 1], ['maksym', 34, 6]]);
  // Every level kept from the editor is in exactly one set.
  const kept = LEVEL_SETS.flatMap((s) => s.more ?? []);
  assert.deepEqual([...kept].sort((a, b) => a - b), JOBS.map((_, level) => level).filter((level) => level >= BUILT_IN_COUNT));
  // A set of one level leads back to itself.
  assert.equal(stepLevel(33, 1), 33);
});

void test('piece totals include the passenger', () => {
  assert.equal(totalPieces(baseJobAt(0)), 8); // rabbit job: 7 cargo + rabbit
  assert.equal(totalPieces(baseJobAt(5)), 14); // elephant job: 13 cargo + elephant
  assert.equal(totalPieces(baseJobAt(8)), 12); // low-clearance van: cargo only
  assert.equal(totalPieces(baseJobAt(1)), 9); // petting zoo: 4 cargo + 5 animals
  assert.equal(totalPieces(baseJobAt(12)), 13); // sleepy sloth: 12 cargo + sloth
  assert.equal(maxPoints(0), piecesOf(jobAt(0)).reduce((sum, d) => sum + d.limit * itemBasePoints(d), 0)); // Required cargo and its actual bonus.
});

void test('the original twelve levels keep their place', () => {
  assert.equal(baseJobAt(0).name, 'Rabbit relocation');
  assert.equal(baseJobAt(11).name, 'Workshop shuffle');
  assert.equal(baseJobAt(12).name, 'Sleepy sloth');
});

void test('special missions name a piece the job really carries', () => {
  const missions = ORIGINAL_JOBS.filter((j) => j.mission);
  assert.deepEqual(
    missions.slice(0, 3).map((j) => j.name),
    ['Wedding cake', 'Duck family', 'Fragile aquarium']
  );
  for (const job of missions) {
    const ids = [...job.cargo, ...passengersOf(job)].map((d) => d.id);
    const kind = job.mission?.kind ?? 'all';
    // A mission about one kind of piece names one the job carries; a stop mission needs a stop.
    if (kind === 'all' || job.mission?.piece) assert.ok(ids.includes(job.mission?.piece ?? ''), job.name);
    if (kind === 'stop') assert.ok(job.stops?.length && job.stops.every((stop) => stop.pieces.every((id) => ids.includes(id))), job.name);
    if (kind === 'arrive') assert.ok((job.mission?.count ?? 0) >= 1, job.name);
  }
  // Every new level asks for something of its own.
  assert.ok(ORIGINAL_JOBS.slice(CLASSIC_COUNT, BUILT_IN_COUNT).every((job) => job.mission));
});

void test('pieces left behind or carried past a stop count only where a delivery has them', () => {
  const choose = ORIGINAL_JOBS.findIndex((job) => job.par && !job.stops);
  const plain = 0;
  const job = JOBS[choose]!;
  const total = totalPieces(job);
  assert.equal(parseResult({ level: choose, delivered: 5, broken: 0, lost: 0, points: 0, bonus: 0, missed: total - 5 }).ok, true);
  assert.equal(parseResult({ level: choose, delivered: 5, broken: 0, lost: 0, points: 0, bonus: 0 }).ok, false);
  assert.equal(parseResult({ level: plain, delivered: totalPieces(JOBS[plain]!) - 1, broken: 0, lost: 0, points: 0, bonus: 0, missed: 1 }).ok, false);
});

void test('a family of animals counts every member', () => {
  const ducks = baseJobAt(14);
  assert.equal(ducks.name, 'Duck family');
  assert.equal(totalPieces(ducks), 15); // 10 cargo + Daisy + 4 ducklings
  assert.equal(describeJob(ducks), '10 pieces and 5 animals, 6.0 m bed');
  const ducklings = passengersOf(ducks).find((p) => p.id === 'duckling');
  assert.equal(ducklings?.limit, 4);
  assert.equal(ducklings?.name, 'Ducklings');
});

void test('animals have names in sentences', () => {
  const [giraffe] = passengersOf(baseJobAt(6));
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
  assert.equal(describeJob(baseJobAt(0)), '7 pieces and a rabbit, 3.9 m bed');
  assert.equal(describeJob(baseJobAt(5)), '13 pieces and an elephant, 9.6 m bed');
  assert.equal(describeJob(baseJobAt(7)), '7 pieces and an impact bomb, 5.8 m bed');
  assert.equal(describeJob(baseJobAt(8)), '12 pieces, 6.8 m bed');
  assert.equal(describeJob(baseJobAt(1)), '4 pieces and 5 animals, 8.8 m bed');
});

void test('valid results pass under the currently committed balance', () => {
  const job = jobAt(0), piece = piecesOf(job).find(d => !d.bonus)!;
  const result = { level: 0, delivered: totalPieces(job) - 1, broken: 0, lost: 1, points: 0, bonus: 0, losses: [{ id: piece.id, lost: 1, broken: 0 }] };
  assert.deepEqual(parseResult(result), { ok: true, value: result });
  const old = { level: 0, delivered: result.delivered, broken: 0, lost: 1, points: 0 };
  assert.deepEqual(parseResult(old), { ok: true, value: { ...old, bonus: 0, losses: [] } });
  const bonus = itemBasePoints(bonusOf(job));
  assert.equal(parseResult({ ...old, points: bonus, bonus }).ok, true);
});

void test('losses must match the result', () => {
  const base = { level: 0, delivered: totalPieces(jobAt(0)) - 1, broken: 0, lost: 1, points: 0, bonus: 0 };
  assert.equal(parseResult({ ...base, losses: [{ id: 'carton', lost: 2, broken: 0 }] }).ok, false); // sum is not 1
  assert.equal(parseResult({ ...base, losses: [{ id: 'piano', lost: 1, broken: 0 }] }).ok, false); // not in this level
  assert.equal(parseResult({ ...base, losses: [{ id: 'bonus', lost: 1, broken: 0 }] }).ok, false); // bonus is not counted
});

void test('replays are checked before use', () => {
  const frame = [0, 0, 0, 0, 0, 10, 20, 0, 1];
  const piece = piecesOf(jobAt(0)).find(d => !d.bonus)!.id;
  assert.ok(isReplay({ v: 1, level: 0, step: 3, pieces: [piece], frames: [frame] }));
  assert.equal(isReplay({ v: 1, level: 0, step: 3, pieces: ['carton', 'rabbit'], frames: [frame] }), false);
  assert.equal(isReplay({ v: 1, level: 0, step: 0, pieces: [], frames: [] }), false);
  assert.equal(isReplay({ v: 1, level: 0, step: 3, pieces: [piece], frames: [[0, 0, 0, 0, 0, 1.5, 2, 0, 1]] }), false);
});

void test('impossible results are rejected under the currently committed balance', () => {
  const total = totalPieces(jobAt(0)), bonus = itemBasePoints(bonusOf(jobAt(0)));
  const bad = [null, 'score',
    { level: 999, delivered: total, broken: 0, lost: 0, points: 0 },
    { level: 0, delivered: total, broken: 1, lost: 0, points: 0 },
    { level: 0, delivered: total, broken: 0, lost: 0, points: maxPoints(0) + 1 },
    { level: 0, delivered: total - 0.5, broken: 0, lost: 0.5, points: 0 },
    { level: 0, delivered: -1, broken: total + 1, lost: 0, points: 0 },
    { level: 0, delivered: total, broken: 0, lost: 0 },
    { level: 0, delivered: total, broken: 0, lost: 0, points: bonus + 1, bonus: bonus + 1 },
    { level: 0, delivered: total, broken: 0, lost: 0, points: 0, bonus: 1 },
  ];
  for (const input of bad) assert.equal(parseResult(input).ok, false, JSON.stringify(input));
});

void test('the clock can add to a score or take from it, within what it is worth', () => {
  const job = jobAt(0);
  const worth = clockWorth(job);
  const whole = { level: 0, delivered: totalPieces(job), broken: 0, lost: 0, bonus: 0 };
  const load = maxPoints(0) - itemBasePoints(bonusOf(job));
  assert.equal(bestPoints(0), maxPoints(0) + worth);
  assert.equal(parseResult({ ...whole, points: load + worth, time: worth }).ok, true);
  assert.equal(parseResult({ ...whole, points: load - worth, time: -worth }).ok, true);
  assert.equal(parseResult({ ...whole, points: load + worth + 1, time: worth }).ok, false, 'more than the load and the clock');
  assert.equal(parseResult({ ...whole, points: load + worth + 1, time: worth + 1 }).ok, false, 'more than the clock is worth');
  assert.equal(parseResult({ ...whole, points: 10, time: 1.5 }).ok, false);
  assert.equal(parseResult({ ...whole, points: 10, time: '5' }).ok, false);
  assert.equal(parseResult({ ...whole, points: 5, time: 10 }).ok, false, 'the clock gave more than the total');
  // A penalty bigger than what the load earned stops the score at zero.
  const wreck = { level: 0, delivered: 0, broken: 0, lost: totalPieces(job), bonus: 0 };
  assert.equal(parseResult({ ...wreck, points: 0, time: -worth }).ok, true);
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
