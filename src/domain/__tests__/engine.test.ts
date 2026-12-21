import { SEED_PROFILES, getSeedProfile } from '../../data/seed/profiles';
import { SAMPLE_QUESTIONS } from '../../data/seed/sampleQuestions';
import { buildPaper, listPaperLabels } from '../paperBuilder';
import { profileTotals, sectionFor, validateProfile } from '../profile';
import { EXAM_REGISTRY, matchExam } from '../registry';
import { normaliseAnswer, scoreQuestion, summarise } from '../scoring';
import type { ExamProfile, Question, SectionRule } from '../types';

const g4 = getSeedProfile('tnpsc_g4_written')!;
const gs1 = getSeedProfile('upsc_cse_prelims_gs1')!;
const csat = getSeedProfile('upsc_cse_prelims_csat')!;

describe('seed profiles', () => {
  test.each(SEED_PROFILES.map((p) => [p.key, p] as const))('%s is valid', (_k, p) => {
    expect(validateProfile(p)).toEqual([]);
  });

  test('totals match the published schemes', () => {
    expect(profileTotals(g4)).toEqual({ questions: 200, marks: 300 });
    expect(profileTotals(getSeedProfile('tnpsc_g1_prelims')!)).toEqual({ questions: 200, marks: 300 });
    expect(profileTotals(gs1)).toEqual({ questions: 100, marks: 200 });
    expect(profileTotals(csat)).toEqual({ questions: 80, marks: 200 });
  });

  test('every registry profile key exists', () => {
    for (const exam of EXAM_REGISTRY)
      for (const stage of exam.stages) for (const key of stage.profileKeys) expect(getSeedProfile(key)).toBeDefined();
  });

  test('every sample question fits a Group 4 section', () => {
    for (const q of SAMPLE_QUESTIONS) expect(sectionFor(q, g4)).toBeDefined();
  });
});

describe('exam matcher', () => {
  test.each([
    ['TNPSC Group 4 preparation', 'tnpsc_g4'],
    ['Preparing for group IV VAO', 'tnpsc_g4'],
    ['Group V exam', 'tnpsc_g4'],
    ['TNPSC Group 2A prelims', 'tnpsc_g2'],
    ['Group II mains', 'tnpsc_g2'],
    ['Group I deputy collector', 'tnpsc_g1'],
    ['UPSC CSE 2027 prelims with CSAT', 'upsc_cse'],
  ])('"%s" → %s', (text, id) => {
    expect(matchExam(text)[0]?.examId).toBe(id);
  });

  test('"group ii" does not match Group 1', () => {
    expect(matchExam('group ii').map((m) => m.examId)).not.toContain('tnpsc_g1');
  });
});

const rule = (over: Partial<SectionRule> = {}): SectionRule => ({
  id: 's',
  name: 'S',
  type: 'mcq_single',
  count: 1,
  marks_per_q: 2,
  negative_fraction: 1 / 3,
  options: 4,
  ...over,
});
const q = (over: Partial<Question> = {}): Question => ({
  id: 'q',
  type: 'mcq_single',
  stem: '?',
  options: ['a', 'b', 'c', 'd'],
  correct_options: [1],
  trust: 'key_provided',
  source: { kind: 'manual' },
  subject: 'X',
  difficulty: 'easy',
  ...over,
});
const none = {};

