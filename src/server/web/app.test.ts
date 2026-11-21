import assert from 'node:assert/strict';
import { test } from 'node:test';
import { memoryCounter } from './limit.ts';

// The routes themselves pull in code that `node --test` can't load, so their 429s are checked
// against the built API with the curl loop in the README; the counter they rely on is tested here.
void test('a counter passes under its limit, reports the wait over it and starts again after the window', async () => {
  let at = 0;
  const count = memoryCounter(() => at);
  assert.deepEqual(await count('a', 60), { count: 1, retryAfter: 60 });
  at = 20_000;
  assert.deepEqual(await count('a', 60), { count: 2, retryAfter: 40 });
  assert.equal((await count('b', 60)).count, 1);
  at = 60_000;
  assert.equal((await count('a', 60)).count, 1);
});
