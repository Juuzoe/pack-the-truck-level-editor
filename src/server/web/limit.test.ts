import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientAddress } from './limit.ts';

void test('the client address is the one Vercel reports, else the first forwarded one', () => {
  const from = (headers: Record<string, string>) => clientAddress((name) => headers[name]);
  assert.equal(from({ 'x-vercel-forwarded-for': '1.1.1.1', 'x-forwarded-for': '9.9.9.9' }), '1.1.1.1');
  assert.equal(from({ 'x-forwarded-for': '2.2.2.2, 10.0.0.1' }), '2.2.2.2');
  assert.equal(from({}), 'unknown');
});
