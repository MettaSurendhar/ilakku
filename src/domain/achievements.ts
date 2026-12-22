// Achievements: what a learner has done, measured from their answers and tests. One set,
// shown in every theme under the theme's own name: milestones, badges, stickers or records.
// Pure functions, so the rules can be tested; the data layer saves what is earned.
import { type Attempt, levelFor, totalXp } from './progress';
import type { PaperMode, ResultStatus } from './types';

export type AchievementGroup = 'firsts' | 'questions' | 'accuracy' | 'mastery' | 'consistency' | 'levels' | 'exam';
export type Tier = 'bronze' | 'silver' | 'gold';

export interface AchievementInput {
  attempts: Attempt[];
  sessions: { mode: PaperMode; finished_at: number | null; score: number | null; max_score: number | null; elapsed_ms: number; duration_sec: number | null; by_voice: boolean }[];
  /** Subjects in the exam's question bank. */
  subjects: string[];
  /** Marks a full mock needs to pass, when the exam pattern says. */
  cutoff?: number;
  /** Days a week the learner aims to study. */
  goalDays: number;
}

export interface Achievement {
  key: string;
  group: AchievementGroup;
  tier: Tier;
  /** An Ionicons name. */
  icon: string;
  /** The default name, and other names for themes that speak differently. */
  name: string;
  names?: { iyal?: string; magil?: string; muthal?: string };
  /** A few words on what it takes. */
  about: string;
  value: number;
  target: number;
  done: boolean;
  /** Progress as text, such as "312 / 500" or "best 84%". */
  progress: string;
}

const ANSWERED: ResultStatus[] = ['correct', 'partial', 'wrong'];
const DAY = 86_400_000;
const dayStart = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
/** Monday of the week a time falls in. */
const weekStart = (t: number) => {
  const d = new Date(dayStart(t));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
};

/** The measures every rule reads, worked out once. */
function measure(input: AchievementInput, now: number) {
  const answered = input.attempts.filter((a) => ANSWERED.includes(a.status) && a.trust !== 'unverified').sort((a, b) => a.answered_at - b.answered_at);

  let run = 0;
  let longestRun = 0;
  for (const a of answered) {
    run = a.status === 'correct' ? run + 1 : 0;
    longestRun = Math.max(longestRun, run);
  }

  // A comeback: a question once answered wrong whose latest answer is right.
  const history = new Map<string, ResultStatus[]>();
  for (const a of answered) history.set(a.question_id, [...(history.get(a.question_id) ?? []), a.status]);
  let comebacks = 0;
  for (const h of history.values()) if (h[h.length - 1] === 'correct' && h.slice(0, -1).some((s) => s !== 'correct')) comebacks++;

  const days = [...new Set(answered.map((a) => dayStart(a.answered_at)))].sort((a, b) => a - b);
  let streak = 0;
  let longestStreak = 0;
  days.forEach((d, i) => {
    // Days a calendar day apart, allowing an hour either way for clock changes.
    streak = i > 0 && Math.abs(d - days[i - 1] - DAY) < 2 * 3_600_000 ? streak + 1 : 1;
    longestStreak = Math.max(longestStreak, streak);
  });

  const perWeek = new Map<number, number>();
  for (const d of days) perWeek.set(weekStart(d), (perWeek.get(weekStart(d)) ?? 0) + 1);
  const thisWeek = perWeek.get(weekStart(now)) ?? 0;
  const steadyWeeks = [...perWeek.entries()].filter(([, n]) => n >= input.goalDays).map(([w]) => w).sort((a, b) => a - b);
  let weeksRun = 0;
  let longestWeeksRun = 0;
  steadyWeeks.forEach((w, i) => {
    weeksRun = i > 0 && Math.abs(w - steadyWeeks[i - 1] - 7 * DAY) < 2 * 3_600_000 ? weeksRun + 1 : 1;
    longestWeeksRun = Math.max(longestWeeksRun, weeksRun);
  });

  const hours = answered.map((a) => new Date(a.answered_at).getHours());
  const finished = input.sessions.filter((s) => s.finished_at).sort((a, b) => (a.finished_at ?? 0) - (b.finished_at ?? 0));
  const share = (s: (typeof finished)[number]) => (s.max_score ? (s.score ?? 0) / s.max_score : 0);
  const mocks = finished.filter((s) => s.mode === 'full_mock' && s.max_score);
  let beatBest = false;
  mocks.forEach((m, i) => {
    if (i > 0 && (m.score ?? 0) > Math.max(...mocks.slice(0, i).map((x) => x.score ?? 0))) beatBest = true;
  });

  const bySubject = new Map<string, { answered: number; right: number }>();
  const latest = new Map<string, Attempt>();
  for (const a of answered) latest.set(a.question_id, a);
  for (const a of latest.values()) {
    const s = bySubject.get(a.subject) ?? { answered: 0, right: 0 };
    s.answered++;
    if (a.status === 'correct') s.right++;
    bySubject.set(a.subject, s);
  }

  return {
    answered: answered.length,
    longestRun,
    comebacks,
    longestStreak,
    thisWeek,
    longestWeeksRun,
    nightOwl: hours.some((h) => h >= 22 || h < 4),
    earlyBird: hours.some((h) => h >= 4 && h < 7),
    xp: totalXp(input.attempts),
    finished,
    firstQuiz: finished.length > 0,
    firstMock: mocks.length > 0,
    firstPaper: finished.some((s) => s.mode === 'year_paper'),
    byVoice: finished.some((s) => s.by_voice),
    perfect: finished.some((s) => s.max_score && (s.score ?? 0) >= s.max_score),
    bestShare: Math.max(0, ...finished.map(share)),
    bestMock: Math.max(0, ...mocks.map((m) => m.score ?? 0)),
    beatBest,
    // Ten minutes or more to spare on a full mock.
    spare: mocks.some((m) => m.duration_sec && m.elapsed_ms <= (m.duration_sec - 600) * 1000),
    bySubject,
  };
}

