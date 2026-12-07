import { CROCODILE_JAW_LENGTH, CROCODILE_MOUTH, ELEPHANT_NOSTRIL } from './animal-art.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { bindMatter, M, meta, type Body, type Brain, type Pair, type Vec } from './core.ts';
import { createJawLinks, drawnOverBitten, reactionPoint, recordAnimalImpact, updateAnimalReaction } from './animal-reactions.ts';
import { WOOL_BOUNCE, originalItemSettings } from '../../shared/items.ts';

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

function passenger(shape: string, x = 0, y = 0): Body {
  const b = bodies.rectangle(x, y, 100, 80);
  b.plugin = { color: '#999', animal: true, shape, visualScale: 1, packScale: 1, visualOffset: { x: 0, y: 0 } };
  body.setMass(b, 2);
  body.setInertia(b, Infinity);
  const brain: Brain = { state: 'look', until: 0, started: 0, cycle: 0, dir: 1, startled: 0, actionCount: 0, look: 0 };
  meta(b).brain = brain;
  updateAnimalReaction(b, brain, [b], 0);
  return b;
}

function cargo(x = 0, y = -50): Body {
  const b = bodies.rectangle(x, y, 20, 20);
  b.plugin = { color: '#aaa' };
  body.setMass(b, 0.3);
  return b;
}

function tick(b: Body, load: Body[], age: number): boolean {
  const q = meta(b).brain;
  assert.ok(q);
  return updateAnimalReaction(b, q, load, age);
}

function impact(b: Body, other: Body, point: Vec, speed = 3, age = 70, normal: Vec = { x: 0, y: 1 }): void {
  body.setVelocity(other, { x: normal.x * speed, y: normal.y * speed });
  recordAnimalImpact({
    bodyA: b, bodyB: other, isActive: true, isSensor: false,
    collision: { normal, depth: 1, supports: [point] },
    friction: 0.5, frictionStatic: 0.5, restitution: 0,
  } satisfies Pair, age);
}

await test('all five remain quiet indefinitely without their specific trigger', () => {
  for (const shape of ['sheep', 'tortoise', 'sloth', 'crocodile', 'elephant']) {
    const b = passenger(shape);
    const q = meta(b).brain;
    const initial = q?.state;
    for (let age = 1; age <= 1800; age++) tick(b, [b], age);
    assert.equal(q?.state, initial, shape);
    assert.equal(q?.actionCount, 0, shape);
    assert.equal(b.velocity.x, 0, shape);
    assert.equal(b.velocity.y, 0, shape);
  }
});

await test('gentle resting weight and side bumps do not wake the sloth or bounce the sheep', () => {
  for (const shape of ['sloth', 'sheep']) {
    const b = passenger(shape);
    const c = cargo();
    impact(b, c, { x: 0, y: -35 }, 0.2);
    tick(b, [b, c], 71);
    impact(b, c, { x: 48, y: 0 }, 4, 75, { x: 1, y: 0 });
    tick(b, [b, c], 76);
    assert.equal(meta(b).brain?.actionCount, 0);
  }
});

await test('sloth wakes from a falling piece, throws that culprit once, and sleeps again', () => {
  const b = passenger('sloth');
  const culprit = cargo();
  const innocent = cargo(-20, -55);
  impact(b, culprit, { x: 0, y: -35 });
  assert.equal(tick(b, [b, culprit, innocent], 71), true);
  assert.equal(meta(b).brain?.victim, culprit);
  tick(b, [b, culprit, innocent], 136);
  tick(b, [b, culprit, innocent], 164);
  assert.ok(culprit.velocity.x < 0);
  assert.ok(culprit.velocity.y < 0);
  assert.equal(innocent.velocity.y, 0);
  const velocity = { ...culprit.velocity };
  tick(b, [b, culprit, innocent], 165);
  assert.deepEqual(culprit.velocity, velocity);
  tick(b, [b, culprit, innocent], 201);
  assert.equal(meta(b).brain?.state, 'sleep');
});

