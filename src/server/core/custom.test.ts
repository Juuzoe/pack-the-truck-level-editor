import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CustomSpec } from '../../shared/custom.ts';
import { memoryStore } from '../web/memory.ts';
import { MAX_PER_AUTHOR, isCustomId, listCustom, publishCustom, readCustom, recordCustomRun } from './custom.ts';

const SPEC: CustomSpec = {
  v: 1,
  w: 300,
  h: 160,
  roof: false,
  glue: 0,
  cargo: [{ id: 'parcel', count: 3 }, { id: 'carton', count: 4 }],
  animals: [],
  stops: [{ place: 'post', piece: 'parcel', after: 0 }],
  road: ['bumps', 'hill'],
};
const clean = { delivered: 7, broken: 0, lost: 0, missed: 0, points: 600, mission: true };
const wrecked = { delivered: 5, broken: 0, lost: 2, missed: 0, points: 300, mission: false };

void test('a published level is listed newest first and can be read back', async () => {
  const store = memoryStore();
  const first = await publishCustom(store, 'ann', SPEC, 1_000_000);
  const second = await publishCustom(store, 'bob', { ...SPEC, road: ['mountain', 'valley'] }, 2_000_000);
  assert.ok(first.ok && second.ok);
  assert.ok(isCustomId(first.id) && isCustomId(second.id) && first.id !== second.id);
  const list = await listCustom(store);
  assert.deepEqual(list.map((l) => [l.author, l.title, l.pieces, l.stops, l.plays, l.wrecks]), [
    ['bob', 'Post office run', 7, 1, 0, 0],
    ['ann', 'Post office run', 7, 1, 0, 0],
  ]);
  const read = await readCustom(store, first.id);
  assert.deepEqual(read?.spec, SPEC);
  assert.equal(read?.level.author, 'ann');
  assert.equal(await readCustom(store, 'nothere1'), null);
});

void test('other players’ runs count as plays and wrecks; the author’s own do not', async () => {
  const store = memoryStore();
  const made = await publishCustom(store, 'ann', SPEC, 1_000_000);
  assert.ok(made.ok);
  const own = await recordCustomRun(store, made.id, 'ann', clean, 1_000_000);
  assert.deepEqual(own, { rank: 1, players: 1, best: 600, plays: 0, wrecks: 0 });
  const bob = await recordCustomRun(store, made.id, 'bob', wrecked, 1_001_000);
  assert.deepEqual(bob, { rank: 2, players: 2, best: 300, plays: 1, wrecks: 1 });
  const cat = await recordCustomRun(store, made.id, 'cat', { ...clean, points: 700 }, 1_002_000);
  assert.deepEqual(cat, { rank: 1, players: 3, best: 700, plays: 2, wrecks: 1 });
  // A worse run keeps the player's best, and still counts as a play.
  const again = await recordCustomRun(store, made.id, 'cat', wrecked, 1_003_000);
  assert.deepEqual(again, { rank: 1, players: 3, best: 700, plays: 3, wrecks: 2 });
  assert.deepEqual((await listCustom(store)).map((l) => [l.plays, l.wrecks]), [[3, 2]]);
  assert.equal(await recordCustomRun(store, 'nothere1', 'bob', clean, 1), null);
});

void test('one player can publish only so many levels', async () => {
  const store = memoryStore();
  for (let i = 0; i < MAX_PER_AUTHOR; i++) assert.equal((await publishCustom(store, 'ann', SPEC, 1_000_000 + i * 1000, () => i / 100)).ok, true);
  const over = await publishCustom(store, 'ann', SPEC, 9_000_000);
  assert.equal(over.ok, false);
  assert.equal((await publishCustom(store, 'bob', SPEC, 9_000_000)).ok, true);
});