describe('scoreQuestion', () => {
  test('single answer: correct, wrong with UPSC negative, blank', () => {
    expect(scoreQuestion(q(), { selected: [1] }, rule(), none)).toMatchObject({ status: 'correct', marks: 2 });
    const w = scoreQuestion(q(), { selected: [0] }, rule(), none);
    expect(w.status).toBe('wrong');
    expect(w.marks).toBeCloseTo(-2 / 3, 6);
    expect(scoreQuestion(q(), {}, rule(), none)).toMatchObject({ status: 'unanswered', marks: 0 });
  });

  test('single answer: two options marked counts as wrong', () => {
    expect(scoreQuestion(q(), { selected: [1, 2] }, rule(), none)).toMatchObject({ status: 'wrong' });
  });

  test('CSAT negative is 0.83', () => {
    expect(scoreQuestion(q(), { selected: [3] }, rule({ marks_per_q: 2.5 }), none).marks).toBeCloseTo(-0.8333, 4);
  });

  test('no negative marking for TNPSC', () => {
    expect(scoreQuestion(q(), { selected: [3] }, rule({ marks_per_q: 1.5, negative_fraction: 0 }), none).marks).toBe(0);
  });

  test('answer not known scores zero and is not a blank', () => {
    expect(scoreQuestion(q(), { not_known: true }, rule(), { unanswered_penalty: 1 })).toMatchObject({ status: 'not_known', marks: 0 });
    expect(scoreQuestion(q(), {}, rule(), { unanswered_penalty: 1 })).toMatchObject({ status: 'unanswered', marks: -1 });
  });

  test('multi answer, all or nothing', () => {
    const mq = q({ type: 'mcq_multi', correct_options: [0, 2] });
    const r = rule({ type: 'mcq_multi', multi_correct_rule: 'all_or_nothing', negative_fraction: 0.5 });
    expect(scoreQuestion(mq, { selected: [2, 0] }, r, none)).toMatchObject({ status: 'correct', marks: 2 });
    expect(scoreQuestion(mq, { selected: [0] }, r, none)).toMatchObject({ status: 'wrong', marks: -1 });
  });

  test('multi answer, partial credit without wrong picks', () => {
    const mq = q({ type: 'mcq_multi', correct_options: [0, 1, 2, 3] });
    const r = rule({ type: 'mcq_multi', multi_correct_rule: 'partial_no_wrong', marks_per_q: 4, negative_fraction: 0.5 });
    expect(scoreQuestion(mq, { selected: [0, 1, 2] }, r, none)).toMatchObject({ status: 'partial', marks: 3 });
    const mq2 = q({ type: 'mcq_multi', correct_options: [0, 1] });
    expect(scoreQuestion(mq2, { selected: [0, 3] }, r, none)).toMatchObject({ status: 'wrong', marks: -2 });
  });

  test('fill in the blank is case and punctuation tolerant', () => {
    const fq = q({ type: 'fill_blank', options: undefined, correct_options: undefined, accepted_answers: ['Mitochondria', 'mitochondrion'] });
    const r = rule({ type: 'fill_blank', negative_fraction: 0 });
    expect(scoreQuestion(fq, { text: '  MITOCHONDRION. ' }, r, none).status).toBe('correct');
    expect(scoreQuestion(fq, { text: 'ribosome' }, r, none).status).toBe('wrong');
    expect(normaliseAnswer('The  Ganga!')).toBe('the ganga');
  });

  test('descriptive answers wait for grading and are not counted', () => {
    const lq = q({ type: 'long_answer', options: undefined });
    expect(scoreQuestion(lq, { text: 'essay' }, rule({ type: 'long_answer' }), none)).toMatchObject({ status: 'pending_review', counted: false });
  });

  test('unverified questions are marked but not counted', () => {
    const r = scoreQuestion(q({ trust: 'unverified' }), { selected: [1] }, rule(), none);
    expect(r).toMatchObject({ status: 'correct', counted: false, marks: 0 });
  });
});

