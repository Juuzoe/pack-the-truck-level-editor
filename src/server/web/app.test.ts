import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDailyResponse, isLeaderboardResponse } from '../../shared/api.ts';
import { dailyLevel, dayOf } from '../../shared/daily.ts';
import { jobAt, totalPieces } from '../../shared/levels.ts';
import type { Replay } from '../../shared/replay.ts';
import { BALANCE_REVISION } from '../../shared/team-balance.ts';
import { submitDayCrash } from '../core/leaderboard.ts';
import { firstSend } from '../core/run-once.ts';
import { balanceStore } from '../core/store.ts';
import { createWebApp } from './app.ts';
import { LIMITS, memoryCounter } from './limit.ts';
import { memoryStore } from './memory.ts';

const KEY = '3f2b8c1e-6a4d-4c3e-9b1a-2d5e7f8a9b0c';
const RUN = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const OTHER_RUN = '9b2d4c10-3f5e-4a6b-8c7d-1e2f3a4b5c6d';

/** A run of the first delivery with everything delivered, for `points` points. */
const run = (points: number, runId?: string, level = 0) => ({ level, delivered: totalPieces(jobAt(level)), broken: 0, lost: 0, points, bonus: 0, losses: [], ...(runId ? { runId } : {}) });

function client(app: ReturnType<typeof createWebApp>, name = 'Maks') {
  return async (body: unknown) => {
    const res = await app.request('/api/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Balance-Revision': BALANCE_REVISION, 'X-Player-Name': name, 'X-Player-Key': KEY },
      body: JSON.stringify(body),
    });
    const json: unknown = await res.json();
    const stats = typeof json === 'object' && json !== null && 'stats' in json ? json.stats : null;
    const runs = typeof stats === 'object' && stats !== null && 'runs' in stats ? stats.runs : null;
    return { status: res.status, runs };
  };
}

void test('a counter passes under its limit, reports the wait over it and starts again after the window', async () => {
  let at = 0;
  const count = memoryCounter(() => at);
  assert.deepEqual(await count('a', 60), { count: 1, retryAfter: 60 });
  at = 20_000;
  assert.deepEqual(await count('a', 60), { count: 2, retryAfter: 40 });
  assert.equal((await count('b', 60)).count, 1);
  at = 60_000;
  assert.equal((await count('a', 60)).count, 1);
});

void test('score posts over the limit answer 429', async () => {
  const send = client(createWebApp(memoryStore(), memoryCounter(), { ...LIMITS, scores: { max: 1, windowSeconds: 60 } }));
  assert.equal((await send(run(100, RUN))).status, 200);
  assert.equal((await send(run(100, OTHER_RUN))).status, 429);
});

void test('a run sent again is counted once', async () => {
  const send = client(createWebApp(memoryStore(), memoryCounter()));
  assert.deepEqual(await send(run(100, RUN)), { status: 200, runs: 1 });
  assert.deepEqual(await send(run(100, RUN)), { status: 200, runs: 1 });
  assert.deepEqual(await send(run(120, OTHER_RUN)), { status: 200, runs: 2 });
});

void test('a save that failed after its run was marked still reaches the board when sent again', async () => {
  const store = memoryStore();
  const app = createWebApp(store, memoryCounter());
  await firstSend(balanceStore(store), RUN);
  assert.deepEqual(await client(app)(run(100, RUN)), { status: 200, runs: 0 });
  const res = await app.request('/api/leaderboard/0', { headers: { 'X-Balance-Revision': BALANCE_REVISION } });
  const body: unknown = await res.json();
  assert.ok(isLeaderboardResponse(body));
  assert.equal(body.leaderboard.entries[0]?.points, 100);
});

void test('a client from before run ids is counted on every post', async () => {
  const send = client(createWebApp(memoryStore(), memoryCounter()));
  await send(run(100));
  assert.deepEqual(await send(run(100)), { status: 200, runs: 2 });
});

const OTHER_KEY = '5d1c8f3a-2b7e-4f90-a6c4-8e3b1d7f2a90';
const ride: Replay = { v: 1, level: 0, step: 3, pieces: ['carton'], frames: Array.from({ length: 200 }, (_, i) => [i * 10, 500 + (i % 7), 0, 0, 0, 100 + i, 40, i % 30, 10]) };

type App = ReturnType<typeof createWebApp>;

const asPlayer = (name: string, key = KEY) => ({ 'Content-Type': 'application/json', 'X-Balance-Revision': BALANCE_REVISION, 'X-Player-Name': name, 'X-Player-Key': key });

const save = (app: App, name: string, body: unknown, key = KEY) =>
  app.request('/api/score', { method: 'POST', headers: asPlayer(name, key), body: JSON.stringify(body) });

async function rename(app: App, from: string, to: string, key = KEY, where: { level: number; day?: number } = { level: 0 }) {
  const res = await app.request('/api/rename', { method: 'POST', headers: asPlayer(from, key), body: JSON.stringify({ name: to, ...where }) });
  const body: unknown = await res.json();
  return { status: res.status, body };
}

/** The board's rows as [name, points]. */
async function rows(app: App, level = 0) {
  const res = await app.request(`/api/leaderboard/${level}`, { headers: { 'X-Balance-Revision': BALANCE_REVISION } });
  const body: unknown = await res.json();
  assert.ok(isLeaderboardResponse(body));
  return body.leaderboard.entries.map((e) => [e.username, e.points]);
}

