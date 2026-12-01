import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { mock, test, type TestContext } from 'node:test';
import { isCustomListResponse, isCustomMineResponse } from '../../shared/api.ts';
import type { CustomSpec } from '../../shared/custom.ts';
import { BALANCE_REVISION } from '../../shared/team-balance.ts';
import { deleteCustom, listCustom, publishCustom, recordCustomRun } from '../core/custom.ts';
import { firstSend } from '../core/run-once.ts';
import type { Store } from '../core/store.ts';
import { createWebApp } from './app.ts';
import { memoryCounter } from './limit.ts';
import { memoryStore } from './memory.ts';
import { tursoDatabase, tursoFromEnv } from './turso.ts';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * Turso's HTTP API on a real SQLite file, a connection for each call as Turso has, in place of
 * the network. `calls` counts them, and `meddle` runs before each one.
 */
function sqliteServer(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'turso-'));
  const file = join(dir, 'db.sqlite');
  const server = { file, calls: 0, meddle: (): void => {}, lastToken: '' };

  const run = (db: DatabaseSync, raw: unknown) => {
    assert.ok(isRecord(raw) && typeof raw.sql === 'string');
    const args = list(raw.args).map((a): SQLInputValue => {
      assert.ok(isRecord(a) && (a.type === 'text' ? typeof a.value === 'string' : a.type === 'float' && typeof a.value === 'number'));
      return typeof a.value === 'string' ? a.value : Number(a.value);
    });
    const prepared = db.prepare(raw.sql);
    prepared.setReadBigInts(true);
    const rows = prepared.all(...args).map((row) =>
      Object.values(row).map((v) => (v === null ? { type: 'null' } : typeof v === 'bigint' ? { type: 'integer', value: String(v) } : typeof v === 'number' ? { type: 'float', value: v } : { type: 'text', value: String(v) }))
    );
    return { cols: [], rows, affected_row_count: Number(db.prepare('SELECT changes() AS n').get()?.n), last_insert_rowid: null };
  };
  const problem = (e: unknown) => ({ message: e instanceof Error ? e.message : String(e), code: isRecord(e) && e.errcode === 5 ? 'SQLITE_BUSY' : 'SQLITE_ERROR' });

  const answer = (db: DatabaseSync, request: unknown) => {
    assert.ok(isRecord(request));
    if (request.type === 'close') return { type: 'ok', response: { type: 'close' } };
    if (request.type === 'execute') {
      try {
        return { type: 'ok', response: { type: 'execute', result: run(db, request.stmt) } };
      } catch (e) {
        return { type: 'error', error: problem(e) };
      }
    }
    assert.ok(request.type === 'batch' && isRecord(request.batch));
    const results: unknown[] = [];
    const errors: unknown[] = [];
    const holds = (c: unknown): boolean => {
      if (!isRecord(c)) return true;
      if (c.type === 'not') return !holds(c.cond);
      assert.equal(c.type, 'ok');
      return !!results[Number(c.step)];
    };
    for (const step of list(request.batch.steps)) {
      assert.ok(isRecord(step));
      let done: unknown = null;
      let error: unknown = null;
      if (holds(step.condition)) {
        try {
          done = run(db, step.stmt);
        } catch (e) {
          error = problem(e);
        }
      }
      results.push(done);
      errors.push(error);
    }
    return { type: 'ok', response: { type: 'batch', result: { step_results: results, step_errors: errors } } };
  };

  mock.method(globalThis, 'fetch', async (url: unknown, init?: RequestInit) => {
    assert.equal(url, 'https://game.example.turso.io/v2/pipeline');
    server.calls += 1;
    server.meddle();
    server.lastToken = new Headers(init?.headers).get('Authorization') ?? '';
    if (server.lastToken !== 'Bearer secret') return new Response(JSON.stringify({ error: 'no' }), { status: 401 });
    const body: unknown = JSON.parse(String(init?.body));
    assert.ok(isRecord(body));
    const db = new DatabaseSync(file, { timeout: 0 });
    try {
      return new Response(JSON.stringify({ baton: null, base_url: null, results: list(body.requests).map((r) => answer(db, r)) }));
    } finally {
      db.close();
    }
  });
  t.after(() => {
    mock.restoreAll();
    rmSync(dir, { recursive: true, force: true });
  });
  return server;
}

const open = (now?: () => number) => tursoDatabase('libsql://game.example.turso.io', 'secret', now);

