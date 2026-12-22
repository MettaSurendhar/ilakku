import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashId, parseBatch, publicTotals, summarise } from '../lib/usage.js';

const NOW = Date.UTC(2026, 11, 22, 12);
const DAY = 86_400_000;

test('a batch keeps only short, plain values and known event names', () => {
  const b = parseBatch(
    {
      install_id: 'abcd1234-ef',
      device: { brand: 'Xiaomi', model: 'Redmi Note 12', nested: { no: 1 }, 'bad key': 'x' },
      events: [{ name: 'test_started', props: { mode: 'mixed_quiz', questions: 20 }, at: NOW }, { name: 'DROP me', at: NOW }, { name: 'app_open', at: NOW + DAY }],
    },
    NOW,
  );
  assert.deepEqual(b.device, { brand: 'Xiaomi', model: 'Redmi Note 12' });
  assert.equal(b.events.length, 2);
  assert.deepEqual(b.events[0].props, { mode: 'mixed_quiz', questions: 20 });
  assert.equal(b.events[1].at, NOW, 'a time in the future is pulled back to now');
});

test('a batch without a proper install id is refused', () => {
  assert.throws(() => parseBatch({ install_id: '../x', events: [] }, NOW));
});

test('the summary counts installs, active days and features', () => {
  const installs = [
    { install_id: 'a', first_seen: NOW - 2 * DAY, last_seen: NOW, device: { brand: 'Xiaomi', model: 'Redmi', os: 'Android', os_version: '14', theme: 'iyal' } },
    { install_id: 'b', first_seen: NOW - 40 * DAY, last_seen: NOW - 10 * DAY, device: { brand: 'Samsung', model: 'A14', os: 'Android', os_version: '13', theme: 'seyal' } },
  ];
  const events = [
    { install_id: 'a', name: 'app_open', props: {}, at: NOW - 1000 },
    { install_id: 'a', name: 'test_started', props: { mode: 'mixed_quiz' }, at: NOW - 900 },
    { install_id: 'b', name: 'test_started', props: { mode: 'mixed_quiz' }, at: NOW - 10 * DAY },
  ];
  const s = summarise({ installs, events }, NOW);
  assert.equal(s.totalInstalls, 2);
  assert.deepEqual(s.active, { today: 1, week: 1, month: 2 });
  assert.deepEqual(s.features[0], { name: 'test_started · mixed_quiz', uses: 2, installs: 2 });
  assert.equal(s.daily.length, 30);
  assert.equal(s.daily.at(-1).active, 1);
  assert.equal(s.daily.find((d) => d.day === new Date(NOW - 2 * DAY).toISOString().slice(0, 10)).new, 1);
});

test('only a one-way code of the install id is kept', () => {
  const b = parseBatch({ install_id: 'abcd1234-ef', events: [] }, NOW);
  assert.notEqual(b.install_id, 'abcd1234-ef');
  assert.equal(b.install_id, hashId('abcd1234-ef'));
  assert.equal(b.install_id.length, 24);
});

test('public totals stay hidden until enough installs', () => {
  const one = summarise({ installs: [{ install_id: 'a', first_seen: NOW, last_seen: NOW, device: {} }], events: [] }, NOW);
  assert.deepEqual(publicTotals(one), { ready: false, showFrom: 25 });
  const many = summarise({ installs: Array.from({ length: 25 }, (_, i) => ({ install_id: `i${i}`, first_seen: NOW, last_seen: NOW, device: {} })), events: [] }, NOW);
  assert.equal(publicTotals(many).ready, true);
  assert.equal(publicTotals(many).installs, 25);
});

test('time in the app adds up foreground seconds, capped per session', () => {
  const events = [
    { install_id: 'a', name: 'app_session', props: { seconds: 600 }, at: NOW - 1000 },
    { install_id: 'a', name: 'app_session', props: { seconds: 99999 }, at: NOW - 900 },
  ];
  const s = summarise({ installs: [{ install_id: 'a', first_seen: NOW, last_seen: NOW, device: {} }], events }, NOW);
  assert.equal(s.minutes, 10 + 180);
  assert.equal(s.features.length, 0, 'sessions are not a feature');
});
