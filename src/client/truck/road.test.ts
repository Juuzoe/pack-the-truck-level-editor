import { test } from 'node:test';
import assert from 'node:assert/strict';
import { customLevel, type CustomSpec } from '../../shared/custom.ts';
import { CUSTOM_LEVEL, JOBS, ORIGINAL_JOBS } from '../../shared/levels.ts';
import { OBSTACLE_KINDS } from '../../shared/obstacles.ts';
import { ROUTES, ROUTE, createRoad, overheadsOf, routeHeight, routeLength, setCustomRoute, speedAt } from './road.ts';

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
