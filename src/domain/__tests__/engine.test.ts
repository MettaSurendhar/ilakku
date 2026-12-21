import { SEED_PROFILES, getSeedProfile } from '../../data/seed/profiles';
import { SAMPLE_QUESTIONS } from '../../data/seed/sampleQuestions';
import { G4_2025_LABEL, G4_2025_QUESTIONS } from '../../data/seed/tnpscG4_2025';
import { pauseClock, readClock, resumeClock } from '../clock';
import { buildPaper, listPaperLabels } from '../paperBuilder';
import { chooseSubject, chosenSubject, profileTotals, sectionFor, subjectChoices, validateProfile } from '../profile';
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

describe('test clock', () => {
  test('counts only the time the test is open', () => {
    let c = resumeClock({ elapsedMs: 0, runningSince: null }, 1000);
    c = pauseClock(c, 61_000);
    expect(readClock(c, 999_000_000)).toBe(60_000);
    c = resumeClock(c, 1_000_000_000);
    expect(readClock(c, 1_000_005_000)).toBe(65_000);
  });

  test('resuming twice and a clock moved backwards do not lose time', () => {
    const c = resumeClock({ elapsedMs: 500, runningSince: null }, 1000);
    expect(resumeClock(c, 9000)).toEqual(c);
    expect(readClock(c, 0)).toBe(500);
  });
});

describe('language choice', () => {
  const both = [
    ...Array.from({ length: 5 }, (_, i) => q({ id: `e${i}`, subject: 'General English' })),
    ...Array.from({ length: 5 }, (_, i) => q({ id: `t${i}`, subject: 'General Tamil' })),
  ];

  test('a mock uses only the chosen language', () => {
    expect(subjectChoices(g4)).toEqual(['General English', 'General Tamil']);
    for (const [lang, prefix] of [['General English', 'e'], ['General Tamil', 't']]) {
      const p = chooseSubject(g4, lang);
      expect(chosenSubject(p)).toBe(lang);
      const ids = buildPaper(p, both, { mode: 'full_mock', seed: 1 }).items.map((i) => i.question_id);
      expect(ids).toHaveLength(5);
      expect(ids.every((id) => id.startsWith(prefix))).toBe(true);
    }
  });

  test('profiles without a choice are unchanged', () => {
    expect(subjectChoices(gs1)).toEqual([]);
    expect(chooseSubject(gs1, 'General Tamil')).toEqual(gs1);
  });
});

test('a repeated question is in every paper it appeared in, at its own number', () => {
  const shared = q({ id: 's', subject: 'Geography', appearances: [{ paper_label: 'P1', q_no: 2 }, { paper_label: 'P2', q_no: 1 }] });
  const p1 = q({ id: 'a', subject: 'Geography', source: { kind: 'pyq', paper_label: 'P1', q_no: 1 } });
  const p2 = q({ id: 'b', subject: 'Geography', source: { kind: 'pyq', paper_label: 'P2', q_no: 2 } });
  const pool = [shared, p1, p2];
  expect(listPaperLabels(pool)).toEqual(['P2', 'P1']);
  const ids = (paperLabel: string) => buildPaper(g4, pool, { mode: 'year_paper', paperLabel }).items.map((i) => i.question_id);
  expect(ids('P1')).toEqual(['a', 's']);
  expect(ids('P2')).toEqual(['s', 'b']);
});

describe('TNPSC Group 4 2025 paper', () => {
  const byId = new Map(G4_2025_QUESTIONS.map((x) => [x.id, x]));

  test('fills the real pattern exactly, in order, with well-formed questions', () => {
    for (const x of G4_2025_QUESTIONS) {
      expect(x.stem.trim()).not.toBe('');
      expect(new Set(x.options).size).toBe(4);
      expect(x.correct_options!.length).toBeGreaterThan(0);
      expect(x.correct_options!.every((i) => i >= 0 && i < 4)).toBe(true);
    }
    const mock = buildPaper(g4, G4_2025_QUESTIONS, { mode: 'full_mock', seed: 1 });
    expect(mock.shortfalls).toEqual([]);
    const paper = buildPaper(g4, G4_2025_QUESTIONS, { mode: 'year_paper', paperLabel: G4_2025_LABEL });
    expect(paper.duration_sec).toBe(180 * 60);
    expect(paper.items.map((i) => byId.get(i.question_id)!.source.q_no)).toEqual(Array.from({ length: 200 }, (_, i) => i + 1));
  });

  test('answering from the key scores 300', () => {
    const paper = buildPaper(g4, G4_2025_QUESTIONS, { mode: 'year_paper', paperLabel: G4_2025_LABEL });
    const answers = Object.fromEntries(G4_2025_QUESTIONS.map((x) => [x.id, { selected: [x.correct_options![0]] }]));
    expect(summarise(paper, byId, answers, g4)).toMatchObject({ total_marks: 300, max_marks: 300, qualifying: { passed: true, exact: true } });
  });
});

describe('bank and custom exams', () => {
  test('bank prelims: 100 questions, 100 marks, a quarter off, five options', () => {
    const p = getSeedProfile('ibps_po_prelims')!;
    expect(validateProfile(p)).toEqual([]);
    expect(profileTotals(p)).toEqual({ questions: 100, marks: 100 });
    expect(p.sections.map((s) => [s.count, s.options, s.negative_fraction])).toEqual([[30, 5, 0.25], [35, 5, 0.25], [35, 5, 0.25]]);
    const wrong = scoreQuestion(q({ subject: 'Quantitative Aptitude', options: ['a', 'b', 'c', 'd', 'e'], correct_options: [4] }), { selected: [0] }, p.sections[1], p);
    expect(wrong.marks).toBe(-0.25);
  });
  test('words in a description find the exam', () => {
    expect(matchExam('IBPS PO 2027 prelims')[0]?.examId).toBe('ibps_po');
    expect(matchExam('SBI clerk junior associate')[0]?.examId).toBe('sbi_clerk');
    expect(matchExam('SSC CGL')[0]?.examId).toBe('custom');
  });
  test('every registry exam has its profiles', () => {
    for (const e of EXAM_REGISTRY) for (const st of e.stages) for (const k of st.profileKeys) expect(validateProfile(getSeedProfile(k)!)).toEqual([]);
  });
});
