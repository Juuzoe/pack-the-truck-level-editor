import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCustomSpec, proven, customLevel, type CustomSpec } from './custom.ts';
import { JOBS } from './levels.ts';
import { SCENES, SCENE_LABELS, isSceneName, sceneFor } from './scenes.ts';
import { parseTeamBalance } from './team-balance.ts';

const SPEC: CustomSpec = {
  v: 1,
  w: 300,
  h: 160,
  roof: false,
  glue: 0,
  cargo: [{ id: 'carton', count: 4 }, { id: 'bench', count: 1 }],
  animals: [],
  stops: [],
  road: ['bumps', 'hill'],
};

void test('there are seven worlds, each with a name for the level editor', () => {
  assert.equal(SCENES.length, 7);
  for (const world of SCENES) assert.ok(SCENE_LABELS[world].length > 3);
  assert.ok(isSceneName('seaside'));
  assert.ok(!isSceneName('snow') && !isSceneName(3) && !isSceneName(undefined));
});

void test('a delivery drives through the world it names, the pyramids on a hot day, or its turn in the round', () => {
  assert.equal(sceneFor(3, { scene: 'canyon', heat: true }), 'canyon');
  assert.equal(sceneFor(3, { heat: true }), 'pyramids');
  assert.equal(sceneFor(0, {}), 'meadow');
  // Any whole number has a world, and the green hills come up most often.
  const turns = Array.from({ length: 40 }, (_, i) => sceneFor(i - 20, {}));
  const counts = new Map<string, number>();
  for (const world of turns) counts.set(world, (counts.get(world) ?? 0) + 1);
  assert.deepEqual([...counts.keys()].sort(), [...SCENES].sort());
  for (const world of SCENES) if (world !== 'meadow') assert.ok((counts.get('meadow') ?? 0) > (counts.get(world) ?? 0), world);
  // Two deliveries in a row never share a world.
  for (let i = 1; i < turns.length; i++) assert.notEqual(turns[i], turns[i - 1]);
});

void test('every built-in delivery has a world', () => {
  for (const [i, job] of JOBS.entries()) assert.ok(isSceneName(sceneFor(i, job)), job.name);
});

void test('a player level can name its world, and one that names none is the green hills', () => {
  const plain = parseCustomSpec(SPEC);
  assert.ok(plain.ok);
  assert.equal(plain.spec.scene, undefined);
  assert.equal(customLevel(plain.spec).job.scene, 'meadow');

  const sea = parseCustomSpec({ ...SPEC, scene: 'seaside' });
  assert.ok(sea.ok);
  assert.equal(sea.spec.scene, 'seaside');
  assert.equal(customLevel(sea.spec).job.scene, 'seaside');

  // The green hills are not written down, so an old level and a new one read the same.
  const hills = parseCustomSpec({ ...SPEC, scene: 'meadow' });
  assert.ok(hills.ok);
  assert.deepEqual(hills.spec, plain.spec);

  assert.ok(!parseCustomSpec({ ...SPEC, scene: 'moon' }).ok);
  assert.ok(!parseCustomSpec({ ...SPEC, scene: 4 }).ok);
});

void test('a test drive proves a level whatever its world and its name', () => {
  const sea = parseCustomSpec({ ...SPEC, scene: 'seaside', name: 'Sea run' });
  const dusk = parseCustomSpec({ ...SPEC, scene: 'dusk' });
  const longer = parseCustomSpec({ ...SPEC, scene: 'dusk', road: ['bumps', 'hill', 'flat'] });
  assert.ok(sea.ok && dusk.ok && longer.ok);
  assert.deepEqual(proven(sea.spec), proven(dusk.spec));
  assert.notDeepEqual(proven(dusk.spec), proven(longer.spec));
});

void test('the team can name a world for a built-in delivery, and only one the game has', () => {
  const balance = parseTeamBalance({ version: 1, items: {}, levels: { 2: { scene: 'mountains' } }, glue: {} });
  assert.equal(balance.levels[2]?.scene, 'mountains');
  assert.throws(() => parseTeamBalance({ version: 1, items: {}, levels: { 2: { scene: 'moon' } }, glue: {} }));
});
