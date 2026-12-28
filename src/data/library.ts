import type { SQLiteDatabase } from 'expo-sqlite';
import { appearancesOf } from '../domain/paperBuilder';
import { searchTerms } from '../domain/search';
import type { Question } from '../domain/types';
import { hasSearchIndex } from './db';
import { getQuestionsByIds, listQuestions, newId, updateQuestion } from './repo';
import { inTransaction } from './tx';

// Imported files. Only their text is kept, page by page, never the file itself.

export type DocKind = 'paper' | 'key' | 'book';
export type DocStatus = 'importing' | 'paused' | 'ready' | 'failed';

export interface AnswerKey {
  page: number;
  title: string;
  /** Question number → accepted options, e.g. "C", "BC", "ABCD". */
  answers: Record<string, string>;
  /** Numbers whose answer a person should compare with the original. */
  check: number[];
}

export interface LibraryDoc {
  id: string;
  workspace_id: string;
  kind: DocKind;
  /** Name of the original file, so the user can find it again. */
  file_name: string;
  title: string;
  status: DocStatus;
  pages_total: number | null;
  /** What a page is called: page, slide, or part (Word files have no fixed pages). */
  unit: string;
  lang: string;
  year: number | null;
  created_at: number;
  job_id: string | null;
  job_pages: number;
  job_questions: number;
  progress: number;
  message: string | null;
  retry_at: number | null;
  keys: AnswerKey[];
  last_page: number | null;
  opened_at: number | null;
  questions: number;
}

type DocRow = Omit<LibraryDoc, 'keys'> & { keys_json: string | null };
const toDoc = ({ keys_json, ...r }: DocRow): LibraryDoc => ({ ...r, keys: keys_json ? JSON.parse(keys_json) : [] });

const DOC_QUERY = `
  SELECT d.*, (SELECT COUNT(*) FROM questions q WHERE q.document_id = d.id) AS questions FROM documents d`;

export async function listDocs(db: SQLiteDatabase, workspaceId: string): Promise<LibraryDoc[]> {
  const rows = await db.getAllAsync<DocRow>(
    `${DOC_QUERY} WHERE d.workspace_id = ? ORDER BY COALESCE(d.opened_at, d.created_at) DESC`, workspaceId,
  );
  return rows.map(toDoc);
}

export async function getDoc(db: SQLiteDatabase, id: string): Promise<LibraryDoc | null> {
  const r = await db.getFirstAsync<DocRow>(`${DOC_QUERY} WHERE d.id = ?`, id);
  return r ? toDoc(r) : null;
}

/** Imports still being read by the server, in every workspace. */
export async function listActiveDocs(db: SQLiteDatabase): Promise<LibraryDoc[]> {
  return (await db.getAllAsync<DocRow>(`${DOC_QUERY} WHERE d.job_id IS NOT NULL AND d.status IN ('importing', 'paused')`)).map(toDoc);
}

export async function createDoc(
  db: SQLiteDatabase,
  d: { workspace_id: string; kind: DocKind; file_name: string; title: string; lang: string; year: number | null; job_id: string },
): Promise<string> {
  const id = newId('doc_');
  await db.runAsync(
    `INSERT INTO documents (id, workspace_id, kind, file_name, title, status, lang, year, job_id, created_at)
     VALUES (?, ?, ?, ?, ?, 'importing', ?, ?, ?, ?)`,
    id, d.workspace_id, d.kind, d.file_name, d.title, d.lang, d.year, d.job_id, Date.now(),
  );
  return id;
}

export async function deleteDoc(db: SQLiteDatabase, id: string, withQuestions: boolean): Promise<void> {
  await inTransaction(db, async () => {
    if (withQuestions) await db.runAsync('DELETE FROM questions WHERE document_id = ?', id);
    await db.runAsync('DELETE FROM documents WHERE id = ?', id);
  });
}

export async function rememberPage(db: SQLiteDatabase, id: string, page: number): Promise<void> {
  await db.runAsync('UPDATE documents SET last_page = ?, opened_at = ? WHERE id = ?', page, Date.now(), id);
}

export interface DocPage {
  page: number;
  text: string;
  scanned: boolean;
}

export async function listPages(db: SQLiteDatabase, documentId: string): Promise<DocPage[]> {
  const rows = await db.getAllAsync<{ page: number; text: string; scanned: number }>(
    'SELECT page, text, scanned FROM document_pages WHERE document_id = ? ORDER BY page', documentId,
  );
  return rows.map((r) => ({ ...r, scanned: !!r.scanned }));
}

// ---------- Search ----------

export interface PageHit {
  document_id: string;
  title: string;
  kind: DocKind;
  unit: string;
  page: number;
  text: string;
}

