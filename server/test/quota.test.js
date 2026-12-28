import assert from 'node:assert/strict';
import test from 'node:test';
import { createQuota, installIdOf, QuotaError } from '../lib/quota.js';

const LIMITS = { ai: { phone: 3, address: 5, what: 'AI answers' } };
const NOW = Date.UTC(2026, 11, 28, 6);
const DAY = 86_400_000;

test('a phone gets its daily number of AI answers, then waits', () => {
  const q = createQuota(LIMITS);
  const me = { installId: 'phone-aaaa-1111', address: '1.2.3.4' };
  for (let i = 0; i < 3; i++) q.take('ai', me, NOW + i);
  assert.throws(() => q.take('ai', me, NOW + 10), (e) => e instanceof QuotaError && e.status === 429 && e.retryAt === NOW + DAY && /3 a day/.test(e.message));
  // A day after the first one, there is room again.
  q.take('ai', me, NOW + DAY + 1);
});

test('phones are counted apart, with a larger limit for a shared network', () => {
  const q = createQuota(LIMITS);
  for (let i = 0; i < 3; i++) q.take('ai', { installId: 'phone-aaaa-1111', address: '1.2.3.4' }, NOW + i);
  q.take('ai', { installId: 'phone-bbbb-2222', address: '1.2.3.4' }, NOW + 5);
  q.take('ai', { installId: 'phone-cccc-3333', address: '1.2.3.4' }, NOW + 6);
  // Made-up ids from one address stop at the address limit.
  assert.throws(() => q.take('ai', { installId: 'phone-dddd-4444', address: '1.2.3.4' }, NOW + 7), QuotaError);
  q.take('ai', { installId: 'phone-dddd-4444', address: '5.6.7.8' }, NOW + 8);
});

test('an app without an install id gets one phone’s share per address', () => {
  const q = createQuota(LIMITS);
  for (let i = 0; i < 3; i++) q.take('ai', { installId: null, address: '9.9.9.9' }, NOW + i);
  assert.throws(() => q.take('ai', { installId: null, address: '9.9.9.9' }, NOW + 9), QuotaError);
});

test('only well-formed install ids are used', () => {
  assert.equal(installIdOf({ headers: { 'x-install-id': 'abcd1234-ef' } }), 'abcd1234-ef');
  assert.equal(installIdOf({ headers: { 'x-install-id': 'short' } }), null);
  assert.equal(installIdOf({ headers: { 'x-install-id': 'bad id; drop' } }), null);
  assert.equal(installIdOf({ headers: {} }), null);
});
