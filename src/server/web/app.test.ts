import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLeaderboardResponse } from '../../shared/api.ts';
import { jobAt, totalPieces } from '../../shared/levels.ts';
import { BALANCE_REVISION } from '../../shared/team-balance.ts';
import { firstSend } from '../core/run-once.ts';
import { balanceStore } from '../core/store.ts';
import { createWebApp } from './app.ts';
import { LIMITS, memoryCounter } from './limit.ts';
import { memoryStore } from './memory.ts';

const KEY = '3f2b8c1e-6a4d-4c3e-9b1a-2d5e7f8a9b0c';
const RUN = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const OTHER_RUN = '9b2d4c10-3f5e-4a6b-8c7d-1e2f3a4b5c6d';

/** A run of the first delivery with everything delivered, for `points` points. */
const run = (points: number, runId?: string) => ({ level: 0, delivered: totalPieces(jobAt(0)), broken: 0, lost: 0, points, bonus: 0, losses: [], ...(runId ? { runId } : {}) });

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

void test('a run sent just after midnight is still recognised', async () => {
  const store = memoryStore();
  const day = 86_400_000;
  assert.equal(await firstSend(store, RUN, 20_000 * day + day - 1), true);
  assert.equal(await firstSend(store, RUN, 20_001 * day), false);
  assert.equal(await firstSend(store, OTHER_RUN, 20_001 * day), true);
});