type Measures = ReturnType<typeof measure>;
type Def = Omit<Achievement, 'value' | 'done' | 'progress'> & { value: (m: Measures) => number; progress?: (v: number, target: number, m: Measures) => string };

const count = (v: number, t: number) => `${Math.min(v, t).toLocaleString()} / ${t.toLocaleString()}`;
const yes = (b: boolean) => (b ? 1 : 0);

function definitions(input: AchievementInput): Def[] {
  const defs: Def[] = [
    // Firsts
    { key: 'first_quiz', group: 'firsts', tier: 'bronze', icon: 'flag', name: 'First step', about: 'Your first quiz', target: 1, value: (m) => yes(m.firstQuiz) },
    { key: 'first_mock', group: 'firsts', tier: 'bronze', icon: 'timer', name: 'First mock', about: 'A full mock, start to end', target: 1, value: (m) => yes(m.firstMock) },
    { key: 'first_paper', group: 'firsts', tier: 'bronze', icon: 'document-text', name: 'Time traveller', names: { iyal: 'Past paper' }, about: 'A previous year’s paper', target: 1, value: (m) => yes(m.firstPaper) },
    { key: 'first_voice', group: 'firsts', tier: 'bronze', icon: 'mic', name: 'Speak up', names: { iyal: 'Out loud' }, about: 'A quiz taken by voice', target: 1, value: (m) => yes(m.byVoice) },
    { key: 'perfect', group: 'firsts', tier: 'gold', icon: 'star', name: 'Perfect', names: { iyal: 'All right' }, about: 'Every answer right in a test', target: 1, value: (m) => yes(m.perfect) },
    // Questions answered
    ...([
      [50, 'Warming up', 'bronze'],
      [200, 'Getting serious', 'silver'],
      [500, 'Question bank', 'gold'],
      [1000, 'Thousand club', 'gold'],
      [2500, 'Marathon', 'gold'],
      [5000, 'Legend', 'gold'],
    ] as const).map(([n, name, tier]): Def => ({ key: `q${n}`, group: 'questions', tier, icon: 'layers', name, names: { muthal: `${n.toLocaleString()} questions` }, about: `${n.toLocaleString()} questions answered`, target: n, value: (m) => m.answered, progress: count })),
    // Accuracy
    { key: 'run10', group: 'accuracy', tier: 'silver', icon: 'flash', name: 'On fire', names: { iyal: 'In the flow' }, about: '10 right in a row', target: 10, value: (m) => m.longestRun, progress: count },
    { key: 'run25', group: 'accuracy', tier: 'gold', icon: 'flash', name: 'Unstoppable', names: { iyal: 'Deep flow' }, about: '25 right in a row', target: 25, value: (m) => m.longestRun, progress: count },
    { key: 'sharp', group: 'accuracy', tier: 'silver', icon: 'ribbon', name: 'Sharp', about: 'A test at 90% or more', target: 90, value: (m) => Math.round(m.bestShare * 100), progress: (v) => `best ${v}%` },
    { key: 'comeback', group: 'accuracy', tier: 'silver', icon: 'refresh', name: 'Comeback', names: { iyal: 'Second chances' }, about: '25 old mistakes now right', target: 25, value: (m) => m.comebacks, progress: count },
    // Consistency
    ...([
      [3, 'bronze'],
      [7, 'silver'],
      [14, 'silver'],
      [30, 'gold'],
      [60, 'gold'],
      [100, 'gold'],
    ] as const).map(([n, tier]): Def => ({ key: `streak${n}`, group: 'consistency', tier, icon: 'flame', name: `${n}-day streak`, names: { iyal: n === 3 ? 'Three days running' : `${n} days running`, magil: `${n} days in a row` }, about: `Study ${n} days in a row`, target: n, value: (m) => m.longestStreak, progress: count })),
    { key: 'steady_week', group: 'consistency', tier: 'bronze', icon: 'calendar', name: 'Steady week', about: `${input.goalDays} study days in one week`, target: input.goalDays, value: (m) => (m.longestWeeksRun > 0 ? input.goalDays : m.thisWeek), progress: (v, t) => `${Math.min(v, t)} / ${t} days` },
    { key: 'steady_month', group: 'consistency', tier: 'gold', icon: 'calendar', name: 'Steady month', about: '4 steady weeks in a row', target: 4, value: (m) => m.longestWeeksRun, progress: (v, t) => `${Math.min(v, t)} / ${t} weeks` },
    { key: 'early_bird', group: 'consistency', tier: 'bronze', icon: 'sunny', name: 'Early bird', about: 'Study before 7 am', target: 1, value: (m) => yes(m.earlyBird) },
    { key: 'night_owl', group: 'consistency', tier: 'bronze', icon: 'moon', name: 'Night owl', about: 'Study after 10 pm', target: 1, value: (m) => yes(m.nightOwl) },
    // Levels
    ...([
      [3, 'bronze'],
      [5, 'silver'],
      [10, 'gold'],
      [20, 'gold'],
    ] as const).map(([n, tier]): Def => {
      const need = 50 * n * (n - 1);
      return { key: `level${n}`, group: 'levels', tier, icon: 'trending-up', name: `Level ${n}`, about: `${need.toLocaleString()} XP from answers`, target: need, value: (m) => m.xp, progress: (v, t) => `${Math.min(v, t).toLocaleString()} / ${t.toLocaleString()} XP` };
    }),
    // Exam ready
    { key: 'personal_best', group: 'exam', tier: 'silver', icon: 'podium', name: 'Personal best', about: 'Beat your best mock', target: 1, value: (m) => yes(m.beatBest) },
    { key: 'on_time', group: 'exam', tier: 'silver', icon: 'hourglass', name: 'Beat the clock', names: { iyal: 'On time' }, about: 'A mock with 10 minutes to spare', target: 1, value: (m) => yes(m.spare) },
  ];
  if (input.cutoff) {
    const cut = Math.round(input.cutoff);
    defs.push({ key: 'above_line', group: 'exam', tier: 'gold', icon: 'checkmark-done', name: 'Above the line', about: `A mock over the cut-off of ${cut}`, target: cut, value: (m) => m.bestMock, progress: (v) => `best ${Math.round(v)} of ${cut}` });
  }
  if (input.subjects.length > 1) {
    defs.push({
      key: 'all_rounder',
      group: 'exam',
      tier: 'silver',
      icon: 'apps',
      name: 'All-rounder',
      about: 'Every subject tried',
      target: input.subjects.length,
      value: (m) => input.subjects.filter((s) => m.bySubject.has(s)).length,
      progress: (v, t) => `${Math.min(v, t)} / ${t} subjects`,
    });
  }
  // Mastery: 80% right over 50 answers in a subject.
  for (const subject of input.subjects) {
    defs.push({
      key: `master:${subject}`,
      group: 'mastery',
      tier: 'gold',
      icon: 'school',
      name: `${subject} master`,
      names: { iyal: `Sure of ${subject}`, magil: `${subject} star` },
      about: `80% right over 50 ${subject} answers`,
      target: 50,
      value: (m) => {
        const s = m.bySubject.get(subject);
        return s && s.answered >= 50 && s.right / s.answered >= 0.8 ? 50 : Math.min(49, s?.answered ?? 0);
      },
      progress: (_v, _t, m) => {
        const s = m.bySubject.get(subject);
        return s ? `${Math.round((s.right / s.answered) * 100)}% · ${Math.min(s.answered, 50)} / 50` : '0 / 50';
      },
    });
  }
  return defs;
}

/** Every achievement for this exam, with how far along each one is. */
export function evaluate(input: AchievementInput, now: number): Achievement[] {
  const m = measure(input, now);
  return definitions(input).map(({ value, progress, ...d }) => {
    const v = value(m);
    return { ...d, value: v, done: v >= d.target, progress: (progress ?? ((x: number, t: number) => (t === 1 ? (x >= 1 ? 'Done' : 'Not yet') : count(x, t))))(v, d.target, m) };
  });
}

/** The level and XP, shared with the theme extras. */
export const levelOf = (attempts: Attempt[]) => levelFor(totalXp(attempts));

/** The name an achievement goes by in a theme. Seyal and Muthal mostly use the default. */
export const nameIn = (a: Achievement, theme: 'iyal' | 'seyal' | 'magil' | 'muthal') => (theme === 'seyal' ? a.name : (a.names?.[theme] ?? a.name));
