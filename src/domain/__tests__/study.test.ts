import { dailyActivity, latestAnswers, mistakeIds, subjectProgress, weakSubjects, type Attempt } from '../progress';
import { highlight, searchTerms, snippet } from '../search';
import { parseVoiceCommand, questionToSpeech, toSpeech } from '../voiceCommand';

const opts = ['Mars', 'Saturn', 'Uranus', 'Jupiter'];

describe('voice commands', () => {
  test.each([
    ['Option B.', 1], ['B,', 1], ['bee', 1], ['C.', 2], ['see', 2], ['D,', 3], ['Hey', 0], ['the answer is D', 3], ['Option the', 3],
    ['Jupiter', 3], ['I think it is Saturn', 1], ['option 2', 1], ['விடை பி', 1],
  ])('"%s" picks option %i', (said, option) => {
    expect(parseVoiceCommand(said, opts)).toEqual({ type: 'choose', option });
  });

  test.each([
    ['Next.', 'next'], ['skip this', 'next'], ['go back', 'previous'], ['Answer not known.', 'not_known'], ["I don't know", 'not_known'],
    ['mark for review.', 'mark'], ['repeat the question', 'repeat'], ['Submit test', 'submit'], ['அடுத்த கேள்வி', 'next'], ['விடை தெரியவில்லை', 'not_known'],
  ])('"%s" means %s', (said, type) => {
    expect(parseVoiceCommand(said, opts)?.type).toBe(type);
  });

  test('going to a question', () => {
    expect(parseVoiceCommand('Go to question 12.', opts)).toEqual({ type: 'go', question: 12 });
  });

  test('unclear speech does nothing', () => {
    expect(parseVoiceCommand('', opts)).toBeNull();
    expect(parseVoiceCommand('the', opts)).toBeNull();
    expect(parseVoiceCommand('Option B, option D, next, previous, not known, mark for review, repeat, submit.', opts)).toBeNull();
    expect(parseVoiceCommand('option E', opts)).toBeNull();
  });
});

test('questions are read out naturally', () => {
  expect(toSpeech('It is ________ now [cats and dogs].')).toBe('It is blank now cats and dogs.');
  expect(toSpeech('(a)-1, (b)-2')).toBe('a with 1, b with 2');
  expect(questionToSpeech(3, 'Largest planet?', ['Mars', 'Jupiter'])).toBe('Question 3. Largest planet? Option A. Mars. Option B. Jupiter.');
});

describe('progress', () => {
  const a = (question_id: string, status: Attempt['status'], answered_at: number, subject = 'Polity', trust: Attempt['trust'] = 'key_provided'): Attempt => ({ question_id, status, answered_at, subject, trust });

  test('a mistake stays until it is answered right, and skipping does not clear it', () => {
    const list = [a('1', 'wrong', 1), a('2', 'wrong', 2), a('1', 'correct', 3), a('2', 'unanswered', 4), a('3', 'wrong', 5, 'Polity', 'unverified')];
    expect(mistakeIds(list)).toEqual(['2']);
    expect(latestAnswers(list)).toHaveLength(2);
  });

  test('a subject is weak only with enough answers', () => {
    const few = Array.from({ length: 4 }, (_, i) => a(`f${i}`, 'wrong', i, 'Economy'));
    const many = Array.from({ length: 5 }, (_, i) => a(`m${i}`, i < 2 ? 'correct' : 'wrong', i, 'Polity'));
    expect(weakSubjects(subjectProgress([...few, ...many])).map((s) => [s.subject, s.accuracy])).toEqual([['Polity', 40]]);
  });

  test('daily activity covers the last seven days', () => {
    const now = new Date(2026, 11, 22, 10).getTime();
    const days = dailyActivity([a('1', 'correct', now), a('2', 'wrong', new Date(2026, 11, 20, 23, 59).getTime()), a('3', 'unanswered', now)], now);
    expect(days.map((d) => d.count)).toEqual([0, 0, 0, 0, 1, 0, 1]);
  });
});

describe('search text', () => {
  test('terms work in Tamil and English', () => {
    expect(searchTerms('நாம் வரும்போது, The Constitution!')).toEqual(['நாம்', 'வரும்போது', 'the', 'constitution']);
    expect(searchTerms('Which of the following is the Constitution', true)).toEqual(['constitution']);
  });
  test('highlighting keeps the whole text', () => {
    const parts = highlight('Right to constitutional (remedies)', ['constitutional', 'remedies']);
    expect(parts.map((p) => p.text).join('')).toBe('Right to constitutional (remedies)');
    expect(parts.filter((p) => p.hit).map((p) => p.text)).toEqual(['constitutional', 'remedies']);
  });
  test('a snippet surrounds the match', () => {
    const s = snippet(`${'filler '.repeat(60)}target word ${'after '.repeat(60)}`, ['target']);
    expect(s).toContain('target');
    expect(s.length).toBeLessThan(170);
  });
});
