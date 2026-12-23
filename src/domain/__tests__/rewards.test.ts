import { type Attempt, dayStreak, levelFor, today, totalXp } from '../progress';

const NOON = new Date(2026, 11, 22, 12, 0, 0).getTime();
const DAY = 86_400_000;
const a = (status: Attempt['status'], at: number, subject = 'Tamil', trust: Attempt['trust'] = 'key_provided'): Attempt => ({ question_id: `q${at}`, status, answered_at: at, subject, trust });

describe('totalXp', () => {
  it('gives 10 for right, 5 for partly right, 2 for wrong, nothing for skipped or unverified', () => {
    expect(totalXp([a('correct', 1), a('partial', 2), a('wrong', 3), a('unanswered', 4), a('correct', 5, 'Tamil', 'unverified')])).toBe(17);
  });
});

describe('levelFor', () => {
  it('starts at level 1 and needs 100 XP for level 2', () => {
    expect(levelFor(0)).toEqual({ level: 1, into: 0, needed: 100 });
    expect(levelFor(99)).toEqual({ level: 1, into: 99, needed: 100 });
    expect(levelFor(100)).toEqual({ level: 2, into: 0, needed: 200 });
  });
  it('makes each level take longer', () => {
    expect(levelFor(300).level).toBe(3);
    expect(levelFor(650)).toEqual({ level: 4, into: 50, needed: 400 });
  });
});

describe('today', () => {
  it('counts only today, and finds the longest run of right answers', () => {
    const list = [a('correct', NOON - DAY), a('correct', NOON + 1), a('correct', NOON + 2), a('wrong', NOON + 3), a('correct', NOON + 4), a('correct', NOON + 5), a('correct', NOON + 6)];
    expect(today(list, NOON + 10)).toMatchObject({ answered: 6, correct: 5, bestRun: 3 });
  });
});

describe('dayStreak', () => {
  it('counts days in a row up to today', () => {
    expect(dayStreak([a('wrong', NOON), a('correct', NOON - DAY), a('correct', NOON - 2 * DAY), a('correct', NOON - 4 * DAY)], NOON)).toBe(3);
  });
  it('keeps yesterday’s streak alive before the first answer of today', () => {
    expect(dayStreak([a('correct', NOON - DAY), a('correct', NOON - 2 * DAY)], NOON)).toBe(2);
  });
  it('is 0 after a missed day', () => {
    expect(dayStreak([a('correct', NOON - 2 * DAY)], NOON)).toBe(0);
  });
});
