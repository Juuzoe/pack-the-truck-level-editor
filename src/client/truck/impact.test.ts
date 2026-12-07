import { breaksOnHit } from '../../shared/fragile.ts';
import { originalItemSettings, type ItemSettings } from '../../shared/items.ts';
import { ORIGINAL_PHYSICS, cargoAcceleration, collisionDamage } from '../../shared/physics.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { bindMatter, clearContactRule, M, setContactRule, type Body } from './core.ts';
import { createImpactTracker, impactMassFactor, impactSpeed } from './impact.ts';

const require = createRequire(import.meta.url);
// Resolve the installed package first: Phaser restricts public package subpaths.
let phaserRoot = dirname(require.resolve('phaser'));
while (!existsSync(join(phaserRoot, 'package.json'))) phaserRoot = dirname(phaserRoot);
const lib = join(phaserRoot, 'src/physics/matter-js/lib/');
const body: typeof M.Body = require(lib + 'body/Body.js');
const bodies: typeof M.Bodies = require(lib + 'factory/Bodies.js');
const vector: typeof M.Vector = require(lib + 'geometry/Vector.js');
const query: typeof M.Query = require(lib + 'collision/Query.js');
const constraint: typeof M.Constraint = require(lib + 'constraint/Constraint.js');
bindMatter({ matter: {
  body, bodies, vector, query, constraint,
  bounds: require(lib + 'geometry/Bounds.js'),
  collision: require(lib + 'collision/Collision.js'),
  pair: require(lib + 'collision/Pair.js'),
  pairs: require(lib + 'collision/Pairs.js'),
} } as unknown as Parameters<typeof bindMatter>[0]);


const Engine = require(lib + 'core/Engine.js');
const Composite = require(lib + 'body/Composite.js');

function rig(load: Body[], tuning?: ItemSettings) {
  const engine = Engine.create({ positionIterations: 10, velocityIterations: 8 });
  Composite.add(engine.world, load);
  const tracker = createImpactTracker<Body>();
  // A meter for each body that starts at 100. Without tuning it drops by every hit's amount, to
  // measure the impacts; with a piece's tuning it drops to 0 when the piece breaks.
  const meter = new Map(load.map((b) => [b, 100]));
  let age = 0;
  let peak = 0;
  const rule: Parameters<typeof setContactRule>[0] = (pair, a, b, collision) => {
    if (pair.isSensor) return;
    const speed = impactSpeed(a, b, collision);
    peak = Math.max(peak, speed);
    const amount = collisionDamage(speed, 3.5, 9, ORIGINAL_PHYSICS);
    tracker.record(a.id + ':' + b.id, a, b, speed, a.isStatic ? 0 : amount, b.isStatic ? 0 : amount);
  };
  setContactRule(rule);
  return {
    step(count = 1) {
      for (let i = 0; i < count; i++) {
        Engine.update(engine, 1000 / 60);
        for (const [b, amount] of tracker.flush(++age, !!tuning)) {
          const before = meter.get(b) ?? 100;
          meter.set(b, tuning ? (breaksOnHit(amount, tuning) ? 0 : before) : before - amount);
        }
      }
    },
    meter: (b: Body) => meter.get(b) ?? 100,
    peak: () => peak,
    activePairs: () => engine.pairs.list.filter((pair: { isActive: boolean }) => pair.isActive).length,
    close: () => clearContactRule(rule),
  };
}

await test('resting stacks survive a long ride without passive damage', () => {
  const floor = bodies.rectangle(0, 100, 600, 20, { isStatic: true });
  const bottom = bodies.rectangle(0, 80, 20, 20);
  const top = bodies.rectangle(0, 60, 20, 20);
  const r = rig([floor, bottom, top]);
  try {
    r.step(1800);
    assert.equal(r.meter(bottom), 100);
    assert.equal(r.meter(top), 100);
  } finally { r.close(); }
});

await test('fast sideways sliding is not an impact with the floor', () => {
  const floor = bodies.rectangle(0, 100, 10000, 20, { isStatic: true, friction: 0 });
  const box = bodies.rectangle(0, 80, 20, 20, { friction: 0, frictionAir: 0 });
  const r = rig([floor, box]);
  try {
    body.setVelocity(box, { x: 12, y: 0 });
    r.step(60);
    assert.ok(box.position.x > 500);
    assert.equal(r.meter(box), 100);
  } finally { r.close(); }
});

