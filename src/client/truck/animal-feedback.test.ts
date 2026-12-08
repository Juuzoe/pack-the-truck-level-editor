import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOURISH_SECONDS, REST, alertOf, flourish, trickOf, type Trick } from './animal-feedback.ts';

const TRICKS = Object.keys(FLOURISH_SECONDS) as Trick[];

void test('each trick is set off by its own change of state, once', () => {
  assert.equal(trickOf('sheep', 'look', 'compress'), 'boing');
  assert.equal(trickOf('sheep', 'compress', 'compress', true), 'boing', 'a second landing mid-bounce bounces again');
  assert.equal(trickOf('sheep', 'compress', 'compress'), null);
  assert.equal(trickOf('sheep', 'compress', 'rebound'), null);
  assert.equal(trickOf('tortoise', 'look', 'hide'), 'bonk');
  assert.equal(trickOf('tortoise', 'hide', 'emerge'), null);
  assert.equal(trickOf('sloth', 'sleep', 'grumpy'), 'wake');
  assert.equal(trickOf('crocodile', 'sleep', 'clamp'), 'chomp');
  // The first state an animal gets, when the drive starts, is not a trick.
  assert.equal(trickOf('crocodile', undefined, 'sleep'), null);
  assert.equal(trickOf('crocodile', undefined, 'clamp'), null);
});

void test('a held piece warns most right over the trigger and low, and not at all to one side or below it', () => {
  const trigger = { x: 100, y: 200 };
  const over = alertOf(trigger, { x: 100, bottom: 195, half: 20 }, 1);
  const high = alertOf(trigger, { x: 100, bottom: 60, half: 20 }, 1);
  const aside = alertOf(trigger, { x: 140, bottom: 195, half: 20 }, 1);
  assert.ok(over > 0.95);
  assert.ok(high > 0 && high < over, 'held higher, it still warns, but less');
  assert.ok(aside > 0 && aside < over);
  assert.equal(alertOf(trigger, { x: 160, bottom: 195, half: 20 }, 1), 0);
  assert.equal(alertOf(trigger, { x: 100, bottom: 240, half: 20 }, 1), 0);
  for (const x of [60, 80, 100, 120, 140]) for (const bottom of [20, 120, 199]) {
    const a = alertOf(trigger, { x, bottom, half: 20 }, 1);
    assert.ok(a >= 0 && a <= 1, `${x},${bottom}`);
  }
});

void test('every flourish ends exactly at rest and stays small on the way', () => {
  for (const trick of TRICKS) {
    const length = FLOURISH_SECONDS[trick];
    assert.deepEqual(flourish(trick, length), REST, trick);
    assert.deepEqual(flourish(trick, length + 1), REST, trick);
    assert.deepEqual(flourish(trick, -0.1), REST, trick);
    assert.deepEqual(flourish(trick, Number.NaN), REST, trick);
    for (let s = 0; s < length; s += 0.01) {
      const f = flourish(trick, s);
      assert.ok(Math.abs(f.rotate) <= 0.1 && Math.abs(f.sx - 1) <= 0.1 && Math.abs(f.sy - 1) <= 0.13 && f.lift >= 0 && f.lift <= 7, `${trick} at ${s}`);
    }
    // Just before the end it is all but back: no snap at the last frame.
    const end = flourish(trick, length - 0.004);
    assert.ok(Math.abs(end.rotate) < 0.01 && Math.abs(end.sx - 1) < 0.01 && Math.abs(end.sy - 1) < 0.01 && end.lift < 0.5, trick);
  }
  // The sheep's spring waits until its wool has sprung back from the bounce itself.
  assert.deepEqual(flourish('boing', 0.1), REST);
  assert.notDeepEqual(flourish('boing', 0.4), REST);
});
