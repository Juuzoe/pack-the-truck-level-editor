import assert from 'node:assert/strict';
import { test } from 'node:test';
import { customLevel, customRequired, type CustomDraft, type CustomSpec } from '../../shared/custom.ts';
import { memoryStore } from '../web/memory.ts';
import { MAX_PER_AUTHOR, deleteCustom, isCustomId, listCustom, listMine, moveCustom, publishCustom, readCustom, recordCustomRun, renameCustom, syncDrafts, updateCustom } from './custom.ts';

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

void test('every run by another player counts, not every player, and so does every run with three stars', async () => {
  const store = memoryStore();
  const made = await publishCustom(store, 'ann', SPEC, 1_000_000);
  assert.ok(made.ok);
  const { job } = customLevel(SPEC);
  const full = { ...clean, points: customRequired(job), stars: 3 };
  // The author's own run counts for nothing.
  await recordCustomRun(store, made.id, 'ann', full, 1_000_000);
  // Bob drives it three times: twice with three stars, once with two.
  await recordCustomRun(store, made.id, 'bob', full, 1_001_000);
  await recordCustomRun(store, made.id, 'bob', full, 1_002_000);
  await recordCustomRun(store, made.id, 'bob', { ...full, stars: 2 }, 1_003_000);
  // Three stars claimed on a poor score don't count, and an older game's run is judged by its score.
  await recordCustomRun(store, made.id, 'cat', { ...clean, points: 10, stars: 3 }, 1_004_000);
  const { stars: _stars, ...older } = full;
  await recordCustomRun(store, made.id, 'cat', older, 1_005_000);
  const read = await readCustom(store, made.id);
  assert.deepEqual([read?.level.plays, read?.level.threes], [5, 3]);
  assert.deepEqual((await listCustom(store)).map((l) => l.threes), [3]);
  assert.deepEqual((await listMine(store, 'ann')).map((l) => l.threes), [3]);
  // Changes to the level start the count again.
  assert.deepEqual(await updateCustom(store, 'ann', made.id, { ...SPEC, road: ['mountain', 'hill'] }), { ok: true });
  assert.equal((await readCustom(store, made.id))?.level.threes, 0);
});

void test('one player can publish only so many levels', async () => {
  const store = memoryStore();
  for (let i = 0; i < MAX_PER_AUTHOR; i++) assert.equal((await publishCustom(store, 'ann', SPEC, 1_000_000 + i * 1000, () => i / 100)).ok, true);
  const over = await publishCustom(store, 'ann', SPEC, 9_000_000);
  assert.equal(over.ok, false);
  assert.equal((await publishCustom(store, 'bob', SPEC, 9_000_000)).ok, true);
});

const draft = (id: string, updated: number, spec: CustomSpec = SPEC): CustomDraft => ({ id, spec, updated });
const ids = (drafts: CustomDraft[]) => drafts.map((d) => [d.id, d.updated]);

void test('drafts sync to their newest copies, and a deleted draft does not come back from another device', async () => {
  const store = memoryStore();
  // The phone sends two drafts.
  assert.deepEqual(ids(await syncDrafts(store, 'ann', [draft('aaaa1111', 10), draft('bbbb2222', 20)], [], 100)), [['bbbb2222', 20], ['aaaa1111', 10]]);
  // The computer has an older copy of a and a newer one of b, and a draft of its own.
  const both = await syncDrafts(store, 'ann', [draft('aaaa1111', 5), draft('bbbb2222', 25), draft('cccc3333', 15)], [], 200);
  assert.deepEqual(ids(both), [['bbbb2222', 25], ['cccc3333', 15], ['aaaa1111', 10]]);
  // The phone deletes c; the computer, which still has it, sends it again.
  assert.deepEqual(ids(await syncDrafts(store, 'ann', [], ['cccc3333'], 300)), [['bbbb2222', 25], ['aaaa1111', 10]]);
  assert.deepEqual(ids(await syncDrafts(store, 'ann', [draft('cccc3333', 15)], [], 400)), [['bbbb2222', 25], ['aaaa1111', 10]]);
  // Another player's drafts are their own.
  assert.deepEqual(await syncDrafts(store, 'bob', [], [], 500), []);
});

void test('a player sees the levels they published, newest first, even ones from before the list existed', async () => {
  const store = memoryStore();
  const old = await publishCustom(store, 'ann', SPEC, 1_000_000);
  const theirs = await publishCustom(store, 'bob', SPEC, 2_000_000);
  const fresh = await publishCustom(store, 'ann', { ...SPEC, road: ['mountain', 'valley'] }, 3_000_000);
  assert.ok(old.ok && theirs.ok && fresh.ok);
  assert.deepEqual((await listMine(store, 'ann')).map((l) => l.id), [fresh.id, old.id]);
  // A level published before authors had lists of their own is only in the recent list.
  await store.zRem('custom:mine:ann', old.id);
  assert.deepEqual((await listMine(store, 'ann')).map((l) => l.id), [fresh.id, old.id]);
  assert.deepEqual((await listMine(store, 'bob')).map((l) => l.author), ['bob']);
  assert.deepEqual(await listMine(store, 'cat'), []);
});

