import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCustomDeletedResponse, isCustomDraftsResponse, isCustomMineResponse, isCustomRenamedResponse, isDailyResponse, isLeaderboardResponse } from '../../shared/api.ts';
import { PUBLISH_WITHOUT_PROOF, type CustomSpec } from '../../shared/custom.ts';
import { dailyLevel, dayOf } from '../../shared/daily.ts';
import { jobAt, totalPieces } from '../../shared/levels.ts';
import type { Replay } from '../../shared/replay.ts';
import { rankScore } from '../../shared/score.ts';
import { BALANCE_REVISION } from '../../shared/team-balance.ts';
import { deleteCustom, listCustom, publishCustom, readCustom, recordCustomRun } from '../core/custom.ts';
import { recordDailyRun } from '../core/daily.ts';
import { readDayBoard, submitDayCrash, submitDayResult } from '../core/leaderboard.ts';
import { firstSend } from '../core/run-once.ts';
import { balanceStore, type Store } from '../core/store.ts';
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

async function rename(app: App, from: string, to: string, key = KEY) {
  const res = await app.request('/api/rename', { method: 'POST', headers: asPlayer(from, key), body: JSON.stringify({ name: to }) });
  const body: unknown = await res.json();
  return { status: res.status, body };
}

async function streakOf(app: App, name: string) {
  const res = await app.request('/api/daily', { headers: asPlayer(name) });
  const body: unknown = await res.json();
  assert.ok(isDailyResponse(body));
  return body.daily.streak;
}

const SPEC: CustomSpec = { v: 1, w: 300, h: 160, roof: false, glue: 0, cargo: [{ id: 'parcel', count: 3 }, { id: 'carton', count: 4 }], animals: [], stops: [{ place: 'post', piece: 'parcel', after: 0 }], road: ['bumps', 'hill'] };
const customRun = { delivered: 7, broken: 0, lost: 0, missed: 0, points: 600, mission: true };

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
  assert.equal((await rename(app, 'Old', 'New')).status, 200);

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

void test('rows under a name nobody holds cannot be taken by someone else', async () => {
  const store = memoryStore();
  const app = createWebApp(store, memoryCounter());
  await balanceStore(store).zAdd('board:v7:level:1', 'Old', rankScore(110, 1));
  await rename(app, 'Old', 'Stolen', OTHER_KEY);
  assert.deepEqual(await rows(app, 1), [['Old', 110]]);
});

void test('a rename moves every level, past days, the streak and the player levels', async () => {
  const store = memoryStore();
  const scores = balanceStore(store);
  const app = createWebApp(store, memoryCounter());
  const today = dayOf(Date.now());
  const past = today - 9;
  await save(app, 'Old', run(100, RUN));
  await save(app, 'Old', run(110, OTHER_RUN, 1));
  await submitDayResult(scores, past, 'Old', run(90, undefined, dailyLevel(past)), null);
  await recordDailyRun(scores, 'Old', today - 1);
  await recordDailyRun(scores, 'Old', today);
  const built = await publishCustom(scores, 'Old', SPEC, Date.now());
  assert.ok(built.ok);
  await recordCustomRun(scores, built.id, 'Old', customRun, Date.now());

  assert.equal((await rename(app, 'Old', 'New')).status, 200);

  assert.deepEqual(await rows(app, 0), [['New', 100]]);
  assert.deepEqual(await rows(app, 1), [['New', 110]]);
  assert.deepEqual((await readDayBoard(scores, past, null)).entries.map((e) => e.username), ['New']);
  assert.equal(await streakOf(app, 'New'), 2);
  assert.equal(await scores.hGet('daily:v1:streaks', 'Old'), undefined);
  assert.deepEqual((await listCustom(scores)).map((l) => l.author), ['New']);
  assert.deepEqual((await scores.zTop(`custom:board:${built.id}`, 5)).map((r) => r.member), ['New']);
  assert.equal(await scores.hGet('custom:published', 'New'), '1');
  assert.equal(await scores.hGet('custom:published', 'Old'), undefined);
  const own = await recordCustomRun(scores, built.id, 'New', customRun, Date.now());
  assert.equal(own?.plays, 0, 'the builder still does not count as a player of their own level');
});

