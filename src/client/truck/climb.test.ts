import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { JOBS } from '../../shared/levels.ts';
import { CLIMB_GRADE, SLOW_CLIMB_SPEED, climbGrade, climbing, createClimbStrain, shudderVelocity } from './climb.ts';
import { createDrive } from './drive.ts';
import { PACE, createRoad, routeAt, speedAt, type Throttle } from './road.ts';

const LEVEL = JOBS.findIndex((j) => j.name === 'Melting point');
const JOB = JOBS[LEVEL]!;
const ROUTE = routeAt(LEVEL);

// The Matter engine the game runs on, as Phaser ships it.
type Vec = { x: number; y: number };
type Body = { position: Vec; velocity: Vec; mass: number; angularVelocity: number; frictionStatic: number };
type World = { world: unknown; gravity: { x: number; y: number; scale: number } };
const load = createRequire(import.meta.url);
const lib = join(dirname(load.resolve('phaser/package.json')), 'src/physics/matter-js/lib');
const Engine: { create: () => World; update: (engine: World, delta: number) => void } = load(join(lib, 'core/Engine.js'));
const Composite: { add: (world: unknown, bodies: Body[]) => void } = load(join(lib, 'body/Composite.js'));
const Bodies: { rectangle: (x: number, y: number, w: number, h: number, options: object) => Body } = load(join(lib, 'factory/Bodies.js'));
const MatterBody: {
  setVelocity: (body: Body, velocity: Vec) => void;
  applyForce: (body: Body, at: Vec, force: Vec) => void;
} = load(join(lib, 'body/Body.js'));

/**
 * Drives Melting point's real road from the depot gate to just past the first hill's summit,
 * with a suitcase on a grip mat by the open back and no ice at all. The truck moves and the
 * bed feels it as in delivery.ts: tilted gravity and the truck's own accelerations.
 */
function firstHill(want: Throttle, strains: boolean) {
  const road = createRoad({ level: LEVEL, f: 1, ox: 0, left: -145, right: 145, cw: JOB.w });
  const drive = createDrive({ route: ROUTE, f: 1, cabFront: 255, light: null, stops: [], stopStates: [], pedals: { faster: 60, slower: 60 } });
  const strain = createClimbStrain(ROUTE);
  const engine = Engine.create();
  const floor = Bodies.rectangle(0, 9, 294, 18, { isStatic: true, friction: 0.12 });
  const front = Bodies.rectangle(150, -75, 10, 150, { isStatic: true, friction: 0.2 });
  const mat = Bodies.rectangle(-75, -2, 140, 4, { isStatic: true, friction: 1 });
  mat.frictionStatic = 1.2;
  const suitcase = Bodies.rectangle(-95, -20, 44, 30, { friction: 0.55 });
  suitcase.frictionStatic = 0.8;
  Composite.add(engine.world, [floor, front, mat, suitcase]);
  for (let i = 0; i < 60; i++) Engine.update(engine, 1000 / 60);
  const startX = suitcase.position.x;

  let travel = 0;
  let speed = 0;
  let truckVy = 0;
  let airborne = false;
  let pose = road.roadPose(0);
  let previousY = pose.y;
  let previousDY = 0;
  let previousAngle = pose.angle;
  let previousOmega = 0;
  let shudders = 0;
  let slowestClimb = Infinity;
  let fell = false;
  let flew = false;
  for (let age = 1; travel < 1300 && age < 3000; age++) {
    const next = drive.next(age, travel, speed, want);
    const ax = next - speed;
    speed = next;
    travel += speed;
    const desired = road.roadPose(travel);
    const pitch = pose.angle + (airborne ? previousOmega * 0.98 : Math.max(-0.012, Math.min(0.012, (desired.angle - pose.angle) * 0.22)));
    const support = road.roadPose(travel, pitch);
    const nextY = pose.y + truckVy + 0.5 * 0.278;
    airborne = nextY < support.y - 0.15;
    if (airborne) {
      truckVy += 0.278;
      pose = { ...support, y: nextY };
      flew = true;
    } else {
      truckVy = support.y - pose.y;
      pose = support;
    }
    engine.gravity.x = Math.sin(pose.angle);
    engine.gravity.y = Math.cos(pose.angle);
    const dy = pose.y - previousY;
    const acc = Math.max(-1.3, Math.min(0.8, dy - previousDY));
    previousY = pose.y;
    previousDY = dy;
    const omega = pose.angle - previousAngle;
    const alpha = omega - previousOmega;
    previousAngle = pose.angle;
    previousOmega = omega;
    const { x: rx, y: ry } = suitcase.position;
    MatterBody.applyForce(suitcase, suitcase.position, {
      x: (-suitcase.mass * (ax - alpha * ry - omega * omega * rx)) / (1000 / 60) ** 2,
      y: (-suitcase.mass * (acc + alpha * rx - omega * omega * ry)) / (1000 / 60) ** 2,
    });
    if (climbing(ROUTE, travel)) slowestClimb = Math.min(slowestClimb, speed);
    if (strain(travel, speed)) {
      shudders++;
      if (strains) MatterBody.setVelocity(suitcase, shudderVelocity(suitcase.velocity, 1));
    }
    Engine.update(engine, 1000 / 60);
    if (suitcase.position.x < -167 || suitcase.position.y > 65) {
      fell = true;
      break;
    }
  }
  return { fell, flew, shudders, slowestClimb, slid: startX - suitcase.position.x, travel };
}

