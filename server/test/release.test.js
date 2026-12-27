import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRelease } from '../lib/release.js';

const NOW = Date.UTC(2026, 11, 24, 12);

test('a release keeps its number, name, trimmed points and an https APK link', () => {
  const r = parseRelease({ release: '3', version: ' 1.2 ', notes: [' Dark themes fixed ', '', 42, 'Loading screens'], apk_url: 'https://expo.dev/a.apk' }, NOW);
  assert.deepEqual(r, { release: 3, version: '1.2', notes: ['Dark themes fixed', 'Loading screens'], apk_url: 'https://expo.dev/a.apk', required: false, published_at: new Date(NOW).toISOString() });
});

test('a release is required only when marked so exactly', () => {
  assert.equal(parseRelease({ release: 1, version: '1', notes: ['x'], required: true }).required, true);
  assert.equal(parseRelease({ release: 1, version: '1', notes: ['x'], required: 'yes' }).required, false);
});

test('an empty APK link means no new APK is needed', () => {
  assert.equal(parseRelease({ release: 1, version: '1.1', notes: ['x'], apk_url: '  ' }).apk_url, null);
});

test('a bad release is refused with a reason', () => {
  assert.throws(() => parseRelease({ release: 0, version: '1', notes: ['x'] }), /release number/);
  assert.throws(() => parseRelease({ release: 1.5, version: '1', notes: ['x'] }), /release number/);
  assert.throws(() => parseRelease({ release: 2, version: '', notes: ['x'] }), /name/);
  assert.throws(() => parseRelease({ release: 2, version: '1', notes: ['  '] }), /at least one/);
  assert.throws(() => parseRelease({ release: 2, version: '1', notes: ['x'], apk_url: 'http://plain.example/a.apk' }), /https/);
});

test('at most 12 points, each at most 160 characters', () => {
  const r = parseRelease({ release: 2, version: '1', notes: Array.from({ length: 20 }, () => 'y'.repeat(300)) });
  assert.equal(r.notes.length, 12);
  assert.equal(r.notes[0].length, 160);
});