void test('a rename onto a name the browser has joins the streaks and adds up the levels', async () => {
  const store = memoryStore();
  const scores = balanceStore(store);
  const app = createWebApp(store, memoryCounter());
  const today = dayOf(Date.now());
  await save(app, 'Old', run(100, RUN));
  await save(app, 'New', run(120, OTHER_RUN));
  await recordDailyRun(scores, 'Old', today - 1);
  await recordDailyRun(scores, 'New', today);
  await publishCustom(scores, 'Old', SPEC, 1_000_000);
  await publishCustom(scores, 'New', SPEC, 2_000_000);
  assert.equal((await rename(app, 'Old', 'New')).status, 200);
  assert.equal(await streakOf(app, 'New'), 2);
  assert.equal(await scores.hGet('custom:published', 'New'), '2');
});

void test('a rename that fails halfway can be sent again and counts everything once', async () => {
  const base = memoryStore();
  let failing = true;
  const store: Store = {
    ...base,
    hDel: async (key, fields) => {
      if (key === 'web:names' && failing) {
        failing = false;
        throw new Error('The connection was lost.');
      }
      await base.hDel(key, fields);
    },
  };
  const scores = balanceStore(store);
  const app = createWebApp(store, memoryCounter());
  await save(app, 'Old', run(100, RUN));
  await publishCustom(scores, 'Old', SPEC, Date.now());
  assert.equal((await rename(app, 'Old', 'New')).status, 503);
  assert.equal((await rename(app, 'Old', 'New')).status, 200);
  assert.deepEqual(await rows(app), [['New', 100]]);
  assert.equal(await scores.hGet('custom:published', 'New'), '1');
});

void test('a rename that moves scores counts against the limit on new names', async () => {
  const app = createWebApp(memoryStore(), memoryCounter(), { ...LIMITS, names: { max: 1, windowSeconds: 3600 } });
  await save(app, 'Maks', run(100, RUN));
  assert.equal((await rename(app, 'Maks', 'MAKS')).status, 429);
  assert.deepEqual(await rows(app), [['Maks', 100]]);
});

void test('a change of capitals keeps the name with its owner', async () => {
  const app = createWebApp(memoryStore(), memoryCounter());
  await save(app, 'Maks', run(100, RUN));
  assert.equal((await rename(app, 'Maks', 'MAKS')).status, 200);
  assert.deepEqual(await rows(app), [['MAKS', 100]]);
  assert.equal((await save(app, 'maks', run(90, OTHER_RUN), OTHER_KEY)).status, 409);
});

