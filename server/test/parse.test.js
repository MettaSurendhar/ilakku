import assert from 'node:assert/strict';
import test from 'node:test';
import { isGrounded } from '../lib/ai.js';
import { goodText, splitParts } from '../lib/extract.js';
import { echoesHint, parseWait } from '../lib/groq.js';
import { cleanQuestion, findPage, flagDoubtful, looksGarbled, share, looksComplete, normaliseKey, parseKey } from '../lib/questions.js';

test('answer keys', () => {
  assert.equal(normaliseKey('B'), 'B');
  assert.equal(normaliseKey('C/B'), 'BC');
  assert.equal(normaliseKey('ALL'), 'ABCDE');
  assert.equal(normaliseKey('E'), 'E');
  assert.equal(normaliseKey('X'), undefined);
  assert.deepEqual(parseKey('1 D 41 B 81 B\n2 D 42 A/C\n3. (C)\n107 ALL'), { 1: 'D', 2: 'D', 3: 'C', 41: 'B', 42: 'AC', 81: 'B', 107: 'ABCDE' });
  assert.deepEqual(parseKey('DOE: 12.07.2025 Marks: 300 Subject Code: 004 Answer'), {});
  const run = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, 'A']));
  assert.equal(looksComplete(run), true);
  assert.equal(looksComplete({ 1: 'A', 90: 'B' }), false);
});

test('question clean-up', () => {
  const table = 'Match:\n(a) x\n(b) y\n(c) z\n(d) w\n1. p\n2. q\n3. r\n4. s';
  assert.deepEqual(cleanQuestion({ stem: table, options: ['1 2 4 3', '3 1 2 4', '4 1 2 3', '2 1 3 4'] }).options[0], '(a)-1, (b)-2, (c)-4, (d)-3');
  assert.deepEqual(cleanQuestion({ stem: 'Order these', options: ['1 2 4 3', '3 1 2 4', '4 1 2 3', '2 1 3 4'] }).options[0], '1 2 4 3');
  assert.deepEqual(cleanQuestion({ stem: 's', options: ['(A) one', 'B. two', '(a) and (b)', 'four', 'Answer not known'] }).options, ['one', 'two', '(a) and (b)', 'four']);
});

test('a question is traced to the page its words are on', () => {
  const pages = [{ index: 4, text: 'instructions to candidates' }, { index: 5, text: 'Which planet is largest Jupiter Saturn' }, { index: 6, text: 'Which river is longest' }];
  assert.equal(findPage({ stem: 'Which planet is largest?', options: ['Jupiter', 'Saturn'] }, pages, 4), 5);
  assert.equal(findPage({ stem: '?', options: [] }, pages, 6), 6);
});

test('misread questions are marked, and a repeated number is repaired', () => {
  const q = (n, options = ['a', 'b', 'c', 'd']) => ({ n, stem: 's', options });
  assert.deepEqual(flagDoubtful([q(67), q(68), q(68), q(70)]).map((x) => [x.n, x.doubtful]), [[67, false], [68, false], [69, false], [70, false]]);
  assert.deepEqual(flagDoubtful([q(1), q(2, ['a', 'b', 'c']), q(3)]).map((x) => x.doubtful), [false, true, false]);
  assert.deepEqual(flagDoubtful([q(1), q(1)]).map((x) => x.doubtful), [true, true]);
  assert.deepEqual(flagDoubtful([q(1)], true).map((x) => x.doubtful), [true]);
  assert.deepEqual(flagDoubtful([q(1, ['(a)-2, (b)-2, (c)-1', '(a)-1, (b)-2, (c)-3', '(a)-3, (b)-2, (c)-1', '(a)-2, (b)-1, (c)-3'])]).map((x) => x.doubtful), [true]);
  assert.equal(share({ stem: 'அகம் என்னும் சொல்லின் பொருள்', options: [] }, { text: 'அகம் என்னும் சொல்லின் பொருள் யாது' }), 1);
  assert.ok(share({ stem: 'வேறு எங்கோ இருந்து வந்தது', options: [] }, { text: 'அகம் என்னும் சொல்லின் பொருள்' }) < 0.5);
  assert.deepEqual(flagDoubtful([q(1, [])]).map((x) => x.doubtful), [false]);
});

test('garbled Tamil options are noticed', () => {
  for (const bad of ['@ ௪-௭ |', 'ய்து கேட்டேன்', 'erie சென்றாய்', '-']) assert.equal(looksGarbled(bad), true, bad);
  for (const good of ['இங்கு பேசாதே', 'கூற்று - சரி; காரணம் - தவறு', 'கூட்டம், பொன்', '1.44 × 10⁵', 'Sir C.V. Raman']) assert.equal(looksGarbled(good), false, good);
});

