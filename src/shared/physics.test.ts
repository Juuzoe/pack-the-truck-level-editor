import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ORIGINAL_PHYSICS, bedAcceleration, roadVelocity, cargoAcceleration, collisionDamage, edgeMotion, edgeWeight, parsePhysicsPatch } from './physics.ts';
import { parseTeamBalance, balanceFingerprint } from './team-balance.ts';

void test('small hits do no damage, threshold crossings are gentle and big impacts still matter', () => {
  for (const speed of [0, 1, 3.5, 4.9, 5]) assert.equal(collisionDamage(speed, 3.5, 9, ORIGINAL_PHYSICS), 0);
  assert.ok(collisionDamage(5.1, 3.5, 9, ORIGINAL_PHYSICS) < 0.1);
  const medium = collisionDamage(7, 3.5, 9, ORIGINAL_PHYSICS);
  const hard = collisionDamage(12, 3.5, 9, ORIGINAL_PHYSICS);
  assert.ok(medium > 0 && hard > medium * 3);
  assert.ok(hard < (12 - 3.5) * 9 * 0.5);
  assert.equal(collisionDamage(100, 3.5, 9, { ...ORIGINAL_PHYSICS, damageScale: 0 }), 0);
});
void test('motion and damage can be tuned independently and old road response is recoverable', () => {
  const old = { ...ORIGINAL_PHYSICS, motionStrength: 1, jumpStrength: 1 };
  assert.deepEqual(cargoAcceleration(0.1, -1, 0, 0, 0, 0, old), { x: -0.1, y: 1 });
  const lively = cargoAcceleration(0.1, -1, 0, 0, 0, 0, ORIGINAL_PHYSICS);
  assert.ok(lively.x < -0.1 && lively.y > 2);
  assert.equal(collisionDamage(10, 3.5, 9, old), collisionDamage(10, 3.5, 9, ORIGINAL_PHYSICS));
});
void test('edge forgiveness is smooth, scale independent and cannot rescue fallen cargo', () => {
  const box = (x: number, y = 50, scale = 1) => ({ min: { x: x * scale, y: y * scale }, max: { x: (x + 20) * scale, y: (y + 20) * scale } });
  assert.equal(edgeWeight(box(60), 0, 100, 1, 55), 0);
  const near = edgeWeight(box(5), 0, 100, 1, 55);
  assert.ok(near > 0.9 && near <= 1);
  assert.equal(near, edgeWeight(box(5, 50, 2), 0, 200, 2, 55));
  assert.ok(Math.abs(edgeWeight(box(54.9), 0, 100, 1, 55) - edgeWeight(box(55), 0, 100, 1, 55)) < 0.001);
  assert.equal(edgeWeight(box(-21), 0, 100, 1, 55), 0);
  assert.equal(edgeWeight(box(0, 101), 0, 100, 1, 55), 0);
  assert.ok(edgeWeight(box(-19), 0, 100, 1, 55) < 0.05);
  const eased = edgeMotion(-4, 0.1, near, ORIGINAL_PHYSICS.edgeAssist);
  assert.ok(eased.x > -4 && eased.x < 0 && eased.spin < 0.1);
  assert.deepEqual(edgeMotion(4, 0, near, ORIGINAL_PHYSICS.edgeAssist), { x: 4, spin: 0 });
  assert.deepEqual(edgeMotion(-4, 0.1, near, 0), { x: -4, spin: 0.1 });
  const disabled = cargoAcceleration(1, -1, 0, 0, 0, 0, { ...ORIGINAL_PHYSICS, motionStrength: 0, jumpStrength: 0 }, 1);
  assert.equal(Math.abs(disabled.x) + Math.abs(disabled.y), 0);
  const edge = cargoAcceleration(1, -1, 0, 0, 0, 0, ORIGINAL_PHYSICS, 1);
  const middle = cargoAcceleration(1, -1, 0, 0, 0, 0, ORIGINAL_PHYSICS);
  assert.ok(Math.abs(edge.x) < Math.abs(middle.x) && edge.y < middle.y && edge.y > 1);
});
void test('physics settings round-trip with team drafts, while old drafts remain valid', () => {
  const old = { version: 1, items: {}, levels: {}, glue: {} };
  assert.deepEqual(parseTeamBalance(old), old);
  const next = { ...old, physics: { ...ORIGINAL_PHYSICS } };
  assert.deepEqual(parseTeamBalance(JSON.parse(JSON.stringify(next))), next);
  assert.notEqual(balanceFingerprint(old), balanceFingerprint(next));
  for (const value of [null, [], { typo: 1 }, { jumpStrength: NaN }, { damageScale: -1 }, { edgeAssist: 1 }, { edgeZone: Infinity }]) {
    assert.throws(() => parsePhysicsPatch(value));
    assert.throws(() => parseTeamBalance({ ...old, physics: value }));
  }
});

