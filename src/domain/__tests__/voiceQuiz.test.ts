import { askQuestion, type QuizTurn, voiceTurn } from '../voiceQuiz';

const opts = ['Mars', 'Saturn', 'Uranus', 'Jupiter'];
const t = (over: Partial<QuizTurn> = {}): QuizTurn => ({ index: 0, count: 3, options: opts, pending: null, confirmingSubmit: false, canSayNotKnown: true, ...over });

test('the question is read with its options, and the first one explains what to say', () => {
  expect(askQuestion(1, 3, 'Largest planet?', ['Mars', 'Jupiter'], true)).toBe('Question 1 of 3. Largest planet? A. Mars. B. Jupiter. Say the letter of your answer, or not known, or next.');
  expect(askQuestion(2, 3, 'Q?', ['x'])).toMatch(/Your answer\?$/);
});

test('an answer is repeated back, and saved only after yes', () => {
  const heard = voiceTurn('Option D.', t())!;
  expect(heard).toMatchObject({ pending: 3, effect: null, listen: true });
  expect(heard.say).toBe('D, Jupiter. Is that right? Say yes, or another letter.');
  expect(voiceTurn('Yes.', t({ pending: 3 }))).toMatchObject({ effect: { type: 'answer', option: 3 }, pending: null, listen: false });
});

test('saying another letter replaces the answer; no asks again', () => {
  expect(voiceTurn('B', t({ pending: 3 }))).toMatchObject({ pending: 1, effect: null });
  expect(voiceTurn('No', t({ pending: 3 }))).toMatchObject({ pending: null, effect: null, listen: true });
  expect(voiceTurn('no, C', t({ pending: 3 }))).toMatchObject({ pending: 2 });
});

test('the last question asks to submit, and submitting needs a yes', () => {
  expect(voiceTurn('yes', t({ index: 2, pending: 0 }))).toMatchObject({ effect: { type: 'answer', option: 0 }, listen: true });
  const ask = voiceTurn('submit the test', t({ index: 2 }))!;
  expect(ask).toMatchObject({ confirmingSubmit: true, effect: null });
  expect(voiceTurn('yes', t({ index: 2, confirmingSubmit: true }))).toMatchObject({ effect: { type: 'submit' }, listen: false });
  expect(voiceTurn('no', t({ index: 2, confirmingSubmit: true }))).toMatchObject({ effect: null, confirmingSubmit: false });
});

test('moving around', () => {
  expect(voiceTurn('next', t())).toMatchObject({ effect: { type: 'move', to: 1 }, listen: false });
  expect(voiceTurn('previous', t())).toMatchObject({ effect: null, say: 'This is the first question.' });
  expect(voiceTurn('go to question 3', t())).toMatchObject({ effect: { type: 'move', to: 2 } });
  expect(voiceTurn('repeat', t({ index: 1 }))).toMatchObject({ effect: { type: 'move', to: 1 } });
  expect(voiceTurn("I don't know", t())).toMatchObject({ effect: { type: 'not_known' } });
  expect(voiceTurn('not known', t({ canSayNotKnown: false }))).toMatchObject({ effect: { type: 'move', to: 1 } });
  expect(voiceTurn('stop', t())).toMatchObject({ effect: { type: 'stop' }, listen: false });
});

test('nonsense is not acted on', () => {
  expect(voiceTurn('the weather is nice', t())).toBeNull();
  expect(voiceTurn('yes', t())).toBeNull();
});