await test('departed sloth culprit is never replaced with an innocent parcel', () => {
  const b = passenger('sloth');
  const culprit = cargo();
  const innocent = cargo(-10, -55);
  impact(b, culprit, { x: 0, y: -35 });
  tick(b, [b, culprit, innocent], 71);
  meta(culprit).lost = true;
  tick(b, [b, innocent], 136);
  tick(b, [b, innocent], 164);
  assert.equal(innocent.velocity.y, 0);
});

await test('sheep bounces a falling piece back up at once, squashes briefly, then restores its footprint and mass', () => {
  const b = passenger('sheep');
  const c = cargo();
  const height = b.bounds.max.y - b.bounds.min.y;
  const foot = b.bounds.max.y;
  impact(b, c, { x: 0, y: -35 });
  tick(b, [b, c], 71);
  assert.equal(c.velocity.y, -WOOL_BOUNCE, 'the bounce comes on the same step as the landing');
  tick(b, [b, c], 74);
  assert.ok(b.bounds.max.y - b.bounds.min.y < height);
  assert.ok(Math.abs(b.bounds.max.y - foot) < 0.001);
  assert.equal(b.mass, 2);
  tick(b, [b, c], 77);
  tick(b, [b, c], 95);
  assert.ok(Math.abs(b.bounds.max.y - b.bounds.min.y - height) < 0.001);
  assert.equal(b.inertia, Infinity);
  assert.equal(meta(b).brain?.state, 'look');
});

await test('wool bounce strength is adjustable, zero turns it off, and a second landing bounces again', () => {
  const b = passenger('sheep');
  const c = cargo();
  meta(b).tuning = { ...originalItemSettings('sheep'), woolBounce: 5 };
  impact(b, c, { x: 0, y: -35 });
  tick(b, [b, c], 71);
  assert.equal(c.velocity.y, -5);
  impact(b, c, { x: 0, y: -35 }, 3, 80);
  tick(b, [b, c], 80);
  assert.equal(c.velocity.y, -5, 'it lands again and is bounced again');
  const still = passenger('sheep');
  const d = cargo();
  meta(still).tuning = { ...originalItemSettings('sheep'), woolBounce: 0 };
  impact(still, d, { x: 0, y: -35 });
  tick(still, [still, d], 71);
  assert.equal(d.velocity.y, 3, 'zero leaves the piece to land');
});

await test('tortoise reacts to its head, lowers its shell, and slowly emerges', () => {
  const b = passenger('tortoise');
  const c = cargo(58, 10);
  impact(b, c, { x: 47, y: 10 }, 2, 70, { x: -1, y: 0 });
  tick(b, [b, c], 71);
  tick(b, [b, c], 83);
  assert.equal(meta(b).brain?.state, 'hide');
  assert.equal(meta(b).reactionScaleY, 0.76);
  tick(b, [b, c], 221);
  tick(b, [b, c], 266);
  assert.ok((meta(b).reactionScaleY ?? 0) > 0.76);
  tick(b, [b, c], 311);
  assert.equal(meta(b).reactionScaleY, 1);
  assert.equal(meta(b).brain?.state, 'look');
});

await test('tortoise back impacts leave its head out', () => {
  const b = passenger('tortoise');
  const c = cargo();
  impact(b, c, { x: 0, y: -35 }, 5);
  tick(b, [b, c], 71);
  assert.equal(meta(b).brain?.state, 'look');
});

await test('elephant ignores body cargo and a momentary nostril intrusion', () => {
  const b = passenger('elephant');
  const c = cargo(0, -50);
  for (let age = 60; age < 100; age++) tick(b, [b, c], age);
  assert.equal(meta(b).brain?.state, 'look');
  body.setPosition(c, reactionPoint(b, ELEPHANT_NOSTRIL.x, ELEPHANT_NOSTRIL.y));
  for (let age = 100; age < 110; age++) tick(b, [b, c], age);
  body.setPosition(c, { x: -100, y: -50 });
  for (let age = 110; age < 250; age++) tick(b, [b, c], age);
  assert.equal(meta(b).brain?.actionCount, 0);
});