void test('two browsers taking the same new name at once: one gets it, the other hears it is taken', async () => {
  const app = createWebApp(memoryStore(), memoryCounter());
  const [a, b] = await Promise.all([save(app, 'Kim', run(100, RUN)), save(app, 'Kim', run(500, OTHER_RUN), OTHER_KEY)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.equal((await rows(app)).length, 1);
});

void test('a browser sending another player’s name without their key does not see their day as its own', async () => {
  const app = createWebApp(memoryStore(), memoryCounter());
  const day = dayOf(Date.now());
  assert.equal((await save(app, 'Sam', { ...run(100, RUN, dailyLevel(day)), day })).status, 200);
  const dailyAs = async (key: string) => {
    const res = await app.request('/api/daily', { headers: asPlayer('Sam', key) });
    const body: unknown = await res.json();
    assert.ok(isDailyResponse(body));
    return { streak: body.daily.streak, played: body.daily.played };
  };
  assert.deepEqual(await dailyAs(KEY), { streak: 1, played: true });
  assert.deepEqual(await dailyAs(OTHER_KEY), { streak: 0, played: false });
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

const asDraft = (id: string, updated: number) => ({ id, spec: SPEC, updated });

async function sync(app: App, name: string, body: unknown, key = KEY) {
  const res = await app.request('/api/custom/drafts', { method: 'POST', headers: asPlayer(name, key), body: JSON.stringify(body) });
  const json: unknown = await res.json();
  return { status: res.status, drafts: isCustomDraftsResponse(json) ? json.drafts.map((d) => d.id) : null, json };
}

void test('drafts sync through the web API under the browser’s name, and only reading claims no name', async () => {
  const store = memoryStore();
  const app = createWebApp(store, memoryCounter());
  // Reading with nothing to send, under a name nobody holds, finds nothing and claims nothing.
  assert.deepEqual((await sync(app, 'Maks', { drafts: [] })).drafts, []);
  assert.equal(await store.hGet('web:names', 'maks'), undefined);
  // Sending a draft saves it and claims the name, as a first score would.
  assert.deepEqual((await sync(app, 'Maks', { drafts: [asDraft('aaaa1111', 10)] })).drafts, ['aaaa1111']);
  assert.ok(await store.hGet('web:names', 'maks'));
  // Another browser with the same name but not its key gets nothing.
  assert.equal((await sync(app, 'Maks', { drafts: [] }, OTHER_KEY)).drafts?.length, 0);
  assert.equal((await sync(app, 'Maks', { drafts: [asDraft('bbbb2222', 20)] }, OTHER_KEY)).status, 409);
  // The owner reads them back on another device, deletes one, and the list says so.
  assert.deepEqual((await sync(app, 'Maks', { drafts: [] })).drafts, ['aaaa1111']);
  assert.deepEqual((await sync(app, 'Maks', { drafts: [], deleted: ['aaaa1111'] })).drafts, []);
  // A draft that can't be read is turned away whole.
  assert.equal((await sync(app, 'Maks', { drafts: [{ id: 'bad', spec: SPEC, updated: 1 }] })).status, 400);
  assert.equal((await sync(app, 'Maks', { drafts: 'all of them' })).status, 400);
  assert.equal((await sync(app, 'Maks', { drafts: [], deleted: ['../x'] })).status, 400);
});

void test('a player lists and deletes their own levels through the web API, and nobody else can', async () => {
  const store = memoryStore();
  const scores = balanceStore(store);
  const app = createWebApp(store, memoryCounter());
  await save(app, 'Maks', run(100, RUN));
  const built = await publishCustom(scores, 'Maks', SPEC, Date.now());
  assert.ok(built.ok);
  const mine = async (name: string, key = KEY) => {
    const body: unknown = await (await app.request('/api/custom/mine', { headers: asPlayer(name, key) })).json();
    assert.ok(isCustomMineResponse(body));
    return body.levels.map((l) => l.id);
  };
  assert.deepEqual(await mine('Maks'), [built.id]);
  assert.deepEqual(await mine('Maks', OTHER_KEY), [], 'the name without its key shows no levels');
  const remove = (key: string) => app.request(`/api/custom/${built.id}`, { method: 'DELETE', headers: asPlayer('Maks', key) });
  assert.equal((await remove(OTHER_KEY)).status, 403);
  const gone = await remove(KEY);
  assert.equal(gone.status, 200);
  assert.ok(isCustomDeletedResponse(await gone.json()));
  assert.deepEqual(await mine('Maks'), []);
  assert.deepEqual(await listCustom(scores), []);
  assert.equal((await remove(KEY)).status, 404);
});

void test('only the author renames their level through the web API, and a bad name is turned away', async () => {
  const store = memoryStore();
  const scores = balanceStore(store);
  const app = createWebApp(store, memoryCounter());
  await save(app, 'Maks', run(100, RUN));
  const built = await publishCustom(scores, 'Maks', SPEC, Date.now());
  assert.ok(built.ok);
  const rename = (name: unknown, key = KEY) =>
    app.request(`/api/custom/${built.id}/name`, { method: 'POST', headers: asPlayer('Maks', key), body: JSON.stringify({ name }) });
  assert.equal((await rename('Stolen', OTHER_KEY)).status, 403);
  assert.equal((await rename('www.example.com')).status, 400);
  assert.equal((await rename(7)).status, 400);
  const done = await rename('  Long   haul ');
  assert.equal(done.status, 200);
  const body: unknown = await done.json();
  assert.ok(isCustomRenamedResponse(body));
  assert.deepEqual([body.id, body.title], [built.id, 'Long haul']);
  assert.equal((await readCustom(scores, built.id))?.spec.name, 'Long haul');
  assert.equal((await app.request('/api/custom/nothere1/name', { method: 'POST', headers: asPlayer('Maks'), body: JSON.stringify({ name: 'X' }) })).status, 404);
});

void test('drafts and deletes with no store say the leaderboard is not set up', async () => {
  const app = createWebApp(null);
  const res = await app.request('/api/custom/drafts', { method: 'POST', headers: asPlayer('Maks'), body: JSON.stringify({ drafts: [] }) });
  assert.equal(res.status, 501);
  assert.equal((await app.request('/api/custom/abcdef12', { method: 'DELETE', headers: asPlayer('Maks') })).status, 501);
  assert.equal((await app.request('/api/custom/mine', { headers: asPlayer('Maks') })).status, 501);
});

void test('a level is published with a run that proves it can be done, and with no run only while PUBLISH_WITHOUT_PROOF is on', async () => {
  const store = memoryStore();
  const app = createWebApp(store, memoryCounter());
  const publish = (body: unknown) => app.request('/api/custom', { method: 'POST', headers: asPlayer('Maks'), body: JSON.stringify(body) });
  assert.equal((await publish({ spec: SPEC })).status, PUBLISH_WITHOUT_PROOF ? 200 : 400, 'a level with no run');
  assert.equal((await publish({ spec: SPEC, proof: { ...customRun, points: 10 } })).status, 400, 'a run that was sent has to prove the level');
  assert.equal((await publish({ spec: SPEC, proof: customRun })).status, 200);
  assert.equal((await listCustom(balanceStore(store))).length, PUBLISH_WITHOUT_PROOF ? 2 : 1);
});

void test('a new player publishes a finished five-piece level with no stops and no test drive, and the other checks still hold', { skip: !PUBLISH_WITHOUT_PROOF }, async () => {
  const store = memoryStore();
  const app = createWebApp(store, memoryCounter());
  const valley: CustomSpec = { v: 1, w: 300, h: 160, roof: false, glue: 0, cargo: [{ id: 'carton', count: 3 }, { id: 'medium', count: 2 }], animals: [], stops: [], road: ['bumps', 'hill', 'valley'] };
  const publish = (body: unknown, headers: Record<string, string> = asPlayer('Nova')) => app.request('/api/custom', { method: 'POST', headers, body: JSON.stringify(body) });
  const res = await publish({ spec: valley });
  assert.equal(res.status, 200);
  const body: unknown = await res.json();
  assert.ok(typeof body === 'object' && body !== null && 'type' in body && body.type === 'custom-published');
  const [level] = await listCustom(balanceStore(store));
  assert.equal(level?.author, 'Nova');
  assert.equal(level?.title, 'Valley run');
  assert.equal((await publish({ spec: { ...valley, cargo: [], animals: [] } })).status, 400, 'a level with no pieces is not a level');
  assert.equal((await publish({ spec: valley, of: 'nothere12' }, asPlayer('Nova'))).status, 200, 'changes to a level that is gone publish afresh');
  const unsigned = await publish({ spec: valley }, { 'Content-Type': 'application/json', 'X-Balance-Revision': BALANCE_REVISION });
  const asked: unknown = await unsigned.json();
  assert.ok(typeof asked === 'object' && asked !== null && 'need' in asked && asked.need === 'name', 'a browser with no name is asked for one');
  assert.equal((await publish({ spec: { ...valley, name: 'x'.repeat(20000) } })).status, 413, 'the size limit holds');
  assert.equal((await listCustom(balanceStore(store))).length, 2);
});

void test('publishing changes replaces the author’s own level, never anyone else’s', async () => {
  const store = memoryStore();
  const scores = balanceStore(store);
  const app = createWebApp(store, memoryCounter());
  const publish = async (name: string, key: string, body: unknown) => {
    const res = await app.request('/api/custom', { method: 'POST', headers: asPlayer(name, key), body: JSON.stringify(body) });
    const json: unknown = await res.json();
    return { status: res.status, id: typeof json === 'object' && json !== null && 'id' in json ? String(json.id) : '' };
  };
  const first = await publish('Maks', KEY, { spec: SPEC, proof: customRun });
  assert.equal(first.status, 200);
  const changed: CustomSpec = { ...SPEC, road: ['mountain', 'hill'] };
  const other = await publish('Dana', OTHER_KEY, { spec: changed, proof: customRun, of: first.id });
  assert.equal(other.status, 403);
  assert.deepEqual((await readCustom(scores, first.id))?.spec.road, SPEC.road);
  assert.equal((await publish('Maks', KEY, { spec: changed, proof: { ...customRun, points: 10 }, of: first.id })).status, 400, 'changes need proof too');
  assert.deepEqual(await publish('Maks', KEY, { spec: changed, proof: customRun, of: first.id }), { status: 200, id: first.id });
  assert.deepEqual((await readCustom(scores, first.id))?.spec.road, ['mountain', 'hill']);
  assert.equal((await listCustom(scores)).length, 1, 'no second copy');
  // Deleted in the meantime: the changes are published as a new level.
  await deleteCustom(scores, 'Maks', first.id);
  const again = await publish('Maks', KEY, { spec: changed, proof: customRun, of: first.id });
  assert.equal(again.status, 200);
  assert.equal((await listCustom(scores)).length, 1);
});
