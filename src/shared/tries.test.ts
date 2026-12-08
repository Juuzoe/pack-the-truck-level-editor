import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TRIES, parseTries, triesSlot } from './tries.ts';

void test('each delivery has two tries, and the delivery of the day two of its own', () => {
  assert.equal(TRIES, 2);
  assert.equal(triesSlot(4, null), 'level:4');
  assert.equal(triesSlot(4, 20430), 'day:20430');
});

void test('kept tries are read safely', () => {
  assert.deepEqual(parseTries(JSON.stringify({ 'level:3': 1, 'day:20430': 2 })), { 'level:3': 1, 'day:20430': 2 });
  assert.deepEqual(parseTries(JSON.stringify({ 'level:3': 9 })), { 'level:3': 2 }, 'never more than the tries there are');
  for (const raw of [null, '', 'not json', '[]', '7', JSON.stringify({ 'level:3': -1, 'level:4': 1.5, 'level:5': '2', other: 1 })]) assert.deepEqual(parseTries(raw), {}, String(raw));
});