/** Every command of a store, on names that need care. Returns everything it answered. */
async function exercise(s: Store): Promise<unknown[]> {
  const out: unknown[] = [];
  const note = async (p: Promise<unknown>) => void out.push(await p);
  for (const [m, score] of [['ann', 10], ['bob', 30.5], ['Cleo', 30.5], ["o'neil", -4], ['ñandú', 30.5], ['zed', 1.7e15 + 0.25]] as const) await s.zAdd('board', m, score);
  await s.zAdd('board', 'ann', 12);
  await s.zAdd('other', 'ann', 99);
  for (const m of ['ann', 'bob', 'Cleo', "o'neil", 'ñandú', 'zed', 'nobody']) {
    await note(s.zScore('board', m));
    await note(s.zRank('board', m));
  }
  for (const n of [0, 1, 3, 100]) await note(s.zTop('board', n));
  await note(s.zCard('board'));
  await note(s.zCard('none'));
  await s.zRem('board', 'bob');
  await s.zRem('board', 'bob');
  await note(s.zTop('board', 100));
  await note(s.zRank('none', 'ann'));
  await s.hSet('h', { a: '1', b: 'two; DROP TABLE scores', 'c d': '{"x":"é"}', '': 'empty name' });
  await s.hSet('h', { a: '01', e: '' });
  await s.hSet('h', {});
  await note(s.hGet('h', 'a'));
  await note(s.hGet('h', 'e'));
  await note(s.hGet('h', 'missing'));
  await note(s.hMGet('h', ['b', 'missing', 'a', 'a', '']));
  await note(s.hMGet('h', []));
  await note(s.hMGet('none', ['a', 'b']));
  await note(s.hSetNX('h', 'a', '2'));
  await note(s.hSetNX('h', 'new', '2'));
  await note(s.hSetNX('h', 'new', '3'));
  await s.hIncrBy('h', 'n', 1);
  await s.hIncrBy('h', 'n', 41);
  await s.hIncrBy('h', 'n', -2);
  await s.hIncrBy('h', 'a', 5);
  await s.hDel('h', ['b', 'missing']);
  await s.hDel('h', []);
  await note(s.hGetAll('h').then((all) => Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1))));
  await note(s.hGetAll('none'));
  return out;
}

void test('Turso answers every command as the memory store does', async (t) => {
  sqliteServer(t);
  assert.deepEqual(await exercise(open().store), await exercise(memoryStore()));
});

void test('the rows are still there for the next copy of the server, and its tables are made once', async (t) => {
  const server = sqliteServer(t);
  await open().store.hSet('h', { a: '1' });
  server.calls = 0;
  const { store } = open();
  assert.equal(await store.hGet('h', 'a'), '1');
  assert.equal(server.calls, 2);
  await Promise.all([store.hGet('h', 'a'), store.hGet('h', 'a')]);
  assert.equal(server.calls, 4);
});

void test('a key that ends reads as empty, starts again empty, and leaves no rows behind', async (t) => {
  const server = sqliteServer(t);
  let at = 1_000_000;
  const { store } = open(() => at);
  await store.zAdd('day', 'ann', 1);
  await store.hSet('seen', { a: '1' });
  await store.expire('day', 60);
  await store.expire('seen', 60);
  // A key that isn't there has nothing to end, so it isn't ended when it does come.
  await store.expire('later', 10);
  await store.zAdd('later', 'ann', 5);
  at += 59_999;
  assert.equal(await store.zCard('day'), 1);
  await store.zAdd('day', 'bob', 2);
  at += 1;
  assert.deepEqual([await store.zCard('day'), await store.zTop('day', 5), await store.zScore('day', 'ann'), await store.zRank('day', 'ann')], [0, [], undefined, undefined]);
  assert.deepEqual([await store.hGet('seen', 'a'), await store.hMGet('seen', ['a']), await store.hGetAll('seen')], [undefined, [null], {}]);
  await store.zAdd('day', 'cleo', 3);
  assert.deepEqual(await store.zTop('day', 5), [{ member: 'cleo', score: 3 }]);
  assert.equal(await store.zCard('later'), 1);
  const db = new DatabaseSync(server.file);
  assert.deepEqual([db.prepare('SELECT COUNT(*) AS n FROM fields').get()?.n, db.prepare('SELECT COUNT(*) AS n FROM expiry').get()?.n], [0, 0]);
  db.close();
});

void test('the counter counts hits in a window and starts again after it', async (t) => {
  sqliteServer(t);
  let at = 0;
  const { counter } = open(() => at);
  assert.deepEqual(await counter('a', 60), { count: 1, retryAfter: 60 });
  at = 20_000;
  assert.deepEqual(await counter('a', 60), { count: 2, retryAfter: 40 });
  assert.equal((await counter('b', 60)).count, 1);
  at = 60_000;
  assert.deepEqual(await counter('a', 60), { count: 1, retryAfter: 60 });
});