void test('a rename moves the row, its delivered count and its ride, and frees the old name', async () => {
  const app = createWebApp(memoryStore(), memoryCounter());
  await save(app, 'Driver 4821', { ...run(100, RUN), replay: ride });
  assert.deepEqual(await rename(app, 'Driver 4821', 'Maks'), { status: 200, body: { type: 'rename', name: 'Maks' } });

  const res = await app.request('/api/leaderboard/0', { headers: { 'X-Balance-Revision': BALANCE_REVISION } });
  const body: unknown = await res.json();
  assert.ok(isLeaderboardResponse(body));
  assert.equal(body.leaderboard.players, 1);
  assert.deepEqual(body.leaderboard.entries.map((e) => [e.username, e.points, e.delivered, e.replay]), [['Maks', 100, totalPieces(jobAt(0)), true]]);

  const replayOf = (name: string) => app.request(`/api/replay/0/${encodeURIComponent(name)}`, { headers: { 'X-Balance-Revision': BALANCE_REVISION } });
  assert.equal((await replayOf('Maks')).status, 200);
  assert.equal((await replayOf('Driver 4821')).status, 404);
  assert.equal((await save(app, 'Driver 4821', run(90, OTHER_RUN), OTHER_KEY)).status, 200);
});

void test('a rename onto a name the browser already has keeps the better score, whichever had it', async () => {
  for (const [before, after] of [[100, 150], [150, 100]] as const) {
    const app = createWebApp(memoryStore(), memoryCounter());
    await save(app, 'Old', run(before, RUN));
    await save(app, 'New', run(after, OTHER_RUN));
    assert.equal((await rename(app, 'Old', 'New')).status, 200);
    assert.deepEqual(await rows(app), [['New', Math.max(before, after)]]);
  }
});

void test('a rename moves the row on the day board too, and the day counts the driver once', async () => {
  const store = memoryStore();
  const app = createWebApp(store, memoryCounter());
  const day = dayOf(Date.now());
  const level = dailyLevel(day);
  await save(app, 'Old', { ...run(100, RUN, level), day });
  await save(app, 'New', { ...run(150, OTHER_RUN, level), day });
  await submitDayCrash(balanceStore(store), day, 'Old', { at: 5, value: 300, pieces: 2 }, { ...ride, level });
  assert.equal((await rename(app, 'Old', 'New', KEY, { level, day })).status, 200);

  const res = await app.request('/api/daily', { headers: asPlayer('New') });
  const body: unknown = await res.json();
  assert.ok(isDailyResponse(body));
  assert.equal(body.daily.board.players, 1);
  assert.deepEqual(body.daily.board.entries.map((e) => [e.username, e.points]), [['New', 150]]);
  assert.equal(body.daily.board.crash?.username, 'New');
  const bests = await balanceStore(store).hGetAll(`daily:v1:${day}:bests`);
  assert.equal(Object.values(bests).reduce((sum, n) => sum + Number(n), 0), 1);
});

void test('a name someone else has answers 409 and moves nothing', async () => {
  const app = createWebApp(memoryStore(), memoryCounter());
  await save(app, 'Maks', run(100, RUN));
  await save(app, 'Ana', run(120, OTHER_RUN), OTHER_KEY);
  assert.equal((await rename(app, 'Maks', 'ana')).status, 409);
  assert.deepEqual(await rows(app), [['Ana', 120], ['Maks', 100]]);
});

void test('nobody can rename a name without its key', async () => {
  const app = createWebApp(memoryStore(), memoryCounter());
  await save(app, 'Maks', run(100, RUN));
  assert.equal((await rename(app, 'Maks', 'Thief', OTHER_KEY)).status, 409);
  const keyless = await app.request('/api/rename', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Balance-Revision': BALANCE_REVISION, 'X-Player-Name': 'Maks' },
    body: JSON.stringify({ name: 'Thief', level: 0 }),
  });
  const answer: unknown = await keyless.json();
  assert.ok(typeof answer === 'object' && answer !== null && 'need' in answer && answer.need === 'name');
  assert.deepEqual(await rows(app), [['Maks', 100]]);
});

void test('a rename sent again after a lost answer changes nothing', async () => {
  const app = createWebApp(memoryStore(), memoryCounter());
  await save(app, 'Old', run(100, RUN));
  assert.equal((await rename(app, 'Old', 'New')).status, 200);
  assert.deepEqual(await rename(app, 'Old', 'New'), { status: 200, body: { type: 'rename', name: 'New' } });
  assert.deepEqual(await rows(app), [['New', 100]]);
});

void test('rows left under a freed name cannot be moved by someone else', async () => {
  const app = createWebApp(memoryStore(), memoryCounter());
  await save(app, 'Old', run(100, RUN));
  await save(app, 'Old', run(110, OTHER_RUN, 1));
  await rename(app, 'Old', 'New');
  await rename(app, 'Old', 'Stolen', OTHER_KEY, { level: 1 });
  assert.deepEqual(await rows(app, 1), [['Old', 110]]);
});

void test('a change of capitals keeps the name with its owner', async () => {
  const app = createWebApp(memoryStore(), memoryCounter());
  await save(app, 'Maks', run(100, RUN));
  assert.equal((await rename(app, 'Maks', 'MAKS')).status, 200);
  assert.deepEqual(await rows(app), [['MAKS', 100]]);
  assert.equal((await save(app, 'maks', run(90, OTHER_RUN), OTHER_KEY)).status, 409);
});

void test('a rename with no store says the leaderboard is not set up', async () => {
  assert.equal((await rename(createWebApp(null), 'Old', 'New')).status, 501);
});

void test('a run sent just after midnight is still recognised', async () => {
  const store = memoryStore();
  const day = 86_400_000;
  assert.equal(await firstSend(store, RUN, 20_000 * day + day - 1), true);
  assert.equal(await firstSend(store, RUN, 20_001 * day), false);
  assert.equal(await firstSend(store, OTHER_RUN, 20_001 * day), true);
});