await test('elephant visibly inhales before one directional sneeze', () => {
  const b = passenger('elephant');
  const c = cargo(ELEPHANT_NOSTRIL.x, ELEPHANT_NOSTRIL.y);
  const front = cargo(ELEPHANT_NOSTRIL.x + 40, ELEPHANT_NOSTRIL.y - 10);
  const behind = cargo(-100, 0);
  for (let age = 60; age <= 77; age++) tick(b, [b, c, front, behind], age);
  assert.equal(meta(b).brain?.state, 'inhale');
  assert.equal(front.velocity.x, 0);
  tick(b, [b, c, front, behind], 142);
  assert.equal(meta(b).brain?.state, 'sneeze');
  assert.ok(front.velocity.x > 0);
  assert.equal(behind.velocity.x, 0);
  const vx = front.velocity.x;
  tick(b, [b, c, front, behind], 143);
  assert.equal(front.velocity.x, vx);
});

await test('crocodile bites only mouth cargo and holds it with its joints, cleaned up on loss', () => {
  const b = passenger('crocodile');
  const c = cargo(0, -50);
  tick(b, [b, c], 70);
  assert.equal(meta(b).brain?.state, 'sleep');
  body.setPosition(c, reactionPoint(b, CROCODILE_MOUTH.x, CROCODILE_MOUTH.y));
  tick(b, [b, c], 71);
  assert.equal(meta(b).brain?.state, 'clamp');
  const joints: ReturnType<typeof M.Constraint.create>[] = [];
  const links = createJawLinks({
    add: (joint) => joints.push(joint),
    removeConstraint: (joint) => joints.splice(joints.indexOf(joint), 1),
  });
  links.sync([b, c]);
  links.sync([b, c]);
  assert.equal(joints.length, 2);
  for (const joint of joints) {
    assert.equal(joint.bodyA, b);
    assert.equal(joint.bodyB, c);
  }
  assert.deepEqual(c.velocity, { x: 0, y: 0 });
  meta(c).lost = true;
  links.sync([b, c]);
  assert.equal(joints.length, 0);
  tick(b, [b, c], 72);
  assert.equal(meta(b).brain?.state, 'sleep');
  links.clear();
});

/** A resting contact between the crocodile and a piece, as Matter reports it. */
function touching(b: Body, other: Body, point: Vec): Pair {
  return {
    bodyA: b, bodyB: other, isActive: true, isSensor: false,
    collision: { normal: { x: 0, y: 1 }, depth: 0.5, supports: [point] },
    friction: 0.5, frictionStatic: 0.5, restitution: 0,
  } satisfies Pair;
}

await test('crocodile bites a piece resting on its mouth, but not one lying on its back', () => {
  const b = passenger('crocodile');
  const c = cargo(0, -50);
  const q = meta(b).brain;
  assert.ok(q);
  const back = { x: CROCODILE_MOUTH.x - 2 * CROCODILE_JAW_LENGTH, y: CROCODILE_MOUTH.y };
  updateAnimalReaction(b, q, [b, c], 70, [touching(b, c, back)]);
  assert.equal(q.state, 'sleep', 'a piece far from the jaws is left alone');
  const onSnout = reactionPoint(b, CROCODILE_MOUTH.x + 4, CROCODILE_MOUTH.y - 10);
  updateAnimalReaction(b, q, [b, c], 71, [touching(c, b, onSnout)]);
  assert.equal(q.state, 'clamp');
  assert.equal(q.victim, c);
  assert.ok(q.reaction?.bitePoint && Math.abs(q.reaction.bitePoint.x - CROCODILE_MOUTH.x - 4) < 1e-6);
});

await test('crocodile bites a piece touching the far end of its jaw, as Matter reports the contact', () => {
  const b = passenger('crocodile');
  const c = cargo(0, -50);
  const q = meta(b).brain;
  assert.ok(q);
  // Matter 0.20 keeps two support slots and leaves the unused one null.
  const jawTip = reactionPoint(b, CROCODILE_MOUTH.x + CROCODILE_JAW_LENGTH * 0.9, CROCODILE_MOUTH.y);
  const contact = touching(b, c, jawTip);
  contact.collision = { ...contact.collision, supports: [jawTip, null], supportCount: 1 };
  assert.doesNotThrow(() => updateAnimalReaction(b, q, [b, c], 70, [contact]));
  assert.equal(q.state, 'clamp');
  assert.equal(q.victim, c);
  // It keeps hold for the rest of the ride.
  for (let age = 71; age < 400; age++) updateAnimalReaction(b, q, [b, c], age, []);
  assert.equal(q.state, 'clamp');
  assert.equal(q.victim, c);
});