test('Groq keys: a limited key hands over to the next, a rejected key is dropped, all used up pauses', async () => {
  const { chat, resetKeys } = await import('../lib/groq.js');
  const real = globalThis.fetch;
  const saved = { one: process.env.GROQ_API_KEY, many: process.env.GROQ_API_KEYS };
  process.env.GROQ_API_KEY = '';
  process.env.GROQ_API_KEYS = 'gsk_first_key_123, gsk_second_key_456\ngsk_third_key_789';
  const limited = (message) => new Response(JSON.stringify({ error: { message } }), { status: 429 });
  const ok = () => new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: 'hi' } }] }));
  const day = 'on tokens per day (TPD): Limit 200000, Used 199000, Requested 3000. Please try again in 14m24s.';
  const run = (by) => {
    const used = [];
    globalThis.fetch = async (_url, init) => {
      const key = init.headers.Authorization.slice(7);
      used.push(key.split('_')[1]);
      return by(key);
    };
    return { used, ask: () => chat({ model: 'm', messages: [] }) };
  };
  try {
    resetKeys();
    let t = run((k) => (k.includes('first') ? limited(day) : ok()));
    assert.equal(await t.ask(), 'hi');
    assert.deepEqual(t.used, ['first', 'second']);
    t = run(() => ok());
    await t.ask();
    assert.deepEqual(t.used, ['second'], 'a key resting for the day is skipped');

    resetKeys();
    t = run((k) => (k.includes('first') ? new Response('{}', { status: 401 }) : ok()));
    await t.ask();
    await t.ask();
    assert.deepEqual(t.used, ['first', 'second', 'second'], 'a rejected key is not tried again');

    resetKeys();
    t = run(() => limited(day));
    await assert.rejects(t.ask(), (e) => e.status === 429 && e.retryAt > Date.now() + 800e3);
    assert.deepEqual(t.used, ['first', 'second', 'third']);

    resetKeys();
    t = run((k) => (k.includes('first') ? limited('on tokens per minute (TPM): Limit 8000, Used 7900, Requested 500. Please try again in 5ms.') : ok()));
    await t.ask();
    assert.deepEqual(t.used, ['first', 'second'], 'a short wait also moves to the next key');

    resetKeys();
    t = run(() => limited('on output tokens per minute (OTPM): Limit 1000, Requested 1219.'));
    await assert.rejects(t.ask(), (e) => e.tooLarge === true);
  } finally {
    globalThis.fetch = real;
    process.env.GROQ_API_KEY = saved.one ?? '';
    process.env.GROQ_API_KEYS = saved.many ?? '';
    resetKeys();
  }
});

test('waiting times', () => {
  assert.equal(parseWait('2.699s'), 2699);
  assert.equal(parseWait('14m24s'), 864000);
  assert.equal(parseWait('997ms'), 997);
  assert.equal(parseWait(''), undefined);
});

test('a repeated hint is noticed', () => {
  const hint = 'Option A, option B, option C, option D, next, previous, not known, mark for review, repeat, submit.';
  assert.equal(echoesHint('Option B, option B, option D, next, previous, not known, mark for review, repeat, submit.', hint), true);
  assert.equal(echoesHint('Option B.', hint), false);
  assert.equal(echoesHint('The answer is the planet Jupiter because it is the largest one', hint), false);
});

test('PDF text quality', () => {
  assert.equal(goodText('88.\n89.', 'eng'), false);
  assert.equal(goodText('The Constitution of India came into force on the twenty-sixth of January.', 'eng'), true);
  assert.equal(goodText('ïÿ¡ÿ¢Å¡Ù¡Ûÿþñìãâá'.repeat(5), 'eng'), false);
});

test('generated questions must quote the book', () => {
  const book = [{ text: 'Article 32 gives the right to constitutional\nremedies.' }];
  assert.equal(isGrounded({ source: 0, quote: 'the right to constitutional remedies' }, book), true);
  assert.equal(isGrounded({ source: 0, quote: 'Article 21 protects life and liberty' }, book), false);
  assert.equal(isGrounded({ source: 4, quote: 'the right to constitutional remedies' }, book), false);
});

test('long text is cut at paragraphs without losing any', () => {
  const text = Array.from({ length: 50 }, (_, i) => `Paragraph ${i} `.repeat(10).trim()).join('\n');
  const parts = splitParts(text, 500);
  assert.ok(parts.length > 5);
  assert.equal(parts.join('\n'), text);
});