await test('a falling object is measured before the solver removes its incoming speed', () => {
  const floor = bodies.rectangle(0, 100, 600, 20, { isStatic: true });
  const box = bodies.rectangle(0, 50, 20, 20, { restitution: 0, frictionAir: 0 });
  const r = rig([floor, box]);
  try {
    body.setVelocity(box, { x: 0, y: 10 });
    r.step(8);
    assert.ok(r.peak() > 9);
    assert.ok(r.meter(box) > 50 && r.meter(box) < 90, 'a visible hard hit should register as one measured impact');
    const landed = r.meter(box);
    r.step(120);
    assert.equal(r.meter(box), landed);
  } finally { r.close(); }
});

await test('a hard strike is detected even when the bodies already have an active pair', () => {
  const floor = bodies.rectangle(0, 100, 600, 20, { isStatic: true });
  const box = bodies.rectangle(0, 80, 20, 20, { frictionAir: 0 });
  const r = rig([floor, box]);
  try {
    r.step(20);
    assert.equal(r.meter(box), 100);
    assert.ok(r.activePairs() > 0, 'the strike must happen inside an ongoing contact');
    body.setVelocity(box, { x: 0, y: 7 });
    r.step();
    assert.ok(r.meter(box) < 100);
  } finally { r.close(); }
});

await test('rotating corners count, separating surfaces and shared motion do not', () => {
  const a = bodies.rectangle(0, 0, 20, 20, { frictionAir: 0 });
  const b = bodies.rectangle(0, 30, 100, 20, { isStatic: true });
  const collision = { normal: { x: 0, y: -1 }, depth: 1, supports: [{ x: 20, y: 10 }] };
  body.setAngularVelocity(a, 0.3);
  assert.equal(impactSpeed(a, b, collision), 6);
  assert.equal(impactSpeed(a, b, collision, 2), 3);
  body.setAngularVelocity(a, 0);
  body.setVelocity(a, { x: 0, y: -10 });
  assert.equal(impactSpeed(a, b, collision), 0);
  body.setStatic(b, false);
  body.setVelocity(a, { x: 12, y: 8 });
  body.setVelocity(b, { x: 12, y: 8 });
  assert.equal(impactSpeed(a, b, collision), 0);
});

await test('compound contacts and contact order cannot multiply or hide a hit', () => {
  const tracker = createImpactTracker<string>();
  tracker.record('a:b', 'a', 'b', 1, 0, 0);
  tracker.record('a:b', 'a', 'b', 9, 50, 40);
  tracker.record('a:b', 'a', 'b', 8, 40, 30);
  tracker.record('a:c', 'a', 'c', 7, 30, 20);
  assert.deepEqual([...tracker.flush(1)], [['a', 50], ['b', 40], ['c', 20]]);
  tracker.record('a:b', 'a', 'b', 8, 40, 30);
  assert.equal(tracker.flush(2).get('a'), 0);
  tracker.record('a:b', 'a', 'b', 11, 70, 60);
  assert.equal(tracker.flush(3).get('a'), 20);
  tracker.record('a:b', 'a', 'b', 0.3, 0, 0);
  tracker.flush(4);
  tracker.record('a:b', 'a', 'b', 9, 50, 40);
  assert.equal(tracker.flush(5).get('a'), 50);
  tracker.flush(6);
  tracker.record('a:b', 'a', 'b', 9, 50, 40);
  assert.equal(tracker.flush(7).get('a'), 50);
});

await test('sensors cannot hurt cargo', () => {
  const sensor = bodies.rectangle(0, 100, 600, 20, { isStatic: true, isSensor: true });
  const box = bodies.rectangle(0, 50, 20, 20);
  const r = rig([sensor, box]);
  try {
    body.setVelocity(box, { x: 0, y: 10 });
    r.step(15);
    assert.equal(r.meter(box), 100);
  } finally { r.close(); }
});

await test('mass response preserves heavy cargo without treating the floor as twice an impact', () => {
  assert.equal(impactMassFactor(1, Infinity, true), 1);
  assert.equal(impactMassFactor(1, 1, false), 1);
  assert.ok(impactMassFactor(12, 0.2, false) < 0.04);
  assert.ok(impactMassFactor(0.2, 12, false) > 1.9);
});

