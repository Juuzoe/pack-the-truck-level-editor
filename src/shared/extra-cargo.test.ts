import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXTRA_CARGO, convexCargoParts, polygonArea2 } from './extra-cargo.ts';
import { ITEM_CATALOG, defaultItemSettings, itemBasePoints } from './items.ts';
import { ANIMAL_KINDS, CARGO_KINDS, customLevel, customMaximum, customPieces, parseCustomRun, parseCustomSpec, parseCustomDraft } from './custom.ts';
import { totalPieces, passengersOf } from './levels.ts';
import { isReplay } from './replay.ts';

void test('all 15 approved objects have ordinary settings and usable convex collision parts', () => {
  assert.equal(EXTRA_CARGO.length,15);
  assert.equal(new Set(EXTRA_CARGO.map(d => d.id)).size,15);
  for (const def of EXTRA_CARGO) {
    assert.ok(CARGO_KINDS.includes(def.id),def.id);
    assert.ok(ITEM_CATALOG.has(def.id),def.id);
    const settings = defaultItemSettings(def.id);
    assert.equal(settings.fragile,false,def.id);
    assert.equal(settings.explosive,false,def.id);
    assert.ok(itemBasePoints(ITEM_CATALOG.get(def.id)!) > 0,def.id);
    for (const poly of def.polygons) {
      const parts = convexCargoParts(poly);
      assert.ok(parts.length > 0,def.id);
      const area = parts.reduce((sum,p) => sum + Math.abs(polygonArea2(p)),0);
      assert.ok(Math.abs(area-Math.abs(polygonArea2(poly))) < 1e-5,def.id+' collision covers the outline');
      for (const p of parts) {
        assert.ok(Math.abs(polygonArea2(p)) > 1e-8,def.id+' nonzero collision part');
        assert.equal(convexCargoParts(p).length,1,def.id+' every part is convex');
      }
    }
  }
});

// A level is built around its pieces' outlines, and the outline is the collision shape, so each
// one is pinned here: parts, area and bounds. A new drawing goes inside it; a new shape is a choice
// to make on purpose. The published level "Draku OFF level", in the game as Garden clearout, is built on the fallen branch.
const SHAPES: Record<string, [number, number, [number, number, number, number]]> = {
  wheelbarrow: [6, 8098.2, [-73, -51, 85.9, 48]],
  trafficcone: [1, 4512, [-38, -57, 38, 55]],
  anchor: [26, 3981.9, [-57, -79, 57, 54.1]],
  wrench: [18, 3762.7, [-63, -65, 69, 68]],
  umbrella: [16, 5718.6, [-70, -84, 70, 79]],
  coatrack: [12, 6443.4, [-40.5, -91.7, 40.5, 72]],
  elbowpipe: [3, 5697, [-56, -70, 60, 58]],
  scrappanel: [1, 14658, [-64, -60, 64, 60]],
  fallenbranch: [16, 3677.7, [-80.2, -78.2, 78.8, 62.6]],
  crescent: [1, 8857.9, [-69.9, -73.9, 63.3, 65.8]],
  cardoor: [4, 13730, [-66, -70, 66, 68]],
  aerial: [17, 5425.9, [-60.9, -67.2, 62.9, 78]],
  stump: [4, 11793.7, [-67, -57, 66, 64]],
  trestle: [7, 7839.4, [-76, -62, 70, 67]],
  trident: [11, 2253.2, [-34, -89, 34, 88]],
};
const tenth = (v: number) => Math.round(v * 10) / 10;

void test('the editor objects keep their pinned collision shapes', () => {
  for (const def of EXTRA_CARGO) {
    const points = def.polygons.flat();
    const area = def.polygons.reduce((sum, p) => sum + Math.abs(polygonArea2(p)) / 2, 0);
    const bounds = [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))].map(tenth);
    assert.deepEqual([def.polygons.length, tenth(area), bounds], SHAPES[def.id], def.id);
  }
});

