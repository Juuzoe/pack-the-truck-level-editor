import assert from 'node:assert/strict';
import { test } from 'node:test';
import { balanceStore } from './store.ts';
import { memoryStore } from '../web/memory.ts';

void test('different committed balances cannot read or replace each other’s scores or stats', async () => {
  const raw = memoryStore(), first = balanceStore(raw, 'first'), second = balanceStore(raw, 'second');
  await first.zAdd('board', 'driver', 100);
  await first.hSet('stats', { delivered: '4' });
  await second.zAdd('board', 'driver', 200);
  await second.hIncrBy('stats', 'delivered', 7);
  assert.equal(await first.zScore('board', 'driver'), 100);
  assert.equal(await second.zScore('board', 'driver'), 200);
  assert.equal(await first.hGet('stats', 'delivered'), '4');
  assert.equal(await second.hGet('stats', 'delivered'), '7');
  assert.equal(await raw.zCard('board'), 0);
  await first.hDel('stats', ['delivered']);
  assert.equal(await second.hGet('stats', 'delivered'), '7');
});
void test('the unchanged original balance keeps the existing scoreboard namespace', () => {
  const raw = memoryStore(); assert.equal(balanceStore(raw, 'standard'), raw);
});
