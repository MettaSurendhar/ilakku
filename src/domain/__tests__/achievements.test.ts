import { type AchievementInput, evaluate } from '../achievements';
import type { Attempt } from '../progress';

const DAY = 86_400_000;
const NOON = new Date(2026, 11, 22, 12, 0, 0).getTime(); // a Tuesday
let n = 0;
const a = (status: Attempt['status'], at: number, subject = 'Tamil', id?: string): Attempt => ({ question_id: id ?? `q${n++}`, status, answered_at: at, subject, trust: 'key_provided' });
const base = (over: Partial<AchievementInput> = {}): AchievementInput => ({ attempts: [], sessions: [], subjects: ['Tamil', 'English'], goalDays: 5, ...over });
const get = (input: AchievementInput, key: string) => evaluate(input, NOON).find((x) => x.key === key)!;

describe('achievements', () => {
  it('starts with nothing earned', () => {
    expect(evaluate(base(), NOON).filter((x) => x.done)).toEqual([]);
  });

  it('counts questions answered, skipping unanswered ones', () => {
    const attempts = [...Array.from({ length: 50 }, (_, i) => a('wrong', NOON + i)), a('unanswered', NOON + 99)];
    expect(get(base({ attempts }), 'q50')).toMatchObject({ done: true, progress: '50 / 50' });
    expect(get(base({ attempts }), 'q200')).toMatchObject({ done: false, progress: '50 / 200' });
  });

  it('finds the longest run of right answers', () => {
    const attempts = [...Array.from({ length: 10 }, (_, i) => a('correct', NOON + i)), a('wrong', NOON + 20), a('correct', NOON + 30)];
    expect(get(base({ attempts }), 'run10').done).toBe(true);
    expect(get(base({ attempts }), 'run25').progress).toBe('10 / 25');
  });

  it('counts a comeback only when the latest answer is right after a wrong one', () => {
    const attempts = [a('wrong', NOON, 'Tamil', 'x'), a('correct', NOON + 1, 'Tamil', 'x'), a('correct', NOON + 2, 'Tamil', 'y'), a('correct', NOON + 3, 'Tamil', 'z'), a('wrong', NOON + 4, 'Tamil', 'z')];
    expect(get(base({ attempts }), 'comeback').value).toBe(1);
  });

  it('measures streaks across days', () => {
    const attempts = [0, 1, 2, 4].map((d) => a('correct', NOON - d * DAY));
    expect(get(base({ attempts }), 'streak3').done).toBe(true);
    expect(get(base({ attempts }), 'streak7').progress).toBe('3 / 7');
  });

  it('marks the firsts from finished tests only', () => {
    const t = { score: 10, max_score: 20, elapsed_ms: 1000, duration_sec: 600, by_voice: false };
    const sessions = [
      { ...t, mode: 'topic_quiz' as const, finished_at: NOON },
      { ...t, mode: 'year_paper' as const, finished_at: null },
      { ...t, mode: 'mixed_quiz' as const, finished_at: NOON, by_voice: true },
    ];
    const r = evaluate(base({ sessions }), NOON);
    expect(r.find((x) => x.key === 'first_quiz')?.done).toBe(true);
    expect(r.find((x) => x.key === 'first_voice')?.done).toBe(true);
    expect(r.find((x) => x.key === 'first_paper')?.done).toBe(false);
  });

  it('knows a mock over the cut-off, and a new personal best', () => {
    const m = (score: number, at: number) => ({ mode: 'full_mock' as const, finished_at: at, score, max_score: 300, elapsed_ms: 3 * 3600_000, duration_sec: 3 * 3600, by_voice: false });
    const input = base({ cutoff: 90, sessions: [m(80, NOON - DAY), m(120, NOON)] });
    expect(get(input, 'above_line')).toMatchObject({ done: true, progress: 'best 120 of 90' });
    expect(get(input, 'personal_best').done).toBe(true);
    expect(get(input, 'on_time').done).toBe(false);
  });

  it('only offers the cut-off one when the pattern has a cut-off', () => {
    expect(evaluate(base(), NOON).some((x) => x.key === 'above_line')).toBe(false);
  });

  it('wants 80% over 50 answers for a subject', () => {
    const attempts = Array.from({ length: 50 }, (_, i) => a(i < 41 ? 'correct' : 'wrong', NOON + i, 'English'));
    expect(get(base({ attempts }), 'master:English')).toMatchObject({ done: true, progress: '82% · 50 / 50' });
    expect(get(base({ attempts }), 'master:Tamil').done).toBe(false);
  });

  it('counts a steady week against the learner’s own goal', () => {
    const attempts = [0, 1, 2].map((d) => a('correct', NOON - d * DAY)); // Sun, Mon, Tue
    expect(get(base({ attempts, goalDays: 3 }), 'steady_week').done).toBe(false); // Sunday was last week
    expect(get(base({ attempts, goalDays: 2 }), 'steady_week').done).toBe(true);
  });
});
