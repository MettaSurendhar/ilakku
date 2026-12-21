import type { ResultStatus, TrustLevel } from './types';

// What a learner's past answers say about them. Pure functions over attempts.

export interface Attempt {
  question_id: string;
  status: ResultStatus;
  answered_at: number;
  subject: string;
  trust: TrustLevel;
}

export interface SubjectProgress {
  subject: string;
  answered: number;
  correct: number;
  /** Share right, 0 to 100. */
  accuracy: number;
}

/** Fewer answers than this say little, so the subject is not called strong or weak yet. */
export const MIN_ANSWERS = 5;
export const WEAK_BELOW = 60;

const ANSWERED: ResultStatus[] = ['correct', 'partial', 'wrong'];
const isAnswered = (a: Attempt) => ANSWERED.includes(a.status) && a.trust !== 'unverified';

/** The latest answer to each question; skipping a question later does not hide an earlier answer. */
export function latestAnswers(attempts: Attempt[]): Attempt[] {
  const latest = new Map<string, Attempt>();
  for (const a of attempts) if (isAnswered(a)) latest.set(a.question_id, a);
  return [...latest.values()];
}

/** Questions whose latest answer was wrong, most recent first. Getting one right later removes it. */
export function mistakeIds(attempts: Attempt[]): string[] {
  return latestAnswers(attempts)
    .filter((a) => a.status !== 'correct')
    .sort((a, b) => b.answered_at - a.answered_at)
    .map((a) => a.question_id);
}

/** Accuracy per subject from the latest answers, weakest first. */
export function subjectProgress(attempts: Attempt[]): SubjectProgress[] {
  const by = new Map<string, SubjectProgress>();
  for (const a of latestAnswers(attempts)) {
    const s = by.get(a.subject) ?? { subject: a.subject, answered: 0, correct: 0, accuracy: 0 };
    s.answered += 1;
    if (a.status === 'correct') s.correct += 1;
    by.set(a.subject, s);
  }
  return [...by.values()]
    .map((s) => ({ ...s, accuracy: Math.round((s.correct / s.answered) * 100) }))
    .sort((a, b) => a.accuracy - b.accuracy || b.answered - a.answered);
}

export function weakSubjects(progress: SubjectProgress[]): SubjectProgress[] {
  return progress.filter((s) => s.answered >= MIN_ANSWERS && s.accuracy < WEAK_BELOW);
}

const dayKey = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** Questions answered on each of the last `days` days, oldest first. */
export function dailyActivity(attempts: Attempt[], now: number, days = 7): { day: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const a of attempts) if (ANSWERED.includes(a.status)) counts.set(dayKey(a.answered_at), (counts.get(dayKey(a.answered_at)) ?? 0) + 1);
  const today = new Date(dayKey(now));
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1 - i)).getTime();
    return { day, count: counts.get(day) ?? 0 };
  });
}
