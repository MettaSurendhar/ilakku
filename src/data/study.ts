import type { SQLiteDatabase } from 'expo-sqlite';
import type { AiExplanation, Difficulty, Question } from '../domain/types';
import { isTamil } from '../domain/voiceCommand';
import { type GradeResult, type LibraryDoc, type PageHit, searchPages } from './library';
import { addQuestions, newId, updateQuestion } from './repo';
import { aiExplain, aiGenerate, aiGrade, type Passage } from './server';
import { track } from './usage';

// AI features that lean on the user's own books. The phone finds the pages, so
// the server never needs to keep them.

const toPassage = (h: PageHit): Passage => ({ title: h.title, page: h.page, text: h.text });
const cite = (hits: PageHit[], used: number[]) => used.map((i) => ({ document_id: hits[i].document_id, title: hits[i].title, page: hits[i].page }));

export async function explainQuestion(db: SQLiteDatabase, workspaceId: string, q: Question): Promise<Question> {
  const answer = (q.correct_options ?? []).map((i) => q.options?.[i]).join(' ');
  const hits = await searchPages(db, workspaceId, `${answer} ${q.stem} ${(q.options ?? []).join(' ')}`, { kind: 'book', limit: 3 });
  track('ai_used', { kind: 'explain' });
  const r = await aiExplain({
    question: { stem: q.stem, options: q.options, correct: q.correct_options, answer: q.accepted_answers?.join(' or ') ?? q.model_answer },
    passages: hits.map(toPassage),
    lang: isTamil(q.stem) && !/[a-z]{4}/i.test(q.stem) ? 'tam' : 'eng',
  });
  const ai_explanation: AiExplanation = { text: r.explanation, citations: cite(hits, r.used), key_doubt: r.keyLooksWrong || undefined };
  const next = { ...q, ai_explanation };
  await updateQuestion(db, next);
  return next;
}

/** Makes questions from pages of a book. Each one quotes the page that proves its answer. */
export async function quizFromPages(
  db: SQLiteDatabase,
  doc: LibraryDoc,
  pages: { page: number; text: string }[],
  opts: { count: number; difficulty?: Difficulty; subjects: string[] },
): Promise<string[]> {
  // The free limit allows about three full pages in one request, so long ranges are sampled evenly.
  const usable = pages.filter((p) => p.text.length > 150);
  const step = Math.max(1, usable.length / 3);
  const picked = Array.from({ length: Math.min(3, usable.length) }, (_, i) => usable[Math.floor(i * step)]);
  track('ai_used', { kind: 'quiz_from_book' });
  const { questions } = await aiGenerate({
    passages: picked.map((p) => ({ title: doc.title, page: p.page, text: p.text })),
    count: opts.count,
    difficulty: opts.difficulty,
    subjects: opts.subjects,
    lang: doc.lang !== 'eng' && picked.some((p) => (p.text.match(/[\u0B80-\u0BFF]/g)?.length ?? 0) > p.text.length / 3) ? 'tam' : 'eng',
  });
  const batch = newId();
  const made = questions.map((g, i): Question => ({
    id: `gen:${batch}:${i}`,
    type: 'mcq_single',
    stem: g.stem,
    options: g.options,
    correct_options: [g.answer],
    trust: 'derived_grounded',
    source: { kind: 'generated', document_id: doc.id, page: picked[g.source].page },
    subject: g.subject,
    difficulty: g.difficulty,
    explanation: g.explanation,
    citation: { kind: 'book', title: doc.title, locator: `${doc.unit} ${picked[g.source].page}`, excerpt: g.quote, document_id: doc.id, page: picked[g.source].page },
  }));
  await addQuestions(db, doc.workspace_id, made);
  return made.map((q) => `${doc.workspace_id}:${q.id}`);
}

export async function gradeAnswer(db: SQLiteDatabase, workspaceId: string, question: string, maxMarks: number, answer: string): Promise<GradeResult> {
  const hits = await searchPages(db, workspaceId, question, { kind: 'book', limit: 2 });
  track('ai_used', { kind: 'grade_answer' });
  const { used, ...r } = await aiGrade({ question, maxMarks, answer, passages: hits.map(toPassage), lang: isTamil(answer) ? 'tam' : 'eng' });
  return { ...r, citations: cite(hits, used) };
}
