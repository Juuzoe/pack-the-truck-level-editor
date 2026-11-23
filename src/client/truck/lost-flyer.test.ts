import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANIMALS } from '../../shared/items.ts';
import { lostFlyer } from './lost-flyer.ts';

void test('every animal has a lost flyer of its own, on bright paper', () => {
  const flyers = [...ANIMALS].map((kind) => lostFlyer(kind, 0));
  assert.equal(new Set(flyers.map((f) => f.art)).size, ANIMALS.size);
  for (const { art, paper } of flyers) {
    assert.match(paper, /^#[0-9a-f]{6}$/);
    assert.match(art, /^<svg [^>]*viewBox="0 0 200 238"[^>]*>.*<\/svg>$/);
    assert.ok(!/NaN|undefined/.test(art));
  }
});

void test('two flyers on one page never share a pattern id', () => {
  const ids = (art: string) => [...art.matchAll(/<pattern id="([^"]+)"/g)].map((m) => m[1]);
  const [first, second] = [lostFlyer('sheep', 0).art, lostFlyer('sheep', 1).art];
  assert.equal(ids(first).length, 3);
  assert.equal(new Set([...ids(first), ...ids(second)]).size, 6);
});
