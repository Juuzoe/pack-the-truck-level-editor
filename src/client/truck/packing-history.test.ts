import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPackingHistory } from './packing-history.ts';
import { angularDelta, createRotationAim, rotationDegrees, snapRotation } from './rotation-math.ts';

await test('a gesture records its starting layout once, including glue and removed cargo', () => {
  const h = createPackingHistory<string>((a, b) => a === b);
  h.begin('carton, lamp, floor glue');
  h.begin('carton partly moved');
  assert.equal(h.canUndo, false);
  h.commit('carton rotated, lamp coated');
  assert.equal(h.undo('carton settled, lamp coated'), 'carton, lamp, floor glue');
  assert.equal(h.redo('carton, lamp, floor glue'), 'carton settled, lamp coated');
});

await test('cancel and unchanged selection preserve redo; a new edit clears it', () => {
  const h = createPackingHistory<number>((a, b) => a === b);
  h.begin(0); h.commit(1); h.undo(1);
  h.begin(0); h.cancel();
  assert.equal(h.canRedo, true);
  h.begin(0); h.commit(0);
  assert.equal(h.canRedo, true);
  h.begin(0); h.commit(2);
  assert.equal(h.canRedo, false);
  assert.equal(h.undo(2), 0);
});

await test('history is bounded and undo cannot interrupt a live gesture', () => {
  const h = createPackingHistory<number>((a, b) => a === b, 2);
  for (let i = 0; i < 3; i++) { h.begin(i); h.commit(i + 1); }
  h.begin(3);
  assert.equal(h.undo(3), undefined);
  h.cancel();
  assert.equal(h.undo(3), 2);
  assert.equal(h.undo(2), 1);
  assert.equal(h.undo(1), undefined);
});

await test('rotation crosses the wrap seam smoothly in either direction', () => {
  const rad = Math.PI / 180;
  assert.ok(Math.abs(angularDelta(179 * rad, -179 * rad) - 2 * rad) < 1e-10);
  assert.ok(Math.abs(angularDelta(-179 * rad, 179 * rad) + 2 * rad) < 1e-10);
  assert.equal(rotationDegrees(-rad), 359);
  assert.equal(rotationDegrees(2 * Math.PI), 0);
});

await test('free rotation is exact; optional snapping is fifteen degrees', () => {
  const rad = Math.PI / 180;
  assert.equal(snapRotation(37 * rad, false), 37 * rad);
  assert.ok(Math.abs(snapRotation(37 * rad, true) - 30 * rad) < 1e-10);
  assert.ok(Math.abs(snapRotation(38 * rad, true) - 45 * rad) < 1e-10);
  assert.ok(Math.abs(snapRotation(-38 * rad, true) + 45 * rad) < 1e-10);
});

await test('mouse aiming ignores pivot jitter and steers continuously through the angle seam', () => {
  const aim = createRotationAim({ x: 100, y: 100 }, 0, { x: 100, y: 100 });
  assert.equal(aim({ x: 102, y: 98 }), 0);
  assert.ok(Math.abs(aim({ x: 100, y: 180 }) - Math.PI / 2) < 1e-10);
  assert.ok(Math.abs(aim({ x: 101, y: 99 }) - Math.PI / 2) < 1e-10);
  assert.ok(Math.abs(aim({ x: 20, y: 100 }) - Math.PI) < 1e-10);
  assert.ok(Math.abs(aim({ x: 100, y: 20 }) - Math.PI * 1.5) < 1e-10);
});

await test('starting a new R gesture away from the pivot preserves the current angle', () => {
  const start = 37 * Math.PI / 180;
  const aim = createRotationAim({ x: 0, y: 0 }, start, { x: 100, y: 0 });
  assert.equal(aim({ x: 100, y: 0 }), start);
  assert.ok(Math.abs(aim({ x: 0, y: 100 }) - start - Math.PI / 2) < 1e-10);
});
