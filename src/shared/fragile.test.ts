import assert from 'node:assert/strict';
import { test } from 'node:test';
import { healthAfterFragileHit } from './fragile.ts';
import { ITEM_CATALOG, originalItemSettings } from './items.ts';
import { parseTeamBalance } from './team-balance.ts';

void test('only the Fragile tag allows impact damage, even with an old instant-break override', () => {
  for (const id of ['carton', 'medium', 'wardrobe', 'bench', 'barrel', 'statue', 'rabbit']) {
    const tuning = { ...originalItemSettings(id), invulnerable: false, shatterOnImpact: true, fragile: false };
    assert.equal(healthAfterFragileHit(100, 100000, tuning), 100, id);
    assert.equal(healthAfterFragileHit(100, 50, { ...tuning, fragile: true }) < 100, true, id);
  }
  const lamp = originalItemSettings('lamp');
  assert.equal(healthAfterFragileHit(100, 100, { ...lamp, invulnerable: true }), 100);
});

void test('every default fragile item survives two hits and breaks on the third', () => {
  for (const id of ITEM_CATALOG.keys()) {
    const tuning = originalItemSettings(id);
    if (!tuning.fragile) continue;
    assert.equal(tuning.hitsToBreak, 3, id);
    let health = tuning.maxHealth;
    for (let hit = 1; hit <= 3; hit++) {
      health = healthAfterFragileHit(health, 100000, { ...tuning, shatterOnImpact: true });
      assert.equal(health > 0, hit < 3, id);
    }
    assert.equal(health, 0, id);
  }
});

void test('tiny impacts spend no hits and a custom count survives rounding at any health scale', () => {
  const tuning = originalItemSettings('glass');
  for (const amount of [-1, 0, 0.01, 0.99, NaN, Infinity]) assert.equal(healthAfterFragileHit(100, amount, tuning), 100);
  for (const maxHealth of [1, 100, 10000]) for (const hitsToBreak of [2, 3, 7, 20]) {
    const custom = { ...tuning, maxHealth, hitsToBreak };
    let health = maxHealth;
    for (let hit = 1; hit <= hitsToBreak; hit++) {
      health = healthAfterFragileHit(health, 20, custom);
      assert.equal(health > 0, hit < hitsToBreak);
    }
    assert.equal(health, 0);
  }
});

void test('hit counts round-trip in team drafts and invalid counts are rejected', () => {
  const input = { version: 1, items: { carton: { fragile: true, hitsToBreak: 5 } }, levels: {}, glue: {} };
  assert.deepEqual(parseTeamBalance(JSON.parse(JSON.stringify(input))), input);
  for (const hitsToBreak of [0, 1, 2.5, 21, Infinity, '3']) {
    assert.throws(() => parseTeamBalance({ ...input, items: { carton: { hitsToBreak } } }));
  }
});