void test('only the author can delete a level, and deleting one frees a place to publish', async () => {
  const store = memoryStore();
  const made: string[] = [];
  for (let i = 0; i < MAX_PER_AUTHOR; i++) {
    const published = await publishCustom(store, 'ann', SPEC, 1_000_000 + i * 1000, () => i / 100);
    assert.ok(published.ok);
    made.push(published.id);
  }
  const first = made[0] ?? '';
  assert.equal((await publishCustom(store, 'ann', SPEC, 9_000_000)).ok, false);
  assert.deepEqual(await deleteCustom(store, 'bob', first), { ok: false, status: 403, error: 'Only the player who built a level can delete it.' });
  assert.deepEqual(await deleteCustom(store, 'ann', first), { ok: true });
  assert.equal(await readCustom(store, first), null);
  assert.equal((await listCustom(store)).some((l) => l.id === first), false);
  assert.equal((await listMine(store, 'ann')).length, MAX_PER_AUTHOR - 1);
  assert.equal(await recordCustomRun(store, first, 'bob', clean, 9_500_000), null, 'a run of a deleted level is not saved');
  assert.deepEqual(await deleteCustom(store, 'ann', first), { ok: false, status: 404, error: 'That player level is gone.' });
  assert.equal((await publishCustom(store, 'ann', SPEC, 9_900_000)).ok, true);
});

void test('a new name takes its drafts and its list of levels along', async () => {
  const store = memoryStore();
  await syncDrafts(store, 'Old', [draft('aaaa1111', 10)], ['zzzz9999'], 100);
  await syncDrafts(store, 'New', [draft('bbbb2222', 20)], [], 100);
  const built = await publishCustom(store, 'Old', SPEC, 1_000_000);
  assert.ok(built.ok);
  await moveCustom(store, 'Old', 'New');
  assert.deepEqual(ids(await syncDrafts(store, 'New', [], [], 200)), [['bbbb2222', 20], ['aaaa1111', 10]]);
  assert.deepEqual(await syncDrafts(store, 'Old', [], [], 200), []);
  // The deleted draft stays deleted under the new name.
  assert.deepEqual(ids(await syncDrafts(store, 'New', [draft('zzzz9999', 30)], [], 300)), [['bbbb2222', 20], ['aaaa1111', 10]]);
  assert.deepEqual((await listMine(store, 'New')).map((l) => l.id), [built.id]);
  assert.deepEqual(await listMine(store, 'Old'), []);
});

void test('an author can replace a published level, and its board and counts start again', async () => {
  const store = memoryStore();
  const first = await publishCustom(store, 'ann', SPEC, 1_000_000);
  const second = await publishCustom(store, 'ann', SPEC, 2_000_000);
  assert.ok(first.ok && second.ok);
  await recordCustomRun(store, first.id, 'bob', wrecked, 1_500_000);
  await recordCustomRun(store, second.id, 'bob', clean, 2_500_000);
  const changed: CustomSpec = { ...SPEC, road: ['mountain', 'hill'], balance: [{ id: 'carton', size: 100, weight: 200, strength: 100 }] };

  assert.deepEqual(await updateCustom(store, 'bob', first.id, changed), { ok: false, status: 403, error: 'Only the player who built a level can change it.' });
  assert.deepEqual((await readCustom(store, first.id))?.spec, SPEC, 'someone else changed nothing');
  assert.equal((await updateCustom(store, 'ann', 'nothere1', changed)).ok, false);

  assert.deepEqual(await updateCustom(store, 'ann', first.id, changed), { ok: true });
  const read = await readCustom(store, first.id);
  assert.deepEqual(read?.spec, changed);
  assert.deepEqual([read?.level.plays, read?.level.wrecks], [0, 0]);
  // The old scores are gone, so the next run is the first on the board.
  assert.deepEqual(await recordCustomRun(store, first.id, 'cat', wrecked, 3_000_000), { rank: 1, players: 1, best: 300, plays: 1, wrecks: 1 });
  // It keeps its id and place, still counts once, and the other level is untouched.
  assert.deepEqual((await listMine(store, 'ann')).map((l) => l.id), [second.id, first.id]);
  assert.deepEqual((await listCustom(store)).map((l) => [l.id, l.plays]), [[second.id, 1], [first.id, 1]]);
});

void test('an author can rename a published level, and its board and counts stay', async () => {
  const store = memoryStore();
  const made = await publishCustom(store, 'ann', SPEC, 1_000_000);
  assert.ok(made.ok);
  await recordCustomRun(store, made.id, 'bob', wrecked, 1_500_000);

  assert.deepEqual(await renameCustom(store, 'bob', made.id, 'Stolen'), { ok: false, status: 403, error: 'Only the player who built a level can rename it.' });
  assert.equal((await renameCustom(store, 'ann', 'nothere1', 'Lost')).ok, false);
  assert.deepEqual((await readCustom(store, made.id))?.spec, SPEC, 'someone else renamed nothing');

  assert.deepEqual(await renameCustom(store, 'ann', made.id, 'Bumpy post'), { ok: true });
  const read = await readCustom(store, made.id);
  assert.deepEqual(read?.spec, { ...SPEC, name: 'Bumpy post' });
  assert.deepEqual([read?.level.title, read?.level.plays, read?.level.wrecks], ['Bumpy post', 1, 1]);
  // Bob's run is still on the board, so Cat's better one comes first of two.
  assert.deepEqual(await recordCustomRun(store, made.id, 'cat', clean, 2_000_000), { rank: 1, players: 2, best: 600, plays: 2, wrecks: 1 });

  // An empty name takes the name away again.
  assert.deepEqual(await renameCustom(store, 'ann', made.id, ''), { ok: true });
  assert.deepEqual((await readCustom(store, made.id))?.spec, SPEC);
  assert.equal((await listMine(store, 'ann'))[0]?.title, 'Post office run');
});

void test('a draft that changes a published level keeps that on the server', async () => {
  const store = memoryStore();
  const draft: CustomDraft = { id: 'abcdefgh', spec: SPEC, updated: 5, of: 'abc123' };
  await syncDrafts(store, 'ann', [draft], [], 10);
  assert.deepEqual(await syncDrafts(store, 'ann', [], [], 20), [draft]);
});
