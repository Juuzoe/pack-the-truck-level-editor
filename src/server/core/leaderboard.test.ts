import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dailyLevel } from '../../shared/daily.ts';
import { jobAt, totalPieces } from '../../shared/levels.ts';
import type { Replay } from '../../shared/replay.ts';
import { rankScore, type DeliveryResult } from '../../shared/score.ts';
import { spreadOf } from '../../shared/spread.ts';
import { memoryStore } from '../web/memory.ts';
import { readCrashReplay, readDayBoard, readReplay, submitDayCrash, submitDayResult, submitResult } from './leaderboard.ts';
import { pack, unpack } from './packed.ts';

const DAY = 20_000;
const LEVEL = dailyLevel(DAY);

/** A run that delivered every piece for `points` points. */
const run = (points: number, level = LEVEL): DeliveryResult => ({
  level,
  delivered: totalPieces(jobAt(level)),
  broken: 0,
  lost: 0,
  points,
  bonus: 0,
  losses: [],
});

const ride = (level = LEVEL): Replay => ({
  v: 1,
  level,
  step: 3,
  pieces: ['carton'],
  frames: Array.from({ length: 200 }, (_, i) => [i * 10, 500 + (i % 7), 0, 0, 0, 100 + i, 40, i % 30, 10]),
});

void test('packed text comes back unchanged, and older plain values read as they are', () => {
  const text = JSON.stringify(ride());
  const packed = pack(text);
  assert.ok(packed.length < text.length / 2, `${packed.length} of ${text.length}`);
  assert.equal(unpack(packed), text);
  assert.equal(unpack(text), text);
  assert.equal(unpack('gz:not base64 gzip'), null);
});

void test('a ride is stored packed and loads back, and a ride stored as plain JSON still loads', async () => {
  const store = memoryStore();
  await submitResult(store, 'ana', run(300), ride());
  const stored = await store.hGet(`board:v7:level:${LEVEL}:replays`, 'ana');
  assert.ok(stored?.startsWith('gz:'));
  assert.deepEqual(await readReplay(store, LEVEL, 'ana'), ride());

  await store.hSet(`board:v7:level:${LEVEL}:replays`, { ben: JSON.stringify(ride()) });
  assert.deepEqual(await readReplay(store, LEVEL, 'ben'), ride());
});

void test("the day's curve counts each driver's best once, as it changes", async () => {
  const store = memoryStore();
  const bests = new Map<string, number>();
  const plays: [string, number][] = [
    ['ana', 120], ['ben', 300], ['ana', 260], ['cy', 90], ['ben', 200], ['dee', 300], ['cy', 410], ['ana', 250],
  ];
  for (const [name, points] of plays) {
    await submitDayResult(store, DAY, name, run(points), null);
    bests.set(name, Math.max(bests.get(name) ?? 0, points));
  }
  const board = await readDayBoard(store, DAY, null, { spread: true });
  const max = board.spread?.max ?? 0;
  assert.equal(board.players, 4);
  assert.deepEqual(board.spread, spreadOf([...bests.values()], max));
});

void test("a day's board from before the tally of bests starts it from the scores on the board", async () => {
  const store = memoryStore();
  // Two drivers saved before the tally existed: on the board, with no tally.
  await store.zAdd(`daily:v1:${DAY}`, 'old1', rankScore(150, 1));
  await store.zAdd(`daily:v1:${DAY}`, 'old2', rankScore(220, 2));
  await submitDayResult(store, DAY, 'old1', run(330), null);
  await submitDayResult(store, DAY, 'new', run(180), null);
  const board = await readDayBoard(store, DAY, null, { spread: true });
  assert.equal(board.players, 3);
  assert.deepEqual(board.spread, spreadOf([330, 220, 180], board.spread?.max ?? 0));
});

void test('the crash of the day is the biggest one, kept with its ride', async () => {
  const store = memoryStore();
  assert.equal((await readDayBoard(store, DAY, null)).crash, undefined);
  assert.equal(await readCrashReplay(store, DAY), null);
  assert.equal(await submitDayCrash(store, DAY, 'ana', { at: 400, value: 600, pieces: 3 }, ride()), true);
  // A smaller crash leaves it, a bigger one takes its place.
  assert.equal(await submitDayCrash(store, DAY, 'ben', { at: 90, value: 250, pieces: 1 }, ride()), false);
  assert.deepEqual((await readDayBoard(store, DAY, null)).crash, { username: 'ana', at: 400, value: 600, pieces: 3 });
  assert.equal(await submitDayCrash(store, DAY, 'cy', { at: 710, value: 1900, pieces: 6 }, ride()), true);
  assert.deepEqual((await readDayBoard(store, DAY, 'ana')).crash, { username: 'cy', at: 710, value: 1900, pieces: 6 });
  assert.deepEqual(await readCrashReplay(store, DAY), { username: 'cy', replay: ride() });
  // Another day has none, and a ride of another delivery is not served as this day's.
  assert.equal((await readDayBoard(store, DAY + 1, null)).crash, undefined);
  await submitDayCrash(store, DAY + 1, 'dee', { at: 5, value: 100, pieces: 1 }, ride(LEVEL));
  assert.equal(await readCrashReplay(store, DAY + 1), dailyLevel(DAY + 1) === LEVEL ? { username: 'dee', replay: ride() } : null);
});