void test('a locked database is tried again, and a write that failed left nothing behind', async (t) => {
  const server = sqliteServer(t);
  const { store } = open();
  await store.hSet('h', { n: '1' });
  const lock = new DatabaseSync(server.file);
  lock.exec('BEGIN IMMEDIATE');
  let seen = 0;
  server.meddle = () => {
    if (++seen === 2) lock.exec('ROLLBACK');
  };
  await store.hIncrBy('h', 'n', 1);
  assert.equal(await store.hGet('h', 'n'), '2');
  // Locked for good: it gives up, and the increment did not happen.
  server.meddle = () => {};
  lock.exec('BEGIN IMMEDIATE');
  await assert.rejects(store.hIncrBy('h', 'n', 1), /Turso failed/);
  lock.exec('ROLLBACK');
  lock.close();
  assert.equal(await store.hGet('h', 'n'), '2');
});

void test('a write whose answer was lost is not sent again, because it may have happened', async (t) => {
  const server = sqliteServer(t);
  const { store } = open();
  await store.hSet('h', { n: '1' });
  server.calls = 0;
  const real = globalThis.fetch;
  globalThis.fetch = async (...args) => {
    await real(...args);
    throw new Error('The connection was lost.');
  };
  await assert.rejects(store.hIncrBy('h', 'n', 1), /The connection was lost/);
  globalThis.fetch = real;
  assert.equal(server.calls, 1);
  assert.equal(await store.hGet('h', 'n'), '2');
});

void test('a refused token and a broken answer fail the call, and the next call works', async (t) => {
  sqliteServer(t);
  await assert.rejects(tursoDatabase('libsql://game.example.turso.io', 'wrong').store.hGet('h', 'a'), /Turso failed: HTTP 401/);
  const real = globalThis.fetch;
  const { store } = open();
  globalThis.fetch = async () => new Response('<html>', { status: 200 });
  await assert.rejects(store.hGet('h', 'a'), /Turso failed/);
  globalThis.fetch = real;
  assert.equal(await store.hGet('h', 'a'), undefined);
});

void test('only a project with both variables has a Turso database', () => {
  assert.equal(tursoFromEnv({}), null);
  assert.equal(tursoFromEnv({ TURSO_DATABASE_URL: 'libsql://a.turso.io' }), null);
  assert.ok(tursoFromEnv({ TURSO_DATABASE_URL: 'libsql://a.turso.io', TURSO_AUTH_TOKEN: 'x' }));
});

const SPEC: CustomSpec = { v: 1, w: 300, h: 160, roof: false, glue: 0, cargo: [{ id: 'carton', count: 3 }, { id: 'medium', count: 2 }], animals: [], stops: [], road: ['flat', 'flat'] };
const RUN = { delivered: 5, broken: 0, lost: 0, missed: 0, points: 600, mission: true };

void test('a level published by one player is listed, played and deleted on Turso', async (t) => {
  sqliteServer(t);
  const { store } = open();
  const published = await publishCustom(store, 'Maks', SPEC, 1000);
  assert.ok(published.ok);
  await recordCustomRun(store, published.id, 'Ann', { ...RUN, delivered: 4, lost: 1, points: 500 }, 2000);
  assert.deepEqual((await listCustom(store)).map((l) => [l.id, l.author, l.pieces, l.plays, l.wrecks]), [[published.id, 'Maks', 5, 1, 1]]);
  assert.equal((await deleteCustom(store, 'Ann', published.id)).ok, false);
  assert.equal((await deleteCustom(store, 'Maks', published.id)).ok, true);
  assert.deepEqual(await listCustom(store), []);
});

void test('a run marked on Turso by two requests at once counts once', async (t) => {
  sqliteServer(t);
  const { store } = open();
  const firsts = await Promise.all([firstSend(store, 'run-1'), firstSend(store, 'run-1')]);
  assert.deepEqual(firsts.sort(), [false, true]);
});

void test('through the web API on Turso, one browser publishes and another one sees it', async (t) => {
  sqliteServer(t);
  const as = (name: string, key: string) => ({ 'Content-Type': 'application/json', 'X-Balance-Revision': BALANCE_REVISION, 'X-Player-Name': name, 'X-Player-Key': key });
  const author = as('Maks', '3f2b8c1e-6a4d-4c3e-9b1a-2d5e7f8a9b0c');
  const app = createWebApp(open().store, memoryCounter());
  assert.equal((await app.request('/api/custom', { method: 'POST', headers: author, body: JSON.stringify({ spec: SPEC, proof: RUN }) })).status, 200);
  // Another copy of the server, with nothing in its memory.
  const other = createWebApp(open().store, memoryCounter());
  const listed: unknown = await (await other.request('/api/custom', { headers: as('Ann', '5d1c8f3a-2b7e-4f90-a6c4-8e3b1d7f2a90') })).json();
  assert.ok(isCustomListResponse(listed));
  assert.deepEqual(listed.levels.map((l) => [l.author, l.pieces]), [['Maks', 5]]);
  const mine: unknown = await (await other.request('/api/custom/mine', { headers: author })).json();
  assert.ok(isCustomMineResponse(mine));
  assert.equal(mine.levels.length, 1);
});
