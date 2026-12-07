import assert from 'node:assert/strict';
import { test } from 'node:test';
import { breaksOnHit, canBreak } from './fragile.ts';
import { ITEM_CATALOG, originalItemSettings } from './items.ts';
import { parseTeamBalance } from './team-balance.ts';

void test('only the Fragile tag lets a piece break, even with an old instant-break override', () => {
  for (const id of ['carton', 'medium', 'wardrobe', 'bench', 'barrel', 'statue', 'tortoise']) {
    const tuning = { ...originalItemSettings(id), invulnerable: false, shatterOnImpact: true, fragile: false };
    assert.equal(breaksOnHit(100000, tuning), false, id);
    assert.equal(breaksOnHit(50, { ...tuning, fragile: true }), true, id);
  }
  const lamp = originalItemSettings('lamp');
  assert.equal(breaksOnHit(100, { ...lamp, invulnerable: true }), false);
});

void test('every default fragile item breaks on its first hard hit', () => {
  for (const id of ITEM_CATALOG.keys()) {
    const tuning = originalItemSettings(id);
    if (!tuning.fragile) continue;
    assert.equal(breaksOnHit(1, tuning, ITEM_CATALOG.get(id)?.shape), true, id);
  }
});

void test('animals can never break', () => {
  for (const [id, d] of ITEM_CATALOG) {
    const tuning = originalItemSettings(id);
    if (!tuning.invulnerable) continue;
    assert.equal(canBreak(tuning, d.shape), false, id);
  }
  assert.equal(canBreak(originalItemSettings('tortoise'), 'tortoise'), false);
});

void test('ice melts away on a hard hit without the Fragile tag', () => {
  const [id, d] = [...ITEM_CATALOG].find(([, item]) => item.shape === 'ice') ?? [];
  assert.ok(id && d);
  const tuning = originalItemSettings(id);
  assert.equal(tuning.fragile, false);
  assert.equal(breaksOnHit(1, tuning, d.shape), true);
  assert.equal(breaksOnHit(0.5, tuning, d.shape), false);
  assert.equal(breaksOnHit(1, { ...tuning, invulnerable: true }, d.shape), false);
});

void test('tiny or broken impacts break nothing', () => {
  const tuning = originalItemSettings('glass');
  for (const amount of [-1, 0, 0.01, 0.99, NaN, Infinity]) assert.equal(breaksOnHit(amount, tuning), false);
});

void test('team drafts keep the break speed and drop the old health settings', () => {
  const input = { version: 1, items: { carton: { fragile: true, safeImpact: 6 } }, levels: {}, glue: {} };
  assert.deepEqual(parseTeamBalance(JSON.parse(JSON.stringify(input))), input);
  const old = { ...input, items: { carton: { fragile: true, safeImpact: 6, hitsToBreak: 5, maxHealth: 100, resistance: 1, impactDamage: 9, explosionDamage: 45 } } };
  assert.deepEqual(parseTeamBalance(old), input);
  for (const safeImpact of [-1, 51, Infinity, '3']) {
    assert.throws(() => parseTeamBalance({ ...input, items: { carton: { safeImpact } } }));
  }
});