/** Finds pages containing the words, best match first. `all` requires every word. */
export async function searchPages(
  db: SQLiteDatabase,
  workspaceId: string,
  query: string,
  opts: { all?: boolean; kind?: DocKind; documentId?: string; limit?: number } = {},
): Promise<PageHit[]> {
  const terms = searchTerms(query, !opts.all);
  if (!terms.length) return [];
  const where = ['d.workspace_id = ?'];
  const args: (string | number)[] = [workspaceId];
  if (opts.kind) {
    where.push('d.kind = ?');
    args.push(opts.kind);
  }
  if (opts.documentId) {
    where.push('d.id = ?');
    args.push(opts.documentId);
  }
  const columns = 'p.document_id, d.title, d.kind, d.unit, p.page, p.text';
  const limit = opts.limit ?? 30;
  if (hasSearchIndex()) {
    // Terms are letters and digits only, so quoting them is enough; * also matches longer forms of a word.
    const match = terms.map((t) => `"${t}"*`).join(opts.all ? ' AND ' : ' OR ');
    return db.getAllAsync<PageHit>(
      `SELECT ${columns} FROM pages_fts f JOIN document_pages p ON p.id = f.rowid JOIN documents d ON d.id = p.document_id
       WHERE pages_fts MATCH ? AND ${where.join(' AND ')} ORDER BY bm25(pages_fts) LIMIT ?`,
      match, ...args, limit,
    );
  }
  const like = terms.map(() => '(p.text LIKE ?)');
  const patterns = terms.map((t) => `%${t}%`);
  return db.getAllAsync<PageHit>(
    `SELECT ${columns} FROM document_pages p JOIN documents d ON d.id = p.document_id
     WHERE ${where.join(' AND ')} AND (${like.join(opts.all ? ' AND ' : ' OR ')})
     ORDER BY ${like.join(' + ')} DESC LIMIT ?`,
    ...args, ...patterns, ...patterns, limit,
  );
}

// ---------- Answer keys ----------

export interface KeyMatch {
  /** Questions of the paper that the key answers. */
  matched: number;
  total: number;
  missing: number[];
  /** Left out because the import may have misread them. */
  doubtful: number[];
}

/** Questions of one paper with their numbers in it. */
export async function paperQuestions(db: SQLiteDatabase, workspaceId: string, paperLabel: string): Promise<{ q: Question; n: number }[]> {
  const all = await listQuestions(db, workspaceId);
  return all
    .flatMap((q) => {
      const n = appearancesOf(q).find((a) => a.paper_label === paperLabel)?.q_no;
      return n === undefined ? [] : [{ q, n }];
    })
    .sort((a, b) => a.n - b.n);
}

export function matchKey(paper: { n: number; q?: Question }[], key: AnswerKey): KeyMatch {
  const missing = paper.filter((p) => !key.answers[p.n]).map((p) => p.n);
  const doubtful = paper.filter((p) => p.q?.doubtful && key.answers[p.n]).map((p) => p.n);
  return { matched: paper.length - missing.length, total: paper.length, missing, doubtful };
}

/** Gives a paper's questions their official answers. Returns how many were answered. */
export async function applyKey(db: SQLiteDatabase, doc: LibraryDoc, key: AnswerKey, paperLabel: string): Promise<number> {
  const paper = await paperQuestions(db, doc.workspace_id, paperLabel);
  let done = 0;
  await inTransaction(db, async () => {
    for (const { q, n } of paper) {
      const letters = key.answers[n];
      const correct = letters?.split('').map((c) => 'ABCDE'.indexOf(c)).filter((i) => i >= 0 && i < (q.options?.length ?? 0));
      if (!correct?.length || q.type !== 'mcq_single' || q.doubtful) continue;
      await updateQuestion(db, {
        ...q,
        correct_options: correct,
        trust: 'key_provided',
        explanation:
          q.explanation ??
          (correct.length === q.options?.length
            ? 'The official key accepts any option for this question.'
            : correct.length > 1
              ? `The official key accepts more than one answer: ${letters.split('').join(' or ')}.`
              : undefined),
      });
      done += 1;
    }
  });
  return done;
}

// ---------- Written answers ----------

export interface GradeResult {
  marks: number;
  criteria: { name: string; score: number; comment: string }[];
  strengths: string[];
  improvements: string[];
  outline: string[];
  citations: { document_id: string; title: string; page: number }[];
}

export interface Writing {
  id: string;
  workspace_id: string;
  question: string;
  max_marks: number;
  answer: string;
  result: GradeResult | null;
  created_at: number;
}

type WritingRow = Omit<Writing, 'result'> & { result_json: string | null };
const toWriting = ({ result_json, ...r }: WritingRow): Writing => ({ ...r, result: result_json ? JSON.parse(result_json) : null });

export async function listWritings(db: SQLiteDatabase, workspaceId: string): Promise<Writing[]> {
  return (await db.getAllAsync<WritingRow>('SELECT * FROM writings WHERE workspace_id = ? ORDER BY created_at DESC', workspaceId)).map(toWriting);
}
export async function getWriting(db: SQLiteDatabase, id: string): Promise<Writing | null> {
  const r = await db.getFirstAsync<WritingRow>('SELECT * FROM writings WHERE id = ?', id);
  return r ? toWriting(r) : null;
}
export async function createWriting(db: SQLiteDatabase, workspaceId: string, question: string, maxMarks: number): Promise<string> {
  const id = newId('wr_');
  await db.runAsync(
    'INSERT INTO writings (id, workspace_id, question, max_marks, created_at) VALUES (?, ?, ?, ?, ?)', id, workspaceId, question, maxMarks, Date.now(),
  );
  return id;
}
export async function saveWriting(db: SQLiteDatabase, id: string, answer: string, result: GradeResult | null): Promise<void> {
  await db.runAsync('UPDATE writings SET answer = ?, result_json = ? WHERE id = ?', answer, result ? JSON.stringify(result) : null, id);
}
export async function deleteWriting(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM writings WHERE id = ?', id);
}

// ---------- Settings ----------

export async function getSetting(db: SQLiteDatabase, key: string): Promise<string | null> {
  return (await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key))?.value ?? null;
}
export async function setSetting(db: SQLiteDatabase, key: string, value: string | null): Promise<void> {
  if (value === null) await db.runAsync('DELETE FROM settings WHERE key = ?', key);
  else await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
}

export async function getQuestion(db: SQLiteDatabase, id: string): Promise<Question | null> {
  return (await getQuestionsByIds(db, [id])).get(id) ?? null;
}