type Point = readonly [number, number];
const inPolygon = (p: readonly Point[], [x, y]: Point) =>
  p.reduce((inside, a, i) => {
    const b = p[(i + 1) % p.length]!;
    return (a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? !inside : inside;
  }, false);
const toEdge = (p: readonly Point[], [x, y]: Point) =>
  Math.min(...p.map((a, i) => {
    const b = p[(i + 1) % p.length]!, dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
  }));
const along = (points: readonly Point[], closed: boolean): Point[] =>
  points.slice(0, closed ? points.length : -1).flatMap((a, i) => {
    const b = points[(i + 1) % points.length]!;
    return Array.from({ length: 8 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / 8, a[1] + ((b[1] - a[1]) * k) / 8] as const);
  }).concat(closed ? [] : [points[points.length - 1]!]);

void test('every detail of an editor object is drawn inside its outline', () => {
  for (const def of EXTRA_CARGO) for (const [m, mark] of def.marks.entries()) {
    const points = 'r' in mark
      ? Array.from({ length: 16 }, (_, k) => [mark.x + Math.cos((k * Math.PI) / 8) * mark.r, mark.y + Math.sin((k * Math.PI) / 8) * mark.r] as const)
      : along(mark.points, !('color' in mark));
    for (const point of points) {
      const inside = def.polygons.some((p) => inPolygon(p, point)) || Math.min(...def.polygons.map((p) => toEdge(p, point))) <= 1.5;
      assert.ok(inside, `${def.id} detail ${m} goes outside at ${point.map(tenth).join(', ')}`);
    }
  }
});

const base = { v: 1 as const, w: 600, h: 300, roof: false, glue: 20,
  cargo: [{ id: 'wheelbarrow', count: 80 }, { id: 'statue', count: 3 }, { id: 'aquarium', count: 4 }],
  animals: ['crocodile','crocodile','tortoise','tortoise','tortoise'],
  stops: [], road: ['flat' as const],
};

void test('large creative loads persist, group repeated passengers and score without old caps', () => {
  const saved = parseCustomSpec(JSON.parse(JSON.stringify(base)));
  assert.ok(saved.ok);
  assert.equal(customPieces(saved.spec),92);
  const draft = parseCustomDraft({ id: 'test1234',updated: 1,spec: saved.spec });
  assert.ok(draft);
  assert.deepEqual(draft.spec,saved.spec);
  const { job } = customLevel(saved.spec);
  assert.equal(totalPieces(job),92);
  assert.deepEqual(passengersOf(job).map(p => [p.id,p.limit]),[['crocodile',2],['tortoise',3]]);
  assert.ok(parseCustomRun({ delivered: 92,broken: 0,lost: 0,missed: 0,mission: true,points: customMaximum(job) },job).ok);
});

void test('every catalogue object and passenger is available, without manually maintained allowlists', () => {
  for (const d of ITEM_CATALOG.values()) {
    assert.ok(CARGO_KINDS.includes(d.id) || ANIMAL_KINDS.includes(d.id),d.id);
    const animal = ANIMAL_KINDS.includes(d.id);
    assert.ok(parseCustomSpec({ ...base,cargo: animal ? [] : [{ id: d.id,count: 2 }],animals: animal ? [d.id,d.id] : [] }).ok,d.id);
  }
  for (const bad of [0,-1,1.5,Infinity,NaN,'20',Number.MAX_SAFE_INTEGER+1])
    assert.equal(parseCustomSpec({ ...base,cargo: [{ id: 'wheelbarrow',count: bad }] }).ok,false,String(bad));
});

void test('roads, obstacles, fixtures, pedals and balance accept values beyond the old presets', () => {
  const parsed = parseCustomSpec({ ...base,
    road: Array.from({ length: 12 },() => 'flat'),
    obstacles: Array.from({ length: 65 },(_,i) => ({ kind: 'log',part: i%12,at: i%101 })),
    layout: Array.from({ length: 9 },(_,i) => ({ kind: 'divider',at: i*10 })),
    faster: 90, slower: 120, balance: [{ id: 'wheelbarrow',size: 150,weight: 450,strength: 101 }],
  });
  assert.ok(parsed.ok);
  const { job,route } = customLevel(parsed.spec);
  assert.equal(route.parts.length,12); assert.equal(route.obstacles.length,65);
  assert.equal(job.layout?.length,9); assert.equal(job.faster,90);
  assert.ok(parseCustomSpec({ ...base,cargo: [{ id: 'trident',count: 1 }],animals: [] }).ok);
  assert.equal(parseCustomSpec({ ...base,cargo: [],animals: [] }).ok,false);
});

void test('a stop unloads all repeated passengers and cannot leave an empty depot delivery', () => {
  const spec = { ...base,cargo: [],animals: ['crocodile','crocodile'],stops: [{ place: 'vet',piece: 'crocodile',after: 0 }] };
  assert.equal(parseCustomSpec(spec).ok,false);
  const valid = parseCustomSpec({ ...spec,cargo: [{ id: 'trident',count: 1 }] });
  assert.ok(valid.ok);
  assert.equal(passengersOf(customLevel(valid.spec).job)[0]?.limit,2);
});

void test('replay validation keeps every piece of a large load and its grip coating', () => {
  const pieces = Array.from({ length: 92 },() => 'wheelbarrow');
  const replay = { v: 1,level: 1000,step: 3,pieces,frames: [[0,0,0,0,0,...pieces.flatMap(() => [0,0,0,1])]],grip: { pieces: pieces.map((_,i) => i),floor: Array.from({ length: 20 },(_,i) => i*10) } };
  assert.equal(isReplay(replay),true);
  assert.equal(isReplay({ ...replay,frames: [[0,0,0,0,0]] }),false);
  assert.equal(isReplay({ ...replay,grip: { pieces: [92],floor: [] } }),false);
});
