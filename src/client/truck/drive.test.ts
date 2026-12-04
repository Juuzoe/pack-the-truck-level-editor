import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clockPoints, clockWorth, pedalsOf, type ClockPlan } from '../../shared/clock.ts';
import { BUILT_IN_COUNT, JOBS, type Job } from '../../shared/levels.ts';
import { createDrive, planClock, type Light, type StopState } from './drive.ts';
import { ROUTES, type RouteProfile, type Throttle } from './road.ts';

const PLAN: ClockPlan = { earliest: 600, cruise: 800, latest: 1000, reward: 200, penalty: 200 };

function driveOn(job: Job, route: RouteProfile, pedals = pedalsOf(job)) {
  const light: Light | null = job.light ? { state: 'green', since: 0, stoppedAt: null, done: false } : null;
  const stopStates: StopState[] = (job.stops ?? []).map(() => ({ state: 'ahead', since: 0 }));
  const cabFront = job.w / 2 + 110;
  return { light, stopStates, cabFront, drive: createDrive({ route, f: 1, cabFront, light, stops: job.stops ?? [], stopStates, pedals }) };
}

void test('every level has seconds of both pedals, and an earliest time before its cruising time', () => {
  // A level from the editor has the seconds its author chose, which can be none.
  JOBS.slice(0, BUILT_IN_COUNT).forEach((job, level) => {
    const { faster, slower } = pedalsOf(job);
    assert.ok(faster >= 3 && slower >= 3, job.name);
    const plan = planClock(job, ROUTES[level]!);
    assert.ok(plan.earliest < plan.cruise && plan.cruise < plan.latest, job.name);
    assert.equal(plan.reward, clockWorth(job), job.name);
    assert.equal(plan.penalty, clockWorth(job), job.name);
    // A second of Faster saves up to 0.6 of a second, a little less just before a red light.
    const saved = (plan.cruise - plan.earliest) / 60;
    assert.ok(saved > faster * 0.3 && saved <= faster * 0.65, `${job.name}: saved ${saved}`);
  });
});

void test('the clock pays in full until the earliest time, then falls through zero into a penalty', () => {
  assert.equal(clockPoints(0, PLAN), 200);
  assert.equal(clockPoints(PLAN.earliest, PLAN), 200);
  assert.equal(clockPoints(700, PLAN), 100);
  assert.equal(clockPoints(PLAN.cruise, PLAN), 0);
  assert.equal(clockPoints(PLAN.latest, PLAN), -200);
  assert.equal(clockPoints(PLAN.latest + 500, PLAN), -200);
  for (let at = PLAN.earliest; at < PLAN.latest; at++) assert.ok(clockPoints(at + 1, PLAN) <= clockPoints(at, PLAN));
  // The later the truck is, the more each step costs.
  const firstHalf = clockPoints(PLAN.cruise, PLAN) - clockPoints(900, PLAN);
  const secondHalf = clockPoints(900, PLAN) - clockPoints(PLAN.latest, PLAN);
  assert.ok(secondHalf > firstHalf * 1.5);
});

void test('a level without a pedal has nothing to win or lose on that side', () => {
  const job = JOBS[0]!;
  const route = ROUTES[0]!;
  const none = planClock({ ...job, faster: 0, slower: 0 }, route);
  assert.equal(none.earliest, none.cruise);
  assert.equal(none.latest, none.cruise);
  assert.deepEqual([none.reward, none.penalty], [0, 0]);
  assert.equal(clockPoints(none.cruise, none), 0);
  assert.equal(clockPoints(none.cruise + 100, none), 0);
  assert.equal(planClock(job, route).cruise, none.cruise, 'the pedals change nothing until they are held');
});

void test('a pedal stops working when its seconds run out', () => {
  const job = JOBS[0]!;
  const { drive } = driveOn(job, ROUTES[0]!, { faster: 2, slower: 1 });
  let travel = 0;
  let speed = 0;
  const step = (age: number, want: Throttle) => {
    speed = drive.next(age, travel, speed, want);
    travel += speed;
  };
  for (let age = 1; age <= 150; age++) step(age, 0);
  assert.deepEqual(drive.left, { faster: 120, slower: 60 });
  for (let age = 151; age <= 400; age++) step(age, 1);
  assert.equal(drive.left.faster, 0);
  // Long after running out the truck is back at the road's own speed.
  assert.ok(Math.abs(speed - 4.8) < 0.01);
  assert.equal(drive.left.slower, 60, 'one pedal never spends the other');
});

