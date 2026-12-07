import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compoundInertia } from './compound-inertia.ts';
void test('separated parts include their distance from the compound centre', () => {
  const parts = [{ mass: 2, inertia: 6, position: { x: 10, y: 0 } }, { mass: 2, inertia: 6, position: { x: -10, y: 0 } }];
  const body = { mass: 4, inertia: 12, position: { x: 0, y: 0 }, parts: [] as typeof parts };
  body.parts = [body,...parts];
  assert.equal(compoundInertia(body),1612);
  assert.equal(compoundInertia({ ...body,mass: 8 }),3224);
  assert.equal(compoundInertia({ ...body,position: { x: 40,y: 60 },parts: [body,...parts.map(p => ({ ...p,position: { x:p.position.x+40,y:60 } }))] }),1612);
});
void test('single bodies and intentional rotation locks are preserved', () => {
  const b = { mass: 1,inertia: 12,position: { x: 0,y: 0 },parts: [] };
  assert.equal(compoundInertia(b),12);
  assert.equal(compoundInertia({ ...b,inertia: Infinity }),Infinity);
});
