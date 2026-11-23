import { test } from 'node:test';
import assert from 'node:assert/strict';
import { customLevel, type CustomSpec } from '../../shared/custom.ts';
import { CUSTOM_LEVEL, JOBS, LEVEL_SETS, ORIGINAL_JOBS } from '../../shared/levels.ts';
import { OBSTACLE_KINDS } from '../../shared/obstacles.ts';
import { PACE, PACE_STEP, ROUTES, ROUTE, createRoad, nextPace, overheadsOf, routeHeight, routeLength, setCustomRoute, speedAt, throttleSide } from './road.ts';

void test('every delivery has a distinct road and a flat loading and finish area', () => {
  assert.equal(ROUTES.length, JOBS.length);
  const profiles = new Set<string>();
  for (let level = 0; level < JOBS.length; level++) {
    const end = routeLength(level);
    profiles.add(JSON.stringify(Array.from({ length: 301 }, (_, i) => routeHeight(level, (i * end) / 300))));
    for (const x of [-600, 0, 400, end, end + 400]) assert.equal(routeHeight(level, x), 0);
    // The truck stands still at each stop on the way, so the road under all of it is flat.
    const job = JOBS[level];
    for (const stop of job?.stops ?? []) {
      for (let x = stop.at - (job?.w ?? 0) - 150; x <= stop.at + 100; x += 10) assert.equal(routeHeight(level, x), 0, `${job?.name} at ${x}`);
    }
  }
  assert.equal(profiles.size, JOBS.length);
  assert.ok(Array.from({ length: ROUTE }, (_, x) => Math.abs(routeHeight(0, x))).every(h => h <= 4));
});

void test('long climbs stay uphill and washboard routes have repeated small hills', () => {
  let uphill = 0;
  for (let x = 560; x < 1500; x += 10) if (routeHeight(8, x + 10) < routeHeight(8, x)) uphill += 10;
  assert.ok(uphill >= 800);
  let crests = 0;
  for (let x = 601; x < 2700; x++) if (routeHeight(10, x) < routeHeight(10, x - 1) && routeHeight(10, x) <= routeHeight(10, x + 1)) crests++;
  assert.equal(crests, 11);
});

void test('all truck sizes follow continuous roads at phone and desktop scales', () => {
  for (const [level, job] of JOBS.entries()) {
    for (const f of [0.6, 1.2]) {
      const road = createRoad({ level, f, ox: 0, left: -job.w * f / 2, right: job.w * f / 2, cw: job.w * f });
      for (let x = 0; x <= routeLength(level); x += 20) {
        const pose = road.roadPose(x * f);
        assert.ok(Number.isFinite(pose.y) && Number.isFinite(pose.angle));
        assert.ok(Math.abs(pose.angle) < 0.55, `Unsafe pitch at level ${level}, distance ${x}`);
        assert.ok(Math.abs(routeHeight(level, x + 0.01) - routeHeight(level, x)) < 0.02);
        assert.ok(speedAt(x, level) > 2);
        assert.ok(Math.abs(road.roadY(x * f) / f - routeHeight(level, x)) < 1e-8);
      }
    }
  }
});

void test('a player road with every obstacle stays drivable, and its speed never stops the truck', () => {
  const spec: CustomSpec = {
    v: 1, w: 300, h: 160, roof: false, glue: 0,
    cargo: [{ id: 'parcel', count: 3 }, { id: 'carton', count: 4 }],
    animals: [], stops: [{ place: 'post', piece: 'parcel', after: 1 }],
    road: ['flat', 'hill', 'bumps', 'valley'],
    // Every kind, and ten stop signs on one spot.
    obstacles: [...OBSTACLE_KINDS.map((kind, i) => ({ kind, part: i % 4, at: (i * 29) % 101 })), ...Array.from({ length: 10 }, () => ({ kind: 'stopsign' as const, part: 0, at: 50 }))],
  };
  const { job, route } = customLevel(spec);
  setCustomRoute(route);
  try {
    const road = createRoad({ level: CUSTOM_LEVEL, f: 1, ox: 0, left: -job.w / 2, right: job.w / 2, cw: job.w });
    for (let x = 0; x <= route.length; x += 5) {
      const pose = road.roadPose(x);
      assert.ok(Number.isFinite(pose.y) && Number.isFinite(pose.angle), `at ${x}`);
      const speed = speedAt(x, CUSTOM_LEVEL);
      assert.ok(speed >= 0.5 && speed <= 9, `speed ${speed} at ${x}`);
    }
    for (const stop of job.stops ?? []) {
      for (let x = stop.at - job.w - 150; x <= stop.at + 100; x += 10) assert.equal(routeHeight(CUSTOM_LEVEL, x), 0, `stop at ${x}`);
    }
    assert.deepEqual(overheadsOf(route).map((o) => o.kind).sort(), ['branch', 'heightbar', 'lowbridge']);
  } finally {
    setCustomRoute(null);
  }
});