void test('accelerating or braking along a straight hill does not create a vertical kick', () => {
  for (const angle of [-0.5, -0.25, 0, 0.25, 0.5]) {
    for (const along of [-0.15, -0.0672, 0, 0.0672, 0.15]) {
      const local = bedAcceleration(along * Math.cos(angle), along * Math.sin(angle), angle);
      assert.ok(Math.abs(local.x - along) < 1e-12);
      assert.ok(Math.abs(local.y) < 1e-12);
      const force = cargoAcceleration(local.x, local.y, 0, 0, 0, 0, ORIGINAL_PHYSICS);
      assert.ok(Math.abs(force.y) < 1e-12, 'a pedal must not manufacture lift on a straight slope');
      assert.ok(Math.abs(force.x + along * ORIGINAL_PHYSICS.motionStrength) < 1e-12);
    }
  }
});

void test('road-frame forces survive a round trip through either bed tilt', () => {
  for (const angle of [-0.5, 0, 0.5]) {
    const local = bedAcceleration(0.08, -0.3, angle);
    assert.ok(Math.abs(local.x * Math.cos(angle) - local.y * Math.sin(angle) - 0.08) < 1e-12);
    assert.ok(Math.abs(local.x * Math.sin(angle) + local.y * Math.cos(angle) + 0.3) < 1e-12);
  }
});

void test('moving cargo includes the rotating frame forces, with either pitch direction', () => {
  const physics = { ...ORIGINAL_PHYSICS, motionStrength: 1, jumpStrength: 1 };
  for (const omega of [-0.012, 0, 0.012]) {
    const still = cargoAcceleration(0, 0, 0.001, omega, -80, -45, physics);
    const moving = cargoAcceleration(0, 0, 0.001, omega, -80, -45, physics, 0, -3, 2);
    // Compare with the independent rotating-frame identity: -2 omega cross velocity.
    assert.ok(Math.abs(moving.x - still.x - 4 * omega) < 1e-12);
    assert.ok(Math.abs(moving.y - still.y - 6 * omega) < 1e-12);
  }
});

void test('leaving the truck preserves translation, corner velocity and relative motion', () => {
  for (const angle of [-0.4, 0, 0.4]) {
    const rx = -120, ry = -60, omega = 0.012;
    const velocity = roadVelocity(-2, 1, rx, ry, angle, omega, 7.68, -1.5);
    // Differentiate world position to check momentum without reusing the velocity formula.
    const dt = 1e-5;
    const position = (t: number) => ({
      x: 7.68 * t + (rx - 2 * t) * Math.cos(angle + omega * t) - (ry + t) * Math.sin(angle + omega * t),
      y: -1.5 * t + (rx - 2 * t) * Math.sin(angle + omega * t) + (ry + t) * Math.cos(angle + omega * t),
    });
    const before = position(-dt), after = position(dt);
    assert.ok(Math.abs((after.x - before.x) / (2 * dt) - velocity.x) < 1e-8);
    assert.ok(Math.abs((after.y - before.y) / (2 * dt) - velocity.y) < 1e-8);
  }
  assert.deepEqual(roadVelocity(-2, 1, -120, -60, 0, 0, 4.8, 0), { x: 2.8, y: 1 });
});
