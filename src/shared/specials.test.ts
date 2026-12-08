import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ITEM_CATALOG, originalItemSettings as defaultItemSettings } from './items.ts';
import { ORIGINAL_JOBS as JOBS, piecesOf, totalPieces } from './levels.ts';
import { isReplay } from './replay.ts';
import { DEFAULT_GRIP, ICE_FRICTION, gravityPull, parseGripSettings } from './specials.ts';

void test('no delivery carries an optional bonus piece: every piece in the truck counts', () => {
  for (const job of JOBS) {
    assert.equal(piecesOf(job).reduce((n, d) => n + d.limit, 0), totalPieces(job), job.name);
    // Glue is a tool the player picks, never a piece of the load.
    assert.ok(!piecesOf(job).some(d => d.shape === 'glue'), job.name);
  }
  assert.ok(![...ITEM_CATALOG.keys()].some(id => id.startsWith('bonus_')));
});

void test('special behaviours and testing values are defined', () => {
  assert.equal(defaultItemSettings('ice').friction, ICE_FRICTION);
  assert.ok(defaultItemSettings('ice').friction < defaultItemSettings('oil').friction);
  assert.equal(defaultItemSettings('glass').shatterOnImpact, false);
  assert.equal(defaultItemSettings('statue').anchored, false);
  assert.equal(defaultItemSettings('gravityorb').pullRadius, 145);
});

void test('the gravity field is weak, directional and finite, without pulling distant cargo', () => {
  const pull = gravityPull(30, -40, 145, 0.00012);
  assert.ok(pull.x > 0 && pull.y < 0);
  assert.ok(Math.hypot(pull.x, pull.y) < 0.00012);
  assert.deepEqual(gravityPull(0, 0, 145, 0.00012), { x: 0, y: 0 });
  assert.deepEqual(gravityPull(200, 0, 145, 0.00012), { x: 0, y: 0 });
  assert.deepEqual(gravityPull(30, 0, 0, 0.00012), { x: 0, y: 0 });
  assert.deepEqual(gravityPull(30, 0, 145, 0), { x: 0, y: 0 });
  assert.deepEqual(gravityPull(Number.NaN, 0, 145, 0.00012), { x: 0, y: 0 });
});

void test('gel testing values are bounded and cannot corrupt contact physics', () => {
  assert.deepEqual(parseGripSettings(null), DEFAULT_GRIP);
  assert.deepEqual(parseGripSettings({ applications: 99, friction: -5, staticFriction: Infinity, radius: 0 }), { applications: 10, friction: 0, staticFriction: DEFAULT_GRIP.staticFriction, radius: 5 });
  assert.deepEqual(parseGripSettings({ applications: 2.8, friction: 2, radius: 50 }), { applications: 2, friction: 2, staticFriction: DEFAULT_GRIP.staticFriction, radius: 50 });
});

void test('replays preserve valid grip coatings and reject unsafe indices and floor positions', () => {
  const replay = { v: 1, level: 0, step: 3, pieces: ['carton'], frames: [[0, 0, 0, 0, 0, 10, 20, 0, 1]] };
  assert.equal(isReplay({ ...replay, grip: { pieces: [0], floor: [25.5] } }), true);
  assert.equal(isReplay({ ...replay, grip: { pieces: [], floor: Array(20).fill(2500) } }), true, 'large custom beds and extra glue patches are supported');
  for (const grip of [{ pieces: [1], floor: [] }, { pieces: [0], floor: [NaN] }, { pieces: [], floor: [-2] }, { pieces: [], floor: [Infinity] }]) assert.equal(isReplay({ ...replay, grip }), false);
});

void test('default black hole pull is one quarter of the previous strength', () => {
  {
    const settings = defaultItemSettings('gravityorb');
    const pull = gravityPull(60, 0, settings.pullRadius, settings.pullStrength);
    const previous = gravityPull(60, 0, settings.pullRadius, 0.00012);
    assert.ok(Math.abs(pull.x - previous.x * 0.25) < 1e-12);
    assert.equal(pull.y, 0);
    assert.deepEqual(gravityPull(200, 0, settings.pullRadius, settings.pullStrength), { x: 0, y: 0 });
  }
});

void test('statues stay compact and heavy while remaining movable', () => {
  for (const job of JOBS) for (const d of piecesOf(job).filter(d => d.shape === 'statue')) {
    const settings = defaultItemSettings(d.id);
    assert.equal(settings.weight, 12);
    assert.equal(settings.anchored, false);
    assert.ok(d.scale <= 0.58);
    assert.ok(settings.weight > defaultItemSettings('carton').weight * 10);
  }
});
