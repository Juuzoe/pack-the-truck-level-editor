import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CUSTOM_LIMITS, customLevel, customMaximum, customRequired, customTitle, isWreck, parseCustomRun, parseCustomSpec, provesLevel, type CustomSpec } from './custom.ts';
import { CUSTOM_LEVEL, jobAt, levelIndex, setCustomJob, setOf, stepLevel, totalPieces } from './levels.ts';

const SPEC: CustomSpec = {
  v: 1,
  w: 300,
  h: 160,
  roof: false,
  glue: 1,
  cargo: [{ id: 'parcel', count: 3 }, { id: 'carton', count: 4 }, { id: 'bench', count: 1 }],
  animals: ['cat'],
  stops: [{ place: 'post', piece: 'parcel', after: 0 }, { place: 'vet', piece: 'cat', after: 1 }],
  road: ['bumps', 'hill', 'valley'],
};

void test('a level description is checked against the lists and limits, and rebuilt without extras', () => {
  const parsed = parseCustomSpec({ ...SPEC, name: 'my words', cargo: SPEC.cargo.map((c) => ({ ...c, note: 'x' })) });
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.spec, SPEC);
  const bad: [string, unknown][] = [
    ['not a level', null],
    ['wrong version', { ...SPEC, v: 2 }],
    ['unknown cargo', { ...SPEC, cargo: [{ id: 'elephant', count: 1 }] }],
    ['too many of a kind', { ...SPEC, cargo: [{ id: 'carton', count: 7 }] }],
    ['a kind twice', { ...SPEC, cargo: [...SPEC.cargo, { id: 'carton', count: 1 }] }],
    ['two statues', { ...SPEC, cargo: [...SPEC.cargo, { id: 'statue', count: 2 }] }],
    ['unknown animal', { ...SPEC, animals: ['dragon'] }],
    ['too many animals', { ...SPEC, animals: ['cat', 'rabbit', 'sheep', 'goose'] }],
    ['too few pieces', { ...SPEC, cargo: [{ id: 'carton', count: 1 }], animals: [], stops: [] }],
    ['unknown road', { ...SPEC, road: ['bumps', 'cliff'] }],
    ['road too short', { ...SPEC, road: ['hill'], stops: [] }],
    ['unknown place', { ...SPEC, stops: [{ place: 'moon', piece: 'parcel', after: 0 }] }],
    ['cargo not on board', { ...SPEC, stops: [{ place: 'post', piece: 'rug', after: 0 }] }],
    ['stop off the road', { ...SPEC, stops: [{ place: 'post', piece: 'parcel', after: 3 }] }],
    ['stops out of order', { ...SPEC, stops: [{ place: 'post', piece: 'parcel', after: 2 }, { place: 'vet', piece: 'cat', after: 0 }] }],
    ['same cargo at two stops', { ...SPEC, stops: [{ place: 'post', piece: 'parcel', after: 0 }, { place: 'vet', piece: 'parcel', after: 1 }] }],
    ['truck too long', { ...SPEC, w: CUSTOM_LIMITS.w[1] + 1 }],
    ['nothing left for the depot', { ...SPEC, cargo: [{ id: 'parcel', count: 4 }], animals: [], stops: [{ place: 'post', piece: 'parcel', after: 0 }] }],
  ];
  for (const [what, input] of bad) assert.equal(parseCustomSpec(input).ok, false, what);
});

void test('a level becomes a job with its stops in order and a road that is flat under the truck at each', () => {
  const { job, route } = customLevel(SPEC);
  assert.equal(customTitle(SPEC), 'Post office and vet run');
  assert.equal(job.name, 'Post office and vet run');
  assert.equal(totalPieces(job), 9);
  assert.deepEqual(job.stops?.map((s) => [s.name, s.pieces]), [['the post office', ['parcel']], ['the vet', ['cat']]]);
  assert.equal(job.mission?.kind, 'stop');
  assert.equal(job.glue, 1);
  // Every hill and ripple ends before a stop's flat stretch begins, and before the depot.
  const features = [...route.hills, ...route.ripples].map(([from, to]) => [from, to] as const);
  for (const stop of job.stops ?? []) {
    for (const [from, to] of features) assert.ok(to <= stop.at - job.w - 150 || from >= stop.at + 100, `${stop.name}: ${from}-${to}`);
  }
  assert.ok(features.every(([from, to]) => from >= 500 && to <= route.length - 200));
  assert.ok((job.stops?.[0]?.at ?? 0) < (job.stops?.[1]?.at ?? 0));
  // Two stops after the same part of the road still get a stretch each.
  const twice = customLevel({ ...SPEC, stops: [{ place: 'post', piece: 'parcel', after: 1 }, { place: 'vet', piece: 'cat', after: 1 }] }).job.stops ?? [];
  assert.ok((twice[1]?.at ?? 0) - (twice[0]?.at ?? 0) >= SPEC.w + 250);
  assert.equal(customTitle({ ...SPEC, stops: [] }), 'Valley run');
});

void test('the player level has a slot of its own among the levels', () => {
  const { job } = customLevel(SPEC);
  setCustomJob(job);
  assert.equal(levelIndex(CUSTOM_LEVEL), CUSTOM_LEVEL);
  assert.equal(jobAt(CUSTOM_LEVEL), job);
  assert.equal(setOf(CUSTOM_LEVEL).id, 'player');
  assert.equal(stepLevel(CUSTOM_LEVEL, 1), CUSTOM_LEVEL);
  setCustomJob(null);
  assert.equal(jobAt(CUSTOM_LEVEL).name, jobAt(0).name);
});

void test('a run is checked against the level, and counts as a wreck or as proof by what happened', () => {
  const { job } = customLevel(SPEC);
  const clean = { delivered: 9, broken: 0, lost: 0, missed: 0, points: customRequired(job), mission: true };
  const parsed = parseCustomRun(clean, job);
  assert.ok(parsed.ok);
  assert.equal(isWreck(parsed.run), false);
  assert.equal(provesLevel(parsed.run, job), true);
  assert.equal(parseCustomRun({ ...clean, delivered: 8 }, job).ok, false, 'the counts must add up');
  assert.equal(parseCustomRun({ ...clean, points: customMaximum(job) + 1 }, job).ok, false, 'no more points than the load is worth');
  assert.equal(parseCustomRun({ ...clean, mission: 'yes' }, job).ok, false);
  const lossy = { delivered: 7, broken: 1, lost: 1, missed: 0, points: 300, mission: true };
  assert.equal(isWreck(lossy), true);
  assert.equal(provesLevel(lossy, job), false, 'too few points');
  assert.equal(isWreck({ ...clean, mission: false }), true);
  assert.equal(provesLevel({ ...clean, mission: false }, job), false, 'the mission must be complete');
});
