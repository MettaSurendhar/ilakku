import { profileTotals, sectionFor } from './profile';
import type { Difficulty, ExamProfile, Paper, PaperAppearance, PaperItem, PaperMode, Question, Shortfall } from './types';

export interface BuildOptions {
  mode: PaperMode;
  /** topic_quiz: limit to one subject. */
  subject?: string;
  /** topic_quiz / mixed_quiz: limit to one level. */
  difficulty?: Difficulty;
  /** topic_quiz / mixed_quiz: number of questions. */
  count?: number;
  /** year_paper: which paper label to load. */
  paperLabel?: string;
  /** custom: the questions to use (past mistakes, saved questions, a quiz made from a book). */
  ids?: string[];
  /** custom: name shown for the test. */
  title?: string;
  /** Seed for repeatable shuffles (tests). */
  seed?: number;
}

/** Small seeded PRNG so papers are reproducible in tests. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Seconds per question implied by the real exam, used to time partial papers. */
function secondsPerQuestion(p: ExamProfile): number {
  const { questions } = profileTotals(p);
  return (p.duration_min * 60) / Math.max(questions, 1);
}

/** Papers a question appeared in. Questions not loaded from the bank only have `source`. */
export function appearancesOf(q: Question): PaperAppearance[] {
  if (q.appearances) return q.appearances;
  const { paper_label, year, q_no } = q.source;
  return paper_label ? [{ paper_label, year, q_no }] : [];
}

export function listPaperLabels(pool: Question[]): string[] {
  const labels = new Set<string>();
  for (const q of pool) for (const a of appearancesOf(q)) labels.add(a.paper_label);
  return [...labels].sort().reverse();
}

export function listSubjects(pool: Question[], profile?: ExamProfile): string[] {
  const subjects = new Set<string>();
  for (const q of pool) if (!profile || sectionFor(q, profile)) subjects.add(q.subject);
  return [...subjects].sort();
}

/**
 * Builds a paper that follows the exam profile. Never calls AI: it only
 * selects from questions already in the bank.
 */
export function buildPaper(profile: ExamProfile, pool: Question[], opts: BuildOptions): Paper {
  const rand = mulberry32(opts.seed ?? Date.now() % 2147483647);
  const spq = secondsPerQuestion(profile);
  // Only questions that fit a section of this profile can be marked.
  const eligible = pool
    .map((q) => ({ q, section: sectionFor(q, profile) }))
    .filter((x): x is { q: Question; section: NonNullable<typeof x.section> } => !!x.section);

  const paper = (title: string, items: PaperItem[], shortfalls: Shortfall[], fullTime = false): Paper => ({
    mode: opts.mode,
    profile_key: profile.key,
    title,
    duration_sec: fullTime ? profile.duration_min * 60 : Math.max(60, Math.round(items.length * spq)),
    items,
    shortfalls,
  });

  switch (opts.mode) {
    case 'full_mock': {
      const items: PaperItem[] = [];
      const shortfalls: Shortfall[] = [];
      for (const section of profile.sections) {
        const inSection = shuffle(
          eligible.filter((x) => x.section.id === section.id),
          rand,
        ).slice(0, section.count);
        if (inSection.length < section.count) {
          shortfalls.push({ section_id: section.id, section_name: section.name, needed: section.count, available: inSection.length });
        }
        items.push(...inSection.map((x) => ({ question_id: x.q.id, section_id: section.id })));
      }
      return paper(`Full mock: ${profile.exam_name}, ${profile.paper}`, items, shortfalls, shortfalls.length === 0);
    }

    case 'year_paper': {
      const label = opts.paperLabel ?? '';
      const items = eligible
        .map((x) => ({ ...x, seen: appearancesOf(x.q).find((a) => a.paper_label === label) }))
        .filter((x) => x.seen)
        .sort((a, b) => (a.seen?.q_no ?? 0) - (b.seen?.q_no ?? 0))
        .map((x) => ({ question_id: x.q.id, section_id: x.section.id }));
      const { questions } = profileTotals(profile);
      const shortfalls: Shortfall[] =
        items.length < questions ? [{ section_id: '*', section_name: 'Whole paper', needed: questions, available: items.length }] : [];
      return paper(label, items, shortfalls, shortfalls.length === 0);
    }

    case 'custom': {
      const wanted = new Set(opts.ids);
      const picked = shuffle(eligible.filter((x) => wanted.has(x.q.id)), rand).slice(0, opts.count);
      return paper(opts.title ?? 'Practice', picked.map((x) => ({ question_id: x.q.id, section_id: x.section.id })), []);
    }

    case 'topic_quiz':
    case 'mixed_quiz': {
      const count = Math.max(1, opts.count ?? 10);
      let candidates = eligible;
      if (opts.mode === 'topic_quiz' && opts.subject) candidates = candidates.filter((x) => x.q.subject === opts.subject);
      if (opts.difficulty) candidates = candidates.filter((x) => x.q.difficulty === opts.difficulty);
      const picked = shuffle(candidates, rand).slice(0, count);
      const shortfalls: Shortfall[] =
        picked.length < count ? [{ section_id: '*', section_name: 'Quiz', needed: count, available: picked.length }] : [];
      const name =
        opts.mode === 'topic_quiz' && opts.subject ? `${opts.subject} quiz` : 'Mixed quiz';
      const level = opts.difficulty ? ` (${opts.difficulty})` : '';
      return paper(name + level, picked.map((x) => ({ question_id: x.q.id, section_id: x.section.id })), shortfalls);
    }
  }
}
