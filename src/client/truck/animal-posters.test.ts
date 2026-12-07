import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  animalOutcome, animalPoster, posterCrop, POSTER_ANIMALS, POSTER_SHEET_SIZE,
} from './animal-posters.ts';

void test('approved sheet dimensions and all eight crops agree with the actual PNG', () => {
  const png = readFileSync(new URL('./Animals_Ref.png', import.meta.url));
  assert.equal(png.readUInt32BE(16), POSTER_SHEET_SIZE.width);
  assert.equal(png.readUInt32BE(20), POSTER_SHEET_SIZE.height);
  const seen = new Set<string>();
  for (const kind of POSTER_ANIMALS) {
    const arrived = posterCrop(kind, 'arrived');
    const lost = posterCrop(kind, 'lost');
    assert.ok(arrived && lost);
    assert.equal(arrived.y, lost.y);
    assert.ok(arrived.x + arrived.width < lost.x);
    for (const outcome of ['arrived', 'lost'] as const) {
      const crop = posterCrop(kind, outcome);
      assert.ok(crop);
      assert.ok(crop.x >= 0 && crop.y >= 0);
      assert.ok(crop.x + crop.width <= POSTER_SHEET_SIZE.width);
      assert.ok(crop.y + crop.height <= POSTER_SHEET_SIZE.height);
      seen.add(JSON.stringify(crop));
      const poster = animalPoster(kind, outcome);
      assert.ok(poster);
      assert.equal(poster.outcome, outcome);
      assert.equal(poster.completePoster, true);
      assert.match(poster.art, /Animals_Ref\.png/);
      assert.doesNotMatch(poster.art, /NaN|undefined/);
    }
  }
  assert.equal(seen.size, 8);
  assert.equal(animalPoster('rabbit', 'arrived'), null);
  assert.equal(animalPoster('elephant', 'arrived'), null);
});

void test('passenger result distinguishes real losses from successful stop unloads', () => {
  assert.equal(animalOutcome({}), 'arrived');
  assert.equal(animalOutcome({ lost: true }), 'lost');
  assert.equal(animalOutcome({ dead: true }), 'lost');
  assert.equal(animalOutcome({ lost: true, unloaded: true }), 'arrived');
});