await test('small real taps stay harmless through repeated settle and strike cycles', () => {
  const floor = bodies.rectangle(0, 100, 600, 20, { isStatic: true });
  const box = bodies.rectangle(0, 80, 20, 20, { frictionAir: 0 });
  const r = rig([floor, box]);
  try {
    for (let tap = 0; tap < 20; tap++) {
      r.step(20);
      body.setVelocity(box, { x: 0, y: 4.5 });
      r.step();
    }
    assert.equal(r.meter(box), 100);
    body.setVelocity(box, { x: 0, y: 11 });
    r.step();
    assert.ok(r.meter(box) < 100);
  } finally { r.close(); }
});

await test('the stronger road response produces a visibly higher jump in the Matter solver', () => {
  function jump(strength: number): number {
    const floor = bodies.rectangle(0, 100, 600, 20, { isStatic: true });
    const box = bodies.rectangle(0, 80, 20, 20, { frictionAir: 0 });
    const r = rig([floor, box]);
    try {
      r.step(30);
      const start = box.position.y;
      let top = start;
      for (let step = 0; step < 100; step++) {
        const a = cargoAcceleration(0, step < 2 ? 0.8 : 0, 0, 0, 0, 0, { ...ORIGINAL_PHYSICS, jumpStrength: strength });
        body.applyForce(box, box.position, { x: 0, y: box.mass * a.y / (1000 / 60) ** 2 });
        r.step();
        top = Math.min(top, box.position.y);
      }
      return start - top;
    } finally { r.close(); }
  }
  const old = jump(1), stronger = jump(ORIGINAL_PHYSICS.jumpStrength);
  assert.ok(stronger > old * 2 && stronger > 15, JSON.stringify({ old, stronger }));
});

await test('fragile cargo shrugs off small taps and breaks on its first hard landing in the real solver', () => {
  const floor = bodies.rectangle(0, 100, 600, 20, { isStatic: true });
  const box = bodies.rectangle(0, 80, 20, 20, { frictionAir: 0, restitution: 0 });
  const tuning = originalItemSettings('glass');
  const r = rig([floor, box], tuning);
  try {
    for (let tap = 0; tap < 5; tap++) {
      r.step(30);
      body.setVelocity(box, { x: 0, y: 4.5 });
      r.step();
    }
    assert.equal(r.meter(box), 100);
    r.step(30);
    body.setVelocity(box, { x: 0, y: 11 });
    r.step();
    assert.equal(r.meter(box), 0);
  } finally { r.close(); }
});

await test('untagged cargo never breaks under repeated real hard strikes', () => {
  const floor = bodies.rectangle(0, 100, 600, 20, { isStatic: true });
  const box = bodies.rectangle(0, 80, 20, 20, { frictionAir: 0 });
  const r = rig([floor, box], originalItemSettings('carton'));
  try {
    for (let hit = 0; hit < 10; hit++) {
      r.step(30);
      body.setVelocity(box, { x: 0, y: 11 });
      r.step();
    }
    assert.equal(r.meter(box), 100);
  } finally { r.close(); }
});

await test('discrete hits merge a rising contact peak and rearm after settling', () => {
  const tracker = createImpactTracker<string>();
  tracker.record('a:b', 'a', 'b', 8, 20, 0);
  tracker.record('a:b', 'a', 'b', 9, 30, 0);
  assert.equal(tracker.flush(1, true).get('a'), 30);
  tracker.record('a:b', 'a', 'b', 11, 80, 0);
  assert.equal(tracker.flush(2, true).get('a'), 0);
  tracker.record('a:b', 'a', 'b', 0.3, 0, 0);
  tracker.flush(3, true);
  tracker.record('a:b', 'a', 'b', 8, 20, 0);
  assert.equal(tracker.flush(4, true).get('a'), 20);
  tracker.flush(5, true);
  tracker.record('a:b', 'a', 'b', 8, 20, 0);
  assert.equal(tracker.flush(6, true).get('a'), 20);
});

await test('a gradual threshold crossing still spends one discrete hit', () => {
  const tracker = createImpactTracker<string>();
  tracker.record('a:b', 'a', 'b', 5, 0.9, 0);
  assert.ok((tracker.flush(1, true).get('a') ?? 0) < 1);
  tracker.record('a:b', 'a', 'b', 6, 1.1, 0);
  assert.equal(tracker.flush(2, true).get('a'), 1.1);
  tracker.record('a:b', 'a', 'b', 7, 5, 0);
  assert.equal(tracker.flush(3, true).get('a'), 0);
});