void test('holding a pedal through a stop or a red light costs nothing, and the truck still stops in time', () => {
  JOBS.forEach((job, level) => {
    if (!job.stops?.length && !job.light) return;
    const route = ROUTES[level]!;
    const { drive, light, stopStates, cabFront } = driveOn(job, route, { faster: 60, slower: 0 });
    const end = route.length ?? 3000;
    let travel = 0;
    let speed = 0;
    let age = 0;
    const off = () => (!!light && light.state !== 'green') || stopStates.some((s) => s.state === 'braking' || s.state === 'unloading');
    const unloadedAt: number[] = [];
    while (travel < end && age < 20000) {
      age++;
      const wasOff = off();
      const before = drive.left.faster;
      const was = stopStates.map((s) => s.state);
      speed = drive.next(age, travel, speed, 1);
      if (wasOff) assert.equal(drive.left.faster, before, `${job.name}: spent Faster while stopped`);
      stopStates.forEach((s, i) => {
        if (s.state === 'unloading' && was[i] !== 'unloading') unloadedAt.push(job.stops![i]!.at - (travel + cabFront));
      });
      travel += speed;
    }
    assert.ok(travel >= end, `${job.name}: never arrived`);
    for (const gap of unloadedAt) assert.ok(Math.abs(gap) < 30, `${job.name}: stopped ${gap} from the line`);
  });
});

void test('pressing, switching, releasing and exhausting pedals never jumps to the target speed', () => {
  const route: RouteProfile = { name: 'Flat test road', description: '', hills: [], ripples: [], slow: [] };
  const { drive } = driveOn({ ...JOBS[0]!, light: false, stops: [] }, route, { faster: 0.5, slower: 0.5 });
  let speed = 0, travel = 0;
  for (let age = 1; age <= 600; age++) {
    const want: Throttle = age < 160 ? 0 : age < 180 ? 1 : age < 200 ? -1 : age < 220 ? 0 : age < 250 ? 1 : -1;
    const next = drive.next(age, travel, speed, want);
    if (age > 150) assert.ok(Math.abs(next - speed) <= 4.8 * 0.014 + 1e-10, 'a pedal transition must ease the speed');
    assert.ok(next >= 0 && next <= 4.8 * 1.6);
    speed = next;
    travel += speed;
  }
  assert.deepEqual(drive.left, { faster: 0, slower: 0 });
  assert.equal(speed, 4.8);
});

void test('pedal timing and braking are independent of the screen layout scale', () => {
  const job = JOBS.find(job => job.light && job.stops?.length)!;
  assert.ok(job);
  const route = ROUTES[JOBS.indexOf(job)]!;
  const build = (f: number) => {
    const light: Light = { state: 'green', since: 0, stoppedAt: null, done: false };
    const stopStates: StopState[] = (job.stops ?? []).map(() => ({ state: 'ahead', since: 0 }));
    const drive = createDrive({ route, f, cabFront: (job.w / 2 + 110) * f, light, stops: job.stops ?? [], stopStates, pedals: { faster: 10, slower: 10 } });
    return { f, drive, light, stopStates, speed: 0, travel: 0 };
  };
  const phone = build(0.6), desktop = build(1.2);
  for (let age = 1; age <= 1800; age++) {
    const want: Throttle = age < 200 ? 0 : age % 240 < 120 ? 1 : -1;
    for (const ride of [phone, desktop]) {
      ride.speed = ride.drive.next(age, ride.travel, ride.speed, want);
      ride.travel += ride.speed;
    }
    assert.ok(Math.abs(phone.speed / phone.f - desktop.speed / desktop.f) < 1e-9);
    assert.ok(Math.abs(phone.travel / phone.f - desktop.travel / desktop.f) < 1e-8);
    assert.deepEqual(phone.drive.left, desktop.drive.left);
    assert.deepEqual(phone.light, desktop.light);
    assert.deepEqual(phone.stopStates, desktop.stopStates);
  }
});
