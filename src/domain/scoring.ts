import { negativeMarks, round2 } from './profile';
import type {
  ExamProfile,
  Paper,
  Question,
  QuestionResult,
  Response,
  SectionRule,
  SectionSummary,
  SessionSummary,
} from './types';

/** Normalises free text for fill-in-the-blank matching. */
export function normaliseAnswer(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[.,;:!?'"()\[\]{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isBlank(r: Response | undefined): boolean {
  if (!r) return true;
  if (r.not_known) return false;
  const noSel = !r.selected || r.selected.length === 0;
  const noText = !r.text || r.text.trim() === '';
  return noSel && noText;
}

/** Scores one question under its section's rules. Pure function. */
export function scoreQuestion(
  q: Question,
  response: Response | undefined,
  rule: SectionRule,
  profile: Pick<ExamProfile, 'unanswered_penalty'>,
): QuestionResult {
  const max = rule.marks_per_q;
  const neg = negativeMarks(rule);
  const trusted = q.trust !== 'unverified';
  const base = { question_id: q.id, section_id: rule.id, max_marks: max };

  const out = (status: QuestionResult['status'], marks: number, counted = trusted): QuestionResult => ({
    ...base,
    status,
    // Kept exact; totals are rounded once so 1/3 deductions add up correctly.
    marks: counted && marks !== 0 ? marks : 0,
    counted,
  });

  // Imported questions wait here until an answer key is added.
  const isMcq = q.type === 'mcq_single' || q.type === 'mcq_multi';
  if (isMcq && !q.correct_options?.length) return out(isBlank(response) ? 'unanswered' : 'pending_review', 0, false);

  if (response?.not_known) return out('not_known', 0);
  if (isBlank(response)) return out('unanswered', -(profile.unanswered_penalty ?? 0));

  switch (q.type) {
    case 'mcq_single': {
      const sel = response!.selected ?? [];
      const correct = q.correct_options ?? [];
      // Marking more than one option on a single-answer question is wrong.
      if (sel.length === 1 && correct.includes(sel[0])) return out('correct', max);
      return out('wrong', -neg);
    }
    case 'mcq_multi': {
      const sel = new Set(response!.selected ?? []);
      const correct = new Set(q.correct_options ?? []);
      const wrongPicked = [...sel].some((i) => !correct.has(i));
      const rightPicked = [...sel].filter((i) => correct.has(i)).length;
      if (wrongPicked) return out('wrong', -neg);
      if (rightPicked === correct.size) return out('correct', max);
      if ((rule.multi_correct_rule ?? 'all_or_nothing') === 'partial_no_wrong') {
        return out('partial', (max * rightPicked) / correct.size);
      }
      return out('wrong', -neg);
    }
    case 'fill_blank': {
      const given = normaliseAnswer(response!.text ?? '');
      const ok = (q.accepted_answers ?? []).some((a) => normaliseAnswer(a) === given);
      return ok ? out('correct', max) : out('wrong', -neg);
    }
    case 'short_answer':
    case 'long_answer':
      // Graded later by the rubric grader; not counted until then.
      return out('pending_review', 0, false);
  }
}

export function summarise(
  paper: Paper,
  questions: Map<string, Question>,
  responses: Record<string, Response>,
  profile: ExamProfile,
): SessionSummary {
  const rules = new Map(profile.sections.map((s) => [s.id, s]));
  const results: QuestionResult[] = [];
  const sections = new Map<string, SectionSummary>();

  for (const item of paper.items) {
    const q = questions.get(item.question_id);
    const rule = rules.get(item.section_id);
    if (!q || !rule) continue;
    const r = scoreQuestion(q, responses[q.id], rule, profile);
    results.push(r);

    let s = sections.get(rule.id);
    if (!s) {
      s = {
        section_id: rule.id,
        name: rule.name,
        marks: 0,
        max_marks: 0,
        correct: 0,
        partial: 0,
        wrong: 0,
        unanswered: 0,
        not_known: 0,
        pending_review: 0,
        uncounted: 0,
        min_qualifying_marks: rule.min_qualifying_marks,
      };
      sections.set(rule.id, s);
    }
    s[r.status] += 1;
    if (r.counted) {
      s.marks += r.marks;
      s.max_marks += r.max_marks;
    } else {
      s.uncounted += 1;
    }
  }

  const sectionList = [...sections.values()].map((s) => ({ ...s, marks: round2(s.marks), max_marks: round2(s.max_marks) }));
  const counted = results.filter((r) => r.counted);
  const total = round2(counted.reduce((n, r) => n + r.marks, 0));
  const max = round2(counted.reduce((n, r) => n + r.max_marks, 0));
  const attempted = results.filter((r) => ['correct', 'partial', 'wrong'].includes(r.status)).length;
  const right = results.filter((r) => r.status === 'correct').length;
  const exact = (paper.mode === 'full_mock' || paper.mode === 'year_paper') && paper.shortfalls.length === 0;

  for (const s of sectionList) {
    if (s.min_qualifying_marks !== undefined) {
      s.qualified = exact
        ? s.marks >= s.min_qualifying_marks
        : s.max_marks > 0 && s.marks / s.max_marks >= s.min_qualifying_marks / sectionFullMarks(profile, s.section_id);
    }
  }

  const summary: SessionSummary = {
    total_marks: total,
    max_marks: max,
    percent: max > 0 ? round2((total / max) * 100) : 0,
    accuracy: attempted > 0 ? round2((right / attempted) * 100) : 0,
    attempted,
    total_questions: results.length,
    sections: sectionList,
    results,
  };

  const q = profile.qualifying;
  if (q && max > 0) {
    const fullMarks = profile.sections.reduce((n, s) => n + s.count * s.marks_per_q, 0);
    if (q.percent_min !== undefined) {
      summary.qualifying = {
        rule: `At least ${q.percent_min}% of marks`,
        passed: summary.percent >= q.percent_min,
        exact,
      };
    } else if (q.total_min_marks !== undefined) {
      const passed = exact ? total >= q.total_min_marks : total / max >= q.total_min_marks / fullMarks;
      summary.qualifying = {
        rule: `At least ${q.total_min_marks} of ${round2(fullMarks)} marks`,
        passed,
        exact,
      };
    }
  }
  // Missing a section's own minimum fails the paper, whatever the total.
  const failed = sectionList.find((s) => s.qualified === false);
  if (summary.qualifying && failed) {
    summary.qualifying.passed = false;
    summary.qualifying.rule += `, and ${failed.min_qualifying_marks} in ${failed.name.split(':')[0]}`;
  }
  return summary;
}

function sectionFullMarks(p: ExamProfile, sectionId: string): number {
  const s = p.sections.find((x) => x.id === sectionId);
  return s ? s.count * s.marks_per_q : 1;
}