void test('glue is a limited supply on selected deliveries only', () => {
  assert.deepEqual(ORIGINAL_JOBS.flatMap((job, i) => job.glue ? [i + 1] : []), [4, 6, 11, 14, 17, 20, 27, 32, 34]);
  assert.ok(ORIGINAL_JOBS.filter(job => job.glue).every(job => job.glue! > 0 && job.glue! <= 3));
  assert.equal(ORIGINAL_JOBS[0]!.glue, undefined);
});

const maksym = LEVEL_SETS.find((set) => set.id === 'maksym')!;
const maksymLevels = Array.from({ length: maksym.count }, (_, i) => maksym.first + i);

void test("Maksym's six levels come last, each with a road and a bed of its own", () => {
  assert.equal(maksym.count, 6);
  assert.equal(maksym.first + maksym.count, ORIGINAL_JOBS.length);
  assert.equal(ROUTES.length, ORIGINAL_JOBS.length);
  const beds = new Set<string>();
  for (const level of maksymLevels) {
    const job = ORIGINAL_JOBS[level]!;
    assert.ok(job.layout?.length, job.name);
    assert.ok(job.mission, job.name);
    assert.ok(routeLength(level) > ROUTE, job.name);
    beds.add(JSON.stringify(job.layout));
    for (const { x, y, w, h } of job.layout ?? []) {
      assert.ok(x - w / 2 >= 0 && x + w / 2 <= job.w, `${job.name}: a fixture sticks out of the bed`);
      assert.ok(y - h / 2 >= -1 && y + h / 2 <= job.h, `${job.name}: a fixture sticks out of the bed`);
    }
  }
  assert.equal(beds.size, 6);
  assert.ok(ORIGINAL_JOBS.slice(0, maksym.first).every((job) => !job.layout && !job.throttle));
});

void test("the stops on Maksym's levels come in order, on flat road, before the depot", () => {
  for (const level of maksymLevels) {
    const job = ORIGINAL_JOBS[level]!;
    const stops = job.stops ?? [];
    stops.forEach((stop, i) => {
      assert.ok(i === 0 || stop.at > stops[i - 1]!.at, `${job.name}: ${stop.name} is out of order`);
      assert.ok(stop.at < routeLength(level), `${job.name}: ${stop.name} is past the depot`);
      for (let x = stop.at - job.w - 150; x <= stop.at + 100; x += 10) assert.equal(routeHeight(level, x), 0, `${job.name} at ${x}`);
    });
  }
});

void test('only the last of Maksym\'s levels has the speed control', () => {
  const withThrottle = ORIGINAL_JOBS.flatMap((job, level) => (job.throttle ? [level] : []));
  assert.deepEqual(withThrottle, [maksym.first + maksym.count - 1]);
});

void test('the speed control eases to its limits, returns to cruise and never stops the truck', () => {
  const hold = (from: number, input: -1 | 0 | 1, steps: number) => {
    let pace = from;
    for (let i = 0; i < steps; i++) {
      const next = nextPace(pace, input);
      assert.ok(Math.abs(next - pace) <= PACE_STEP + 1e-9);
      assert.ok(next >= PACE.slower && next <= PACE.faster);
      pace = next;
    }
    return pace;
  };
  assert.equal(hold(PACE.cruise, 1, 200), PACE.faster);
  assert.equal(hold(PACE.cruise, -1, 200), PACE.slower);
  assert.equal(hold(PACE.faster, 0, 200), PACE.cruise);
  assert.equal(hold(PACE.slower, 0, 200), PACE.cruise);
  assert.ok(PACE.slower > 0);
  assert.ok(nextPace(PACE.cruise, 1) < PACE.faster);
});

void test('the arrow keys hold the speed control and other keys do not', () => {
  for (const key of ['ArrowUp', 'ArrowRight']) assert.equal(throttleSide(key), 'faster');
  for (const key of ['ArrowDown', 'ArrowLeft']) assert.equal(throttleSide(key), 'slower');
  for (const key of ['Enter', ' ', 'r', 'w']) assert.equal(throttleSide(key), null);
});