describe('buildPaper + summarise', () => {
  const pool = SAMPLE_QUESTIONS;
  const byId = new Map(pool.map((x) => [x.id, x]));

  test('full mock follows section order and reports shortfalls', () => {
    const paper = buildPaper(g4, pool, { mode: 'full_mock', seed: 1 });
    expect(paper.shortfalls.map((s) => s.section_id)).toEqual(['part_a_language', 'part_b_gs', 'part_b_aptitude']);
    const order = paper.items.map((i) => i.section_id);
    expect(order.indexOf('part_b_aptitude')).toBeGreaterThan(order.lastIndexOf('part_b_gs'));
    expect(paper.items).toHaveLength(pool.length);
    // Time scales with the number of questions: 180 min / 200 q = 54 s each.
    expect(paper.duration_sec).toBe(Math.round(pool.length * 54));
  });

  test('full mock with a full bank uses the real duration', () => {
    const big: Question[] = [];
    for (let i = 0; i < 100; i++) big.push(q({ id: `l${i}`, subject: 'General English' }));
    for (let i = 0; i < 75; i++) big.push(q({ id: `g${i}`, subject: 'Geography' }));
    for (let i = 0; i < 25; i++) big.push(q({ id: `a${i}`, subject: 'Aptitude & Mental Ability' }));
    const paper = buildPaper(g4, big, { mode: 'full_mock', seed: 2 });
    expect(paper.shortfalls).toEqual([]);
    expect(paper.duration_sec).toBe(180 * 60);
    const all = Object.fromEntries(big.map((x) => [x.id, { selected: [1] }]));
    const s = summarise(paper, new Map(big.map((x) => [x.id, x])), all, g4);
    expect(s.total_marks).toBe(300);
    expect(s.qualifying).toMatchObject({ passed: true, exact: true });
  });

  test('topic quiz filters by subject and difficulty and is repeatable', () => {
    const a = buildPaper(g4, pool, { mode: 'topic_quiz', subject: 'Indian Polity', count: 3, seed: 7 });
    const b = buildPaper(g4, pool, { mode: 'topic_quiz', subject: 'Indian Polity', count: 3, seed: 7 });
    expect(a.items).toEqual(b.items);
    expect(a.items.every((i) => byId.get(i.question_id)!.subject === 'Indian Polity')).toBe(true);
    const easy = buildPaper(g4, pool, { mode: 'mixed_quiz', difficulty: 'hard', count: 10, seed: 3 });
    expect(easy.items.every((i) => byId.get(i.question_id)!.difficulty === 'hard')).toBe(true);
    expect(easy.shortfalls).toHaveLength(1);
  });

  test('year paper keeps question-number order', () => {
    expect(listPaperLabels(pool)).toEqual(['Demo Set B', 'Demo Set A']);
    const paper = buildPaper(g4, pool, { mode: 'year_paper', paperLabel: 'Demo Set A', seed: 1 });
    const nos = paper.items.map((i) => byId.get(i.question_id)!.source.q_no!);
    expect(nos).toEqual([...nos].sort((x, y) => x - y));
  });

  test('summary excludes unverified questions from the score', () => {
    const paper = buildPaper(g4, pool, { mode: 'year_paper', paperLabel: 'Demo Set A', seed: 1 });
    const answers = Object.fromEntries(
      paper.items.map((i) => [i.question_id, { selected: byId.get(i.question_id)!.correct_options }]),
    );
    const s = summarise(paper, byId, answers, g4);
    const unverified = paper.items.filter((i) => byId.get(i.question_id)!.trust === 'unverified').length;
    expect(unverified).toBeGreaterThan(0);
    expect(s.max_marks).toBe((paper.items.length - unverified) * 1.5);
    expect(s.total_marks).toBe(s.max_marks);
    expect(s.accuracy).toBe(100);
    expect(s.qualifying?.exact).toBe(false);
  });

  test('UPSC GS I with all wrong goes negative', () => {
    const qs: Question[] = Array.from({ length: 3 }, (_, i) => q({ id: `u${i}`, subject: 'Indian Polity' }));
    const paper = buildPaper(gs1, qs, { mode: 'mixed_quiz', count: 3, seed: 1 });
    const s = summarise(paper, new Map(qs.map((x) => [x.id, x])), Object.fromEntries(qs.map((x) => [x.id, { selected: [0] }])), gs1);
    expect(s.total_marks).toBe(-2);
  });

  test('CSAT qualifying uses 33%', () => {
    const qs: Question[] = Array.from({ length: 3 }, (_, i) => q({ id: `c${i}`, subject: 'Aptitude & Mental Ability' }));
    const paper = buildPaper(csat as ExamProfile, qs, { mode: 'mixed_quiz', count: 3, seed: 1 });
    const map = new Map(qs.map((x) => [x.id, x]));
    const one = summarise(paper, map, { c0: { selected: [1] } }, csat);
    expect(one.percent).toBe(33.33);
    expect(one.qualifying).toMatchObject({ passed: true });
  });
});