await test('a bitten piece is held down: it cannot slide off or turn while the crocodile stays put', () => {
  const Engine = require(lib + 'core/Engine.js');
  const Composite = require(lib + 'body/Composite.js');
  const engine = Engine.create();
  engine.gravity.y = 0;
  const b = passenger('crocodile');
  body.setStatic(b, true);
  const at = reactionPoint(b, CROCODILE_MOUTH.x, CROCODILE_MOUTH.y - 10);
  const c = cargo(at.x, at.y - 10);
  Composite.add(engine.world, [b, c]);
  const q = meta(b).brain;
  assert.ok(q);
  updateAnimalReaction(b, q, [b, c], 70, [touching(c, b, at)]);
  const links = createJawLinks({
    add: (joint) => Composite.add(engine.world, joint),
    removeConstraint: (joint) => Composite.remove(engine.world, joint),
  });
  links.sync([b, c]);
  const start = { ...c.position };
  body.setVelocity(c, { x: 0, y: -6 });
  body.setAngularVelocity(c, 0.3);
  for (let step = 0; step < 60; step++) Engine.update(engine, 1000 / 60);
  assert.ok(Math.hypot(c.position.x - start.x, c.position.y - start.y) < 2, 'the piece must stay where it was bitten');
  assert.ok(Math.abs(c.angle) < 0.1, 'the bite must stop the piece turning');
  links.clear();
});

await test('reaction geometry includes scale, rotation, and compound drawing offsets', () => {
  const b = passenger('elephant', 300, 200);
  meta(b).visualScale = 2;
  meta(b).visualOffset = { x: 10, y: 20 };
  body.setAngle(b, Math.PI / 2);
  const p = reactionPoint(b, 75, 45);
  assert.ok(Math.abs(p.x - 230) < 0.001);
  assert.ok(Math.abs(p.y - 340) < 0.001);
});

await test('a moving held parcel physically drags the crocodile through the joint', () => {
  const Engine = require(lib + 'core/Engine.js');
  const Composite = require(lib + 'body/Composite.js');
  const engine = Engine.create();
  engine.gravity.y = 0;
  const b = passenger('crocodile');
  const c = cargo(CROCODILE_MOUTH.x, CROCODILE_MOUTH.y);
  Composite.add(engine.world, [b, c]);
  tick(b, [b, c], 70);
  const links = createJawLinks({
    add: (joint) => Composite.add(engine.world, joint),
    removeConstraint: (joint) => Composite.remove(engine.world, joint),
  });
  links.sync([b, c]);
  body.setVelocity(c, { x: 3, y: 0 });
  for (let step = 0; step < 40; step++) Engine.update(engine, 1000 / 60);
  assert.ok(b.position.x > 1, 'the crocodile must move with the load');
  assert.ok(Math.abs(c.position.x - b.position.x - CROCODILE_MOUTH.x) < 3, 'the jaws must keep their grip');
  links.clear();
  assert.equal(engine.world.constraints.length, 0);
});

await test('a biting crocodile is drawn just after the piece in its jaws, others keep their order', () => {
  const b = passenger('crocodile');
  const c = cargo(0, -50);
  const d = cargo(60, -50);
  const q = meta(b).brain;
  assert.ok(q);
  assert.deepEqual(drawnOverBitten([b, c, d]), [b, c, d], 'nothing bitten: the order is unchanged');
  q.state = 'clamp';
  q.victim = c;
  assert.deepEqual(drawnOverBitten([b, c, d]), [c, b, d]);
  assert.deepEqual(drawnOverBitten([c, d, b]), [c, d, b], 'already drawn after it');
});