void test('only the speed level has slow climbs that spill', () => {
  assert.deepEqual(JOBS.filter((j) => j.slowClimbSpills).map((j) => j.name), ['Melting point']);
});

void test('the threshold sits between Slower and cruising speed, well clear of cruising', () => {
  assert.ok(speedAt(0, LEVEL) * PACE.slower < SLOW_CLIMB_SPEED - 1);
  assert.ok(speedAt(0, LEVEL) > SLOW_CLIMB_SPEED + 1);
});

void test('slow climbing shakes the load off the first hill, with no ice aboard', () => {
  const slow = firstHill(-1, true);
  assert.ok(slow.slowestClimb < SLOW_CLIMB_SPEED);
  assert.ok(slow.shudders > 0 && slow.fell, JSON.stringify(slow));
  // The same slow drive without the shudder keeps the suitcase: the strain is what spills it.
  const without = firstHill(-1, false);
  assert.ok(!without.fell && without.travel >= 1300, JSON.stringify(without));
});

void test('cruising climbs and crests the same hill with no spill of either kind', () => {
  const cruise = firstHill(0, true);
  assert.ok(cruise.slowestClimb > SLOW_CLIMB_SPEED + 1, JSON.stringify(cruise));
  assert.equal(cruise.shudders, 0);
  assert.ok(!cruise.fell && !cruise.flew && cruise.travel >= 1300, JSON.stringify(cruise));
});

void test('slow driving strains only on the hills: never on the flat, the crests or the way down', () => {
  const strainsAt = (x: number) => {
    const strain = createClimbStrain(ROUTE);
    return Array.from({ length: 100 }, () => strain(x, 2.2)).some(Boolean);
  };
  const end = ROUTE.length!;
  for (let x = 0; x <= end; x += 10) {
    const onWayUp = ROUTE.hills.some(([from, to, , ramp]) => x > from && x < from + (to - from) * ramp);
    if (!onWayUp) assert.ok(!strainsAt(x), `strained at ${x}`);
  }
  for (const [from, to, , ramp] of ROUTE.hills) {
    const middle = from + ((to - from) * ramp) / 2;
    assert.ok(climbGrade(ROUTE, middle) > CLIMB_GRADE);
    assert.ok(strainsAt(middle));
  }
});

void test('at the threshold or above it, no part of the road strains', () => {
  const strain = createClimbStrain(ROUTE);
  for (let x = 0; x <= ROUTE.length!; x += 2) {
    for (const speed of [SLOW_CLIMB_SPEED, speedAt(x, LEVEL), speedAt(x, LEVEL) * PACE.faster]) assert.equal(strain(x, speed), false);
  }
});
