import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Painter } from './painter';
import { drawField } from './scenery.ts';
import { SCENE_LIST } from './scenes.ts';

/** Where drawField puts each thing in the field down: the first move after each save at the top level. */
function spotsOf(edge: (x: number) => number, x0 = 0, x1 = 1200): { x: number; y: number }[] {
  const spots: { x: number; y: number }[] = [];
  let depth = 0;
  let fresh = false;
  const pen: Record<string, unknown> = {
    alpha: 1,
    save: () => { depth++; fresh = true; },
    restore: () => { depth--; },
    translate: (x: number, y: number) => {
      if (depth === 1 && fresh) spots.push({ x, y });
      fresh = false;
    },
  };
  const P = new Proxy(pen, { get: (target, key: string) => (key in target ? target[key] : () => {}) }) as unknown as Painter;
  drawField(P, x0, x1, 300, 900, edge, 0, 1, SCENE_LIST.pyramids, 0);
  return spots;
}

void test('the things in the field stand on the ground at their own place, so a hill carries them with the road', () => {
  const flat = spotsOf(() => 300);
  // The road's lower edge climbs across the picture, as it does on a hill with the camera on the truck.
  const hill = (x: number) => 300 - x * 0.2;
  const onHill = spotsOf(hill);
  assert.ok(flat.length > 5, 'the field has things in it');
  assert.equal(onHill.length, flat.length);
  flat.forEach((spot, i) => {
    const there = onHill[i]!;
    assert.equal(there.x, spot.x, 'a hill does not move a thing along the field');
    assert.ok(Math.abs(there.y - spot.y - (hill(spot.x) - 300)) < 1e-9, 'it rises and falls with the ground under it');
  });
});

void test('a camera that pans leaves the field where it is', () => {
  const ground = (x: number) => 300 + Math.sin(x / 90) * 20;
  const before = spotsOf(ground, 0, 1200);
  const panned = spotsOf(ground, -300, 900);
  for (const spot of before.filter((s) => s.x > 0 && s.x < 800)) assert.ok(panned.some((p) => Math.abs(p.x - spot.x) < 1e-9 && Math.abs(p.y - spot.y) < 1e-9), `${spot.x}`);
});
