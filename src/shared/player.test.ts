import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleOf, isLeaderboard, needsName } from './api.ts';
import { NAME_MAX, cleanName, isPlayerKey } from './player.ts';

void test('web names are trimmed and their spaces collapsed', () => {
  assert.deepEqual(cleanName('  Maks   G  '), { ok: true, name: 'Maks G' });
  assert.deepEqual(cleanName('Ólafur_2.0'), { ok: true, name: 'Ólafur_2.0' });
});

void test('web names that are too short, too long or oddly written are refused', () => {
  assert.equal(cleanName('M').ok, false);
  assert.equal(cleanName('x'.repeat(NAME_MAX + 1)).ok, false);
  assert.equal(cleanName('u/spez').ok, false);
  assert.equal(cleanName('-dash first').ok, false);
  assert.equal(cleanName('<b>hi</b>').ok, false);
});

void test('clean names pass the word filters', () => {
  for (const name of ['Maks', 'Class Act', 'Title Town', 'Scunthorpe', 'Sussex Pete', 'Pass_9']) {
    assert.equal(cleanName(name).ok, true, name);
  }
});

void test('names with a blocked word are refused', () => {
  assert.equal(cleanName('shithead').ok, false);
  assert.equal(cleanName('SHIT').ok, false);
  assert.equal(cleanName('Big Ass').ok, false);
});

void test('disguised blocked words are refused', () => {
  for (const name of ['sh1t', 'FuCk_me', 'f.u.c.k', 'fuuuck', 'b!tch', '$hit', 'n4zi', 'a55 man']) {
    assert.equal(cleanName(name).ok, false, name);
  }
});

void test('reserved names are refused in any case or disguise', () => {
  for (const name of ['admin', 'Admin', 'MODERATOR', 'System', 'adm1n', 'sys_tem', 'Reddit']) {
    assert.equal(cleanName(name).ok, false, name);
  }
  assert.equal(cleanName('Admiral').ok, true);
});

void test('player keys must be UUIDs', () => {
  assert.equal(isPlayerKey('3f2b8c1e-6a4d-4c3e-9b1a-2d5e7f8a9b0c'), true);
  assert.equal(isPlayerKey('not-a-key'), false);
});

void test('only Reddit usernames get the u/ prefix', () => {
  assert.equal(handleOf('spez', undefined), 'u/spez');
  assert.equal(handleOf('spez', 'web'), 'spez');
});

void test('web boards and name requests pass the guards', () => {
  const board = { level: 0, total: 8, players: 0, entries: [], you: null };
  assert.equal(isLeaderboard({ ...board, site: 'web' }), true);
  assert.equal(isLeaderboard({ ...board, site: 'mars' }), false);
  assert.equal(needsName({ status: 'error', message: 'Pick a name.', need: 'name' }), true);
  assert.equal(needsName({ status: 'error', message: 'Down.' }), false);
});
