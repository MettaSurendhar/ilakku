import type { ExamProfile, Question, SectionRule } from './types';

export function sectionMaxMarks(s: SectionRule): number {
  return round2(s.count * s.marks_per_q);
}

export function profileTotals(p: ExamProfile): { questions: number; marks: number } {
  return {
    questions: p.sections.reduce((n, s) => n + s.count, 0),
    marks: round2(p.sections.reduce((n, s) => n + sectionMaxMarks(s), 0)),
  };
}

export function negativeMarks(s: SectionRule): number {
  return s.marks_per_q * s.negative_fraction;
}

/** Returns a list of problems; empty means the profile is usable. */
export function validateProfile(p: ExamProfile): string[] {
  const errors: string[] = [];
  if (!p.key) errors.push('Profile key is missing.');
  if (!(p.duration_min > 0)) errors.push('Duration must be more than 0 minutes.');
  if (!p.sections.length) errors.push('At least one section is required.');
  const ids = new Set<string>();
  for (const s of p.sections) {
    if (ids.has(s.id)) errors.push(`Duplicate section id "${s.id}".`);
    ids.add(s.id);
    if (!Number.isInteger(s.count) || s.count < 1) errors.push(`${s.name}: question count must be a whole number of 1 or more.`);
    if (!(s.marks_per_q > 0)) errors.push(`${s.name}: marks per question must be more than 0.`);
    if (s.negative_fraction < 0 || s.negative_fraction > 1) errors.push(`${s.name}: negative marking must be between 0 and 1 of the question's marks.`);
    if ((s.type === 'mcq_single' || s.type === 'mcq_multi') && (s.options ?? 4) < 2) errors.push(`${s.name}: an MCQ needs at least 2 options.`);
    if (s.type === 'mcq_multi' && !s.multi_correct_rule) errors.push(`${s.name}: choose how multi-answer questions are marked.`);
  }
  const q = p.qualifying;
  if (q?.percent_min !== undefined && (q.percent_min < 0 || q.percent_min > 100)) errors.push('Qualifying percentage must be between 0 and 100.');
  if (q?.total_min_marks !== undefined && q.total_min_marks > profileTotals(p).marks) errors.push('Qualifying marks are higher than the paper total.');
  return errors;
}

/**
 * Which section of a profile a bank question belongs to: the first section of
 * the same type that lists the question's subject, or that accepts any subject.
 */
export function sectionFor(q: Question, p: ExamProfile): SectionRule | undefined {
  const sameType = p.sections.filter((s) => s.type === q.type);
  return (
    sameType.find((s) => s.subjects?.includes(q.subject)) ??
    sameType.find((s) => !s.subjects || s.subjects.length === 0)
  );
}

/** Subjects the candidate must choose between, e.g. General Tamil or General English. */
export function subjectChoices(p: ExamProfile): string[] {
  return [...new Set(p.sections.flatMap((s) => s.subject_choice ?? []))];
}

/** The chosen subject, or undefined when the profile offers no choice. */
export function chosenSubject(p: ExamProfile): string | undefined {
  return p.sections.find((s) => s.subject_choice)?.subjects?.[0];
}

/** Limits every section that offers a choice to the chosen subject. */
export function chooseSubject(p: ExamProfile, subject: string): ExamProfile {
  return {
    ...p,
    sections: p.sections.map((s) => (s.subject_choice?.includes(subject) ? { ...s, subjects: [subject] } : s)),
  };
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
