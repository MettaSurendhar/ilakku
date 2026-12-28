import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashId, parseBatch, split, summarise } from '../lib/usage.js';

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

test('time in the app adds up foreground seconds, capped per session', () => {
  const events = [
    { install_id: 'a', name: 'app_session', props: { seconds: 600 }, at: NOW - 1000 },
    { install_id: 'a', name: 'app_session', props: { seconds: 99999 }, at: NOW - 900 },
  ];
  const s = summarise({ installs: [{ install_id: 'a', first_seen: NOW, last_seen: NOW, device: {} }], events }, NOW);
  assert.equal(s.minutes, 10 + 180);
  assert.equal(s.features.length, 0, 'sessions are not a feature');
});

test('totals and the per-person rows count returning people, tests, questions and time', () => {
  const at = (d, h = 0) => NOW - d * DAY + h * 3600_000;
  const installs = [
    { install_id: 'aaaaaa111111', first_seen: at(5), last_seen: at(0), device: { brand: 'Xiaomi', model: 'Redmi', timezone: 'Asia/Kolkata' } },
    { install_id: 'bbbbbb222222', first_seen: at(1), last_seen: at(1), device: { brand: 'Vivo', model: 'Y56', timezone: 'Asia/Kolkata' } },
  ];
  const events = [
    { install_id: 'aaaaaa111111', name: 'app_open', props: {}, at: at(5) },
    { install_id: 'aaaaaa111111', name: 'app_session', props: { seconds: 600 }, at: at(5, 1) },
    { install_id: 'aaaaaa111111', name: 'test_finished', props: { mode: 'full_mock', questions: 200, answered: 150, seconds: 5400 }, at: at(5, 1) },
    { install_id: 'aaaaaa111111', name: 'app_open', props: {}, at: at(0) },
    { install_id: 'aaaaaa111111', name: 'ai_used', props: { kind: 'explain' }, at: at(0) },
    { install_id: 'bbbbbb222222', name: 'app_open', props: {}, at: at(1) },
    { install_id: 'bbbbbb222222', name: 'test_finished', props: { mode: 'topic_quiz', questions: 10 }, at: at(1) },
    { install_id: 'bbbbbb222222', name: 'voice_answer', props: {}, at: at(1) },
  ];
  const s = summarise({ installs, events }, NOW);
  assert.deepEqual(s.totals, { people: 2, returning: 1, opens: 3, visits: 1, tests: 2, mocks: 1, questions: 160, testSeconds: 5400, appSeconds: 600, ai: 1, voice: 1, imports: 0 });
  assert.equal(s.people[0].id, 'aaaaaa', 'the most recently seen person comes first');
  assert.equal(s.people[0].daysActive, 2);
  assert.equal(s.people[0].device, 'Xiaomi Redmi');
  assert.equal(s.people[1].questions, 10, 'an older record counts its questions');
});

test('phones marked "don\'t count" are split out, most recent first', () => {
  const installs = [
    { install_id: 'a'.repeat(24), first_seen: 1, last_seen: 5, device: { brand: 'Vivo', model: 'Y21' } },
    { install_id: 'b'.repeat(24), first_seen: 1, last_seen: 9, device: {} },
    { install_id: 'c'.repeat(24), first_seen: 1, last_seen: 7, device: {} },
  ];
  const events = installs.map((i) => ({ install_id: i.install_id, name: 'app_open', props: {}, at: i.last_seen }));
  const { kept, left } = split({ installs, events, notCounted: ['a'.repeat(24), 'b'.repeat(24)] });
  assert.deepEqual(kept.installs.map((i) => i.install_id), ['c'.repeat(24)]);
  assert.equal(kept.events.length, 1);
  assert.deepEqual(left.map((l) => [l.id, l.device]), [['bbbbbb', ''], ['aaaaaa', 'Vivo Y21']]);
});
