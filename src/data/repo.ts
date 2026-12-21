import type { SQLiteDatabase } from 'expo-sqlite';
import { chooseSubject, chosenSubject } from '../domain/profile';
import type { ExamProfile, Paper, PaperAppearance, Question, Response, SessionSummary, Stage } from '../domain/types';
import type { Attempt } from '../domain/progress';
import { getSeedProfile } from './seed/profiles';
import { inTransaction } from './tx';

export function newId(prefix = ''): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/** Content hash for de-duplicating questions (stem + options, normalised). */
export function contentHash(q: Pick<Question, 'stem' | 'options'>): string {
  const text = (q.stem + '|' + (q.options ?? []).join('|')).toLowerCase().replace(/\s+/g, ' ').trim();
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16) + ':' + text.length;
}

// ---------- Workspaces ----------

export interface Workspace {
  id: string;
  name: string;
  description: string;
  exam_id: string;
  stages: Stage[];
  created_at: number;
}

interface WorkspaceRow {
  id: string;
  name: string;
  description: string;
  exam_id: string;
  stages_json: string;
  created_at: number;
}

const toWorkspace = (r: WorkspaceRow): Workspace => ({ ...r, stages: JSON.parse(r.stages_json) });

export async function listWorkspaces(db: SQLiteDatabase): Promise<(Workspace & { questions: number; sessions: number })[]> {
  const rows = await db.getAllAsync<WorkspaceRow & { questions: number; sessions: number }>(`
    SELECT w.*,
      (SELECT COUNT(*) FROM questions q WHERE q.workspace_id = w.id) AS questions,
      (SELECT COUNT(*) FROM sessions s WHERE s.workspace_id = w.id AND s.finished_at IS NOT NULL) AS sessions
    FROM workspaces w ORDER BY w.created_at DESC`);
  return rows.map((r) => ({ ...toWorkspace(r), questions: r.questions, sessions: r.sessions }));
}

export async function getWorkspace(db: SQLiteDatabase, id: string): Promise<Workspace | null> {
  const r = await db.getFirstAsync<WorkspaceRow>('SELECT * FROM workspaces WHERE id = ?', id);
  return r ? toWorkspace(r) : null;
}

export async function createWorkspace(
  db: SQLiteDatabase,
  input: { name: string; description: string; exam_id: string; stages: Stage[]; profileKeys: string[]; subjectChoice?: string },
): Promise<string> {
  const id = newId('ws_');
  await inTransaction(db, async () => {
    await db.runAsync(
      'INSERT INTO workspaces (id, name, description, exam_id, stages_json, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      id, input.name, input.description, input.exam_id, JSON.stringify(input.stages), Date.now(),
    );
    for (const key of input.profileKeys) {
      const seed = getSeedProfile(key);
      if (!seed) continue;
      const chosen = input.subjectChoice ? chooseSubject(seed, input.subjectChoice) : seed;
      const custom = seed.exam_id === 'custom';
      const profile = custom ? { ...chosen, exam_name: input.name } : chosen;
      await db.runAsync(
        'INSERT INTO exam_profiles (id, workspace_id, profile_key, stage, profile_json, edited) VALUES (?, ?, ?, ?, ?, ?)',
        newId('pf_'), id, key, profile.stage, JSON.stringify(profile), custom ? 1 : 0,
      );
    }
  });
  return id;
}

export async function deleteWorkspace(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM workspaces WHERE id = ?', id);
}

// ---------- Profiles ----------

export interface StoredProfile {
  id: string;
  workspace_id: string;
  profile: ExamProfile;
  edited: boolean;
}

interface ProfileRow {
  id: string;
  workspace_id: string;
  profile_json: string;
  edited: number;
}

/** Profiles saved before the language choice existed listed both languages; give them the seed's choice. */
function withSubjectChoice(p: ExamProfile): ExamProfile {
  const seed = getSeedProfile(p.key);
  return {
    ...p,
    sections: p.sections.map((s) => {
      const def = seed?.sections.find((x) => x.id === s.id);
      return def?.subject_choice && !s.subject_choice ? { ...s, subjects: def.subjects, subject_choice: def.subject_choice } : s;
    }),
  };
}

/** A pattern the user has not edited follows the built-in one, so corrections reach existing workspaces. */
function currentProfile(stored: ExamProfile, edited: boolean): ExamProfile {
  const p = withSubjectChoice(stored);
  const seed = edited ? undefined : getSeedProfile(p.key);
  if (!seed) return p;
  const language = chosenSubject(p);
  return language ? chooseSubject(seed, language) : seed;
}

const toProfile = (r: ProfileRow): StoredProfile => ({
  id: r.id,
  workspace_id: r.workspace_id,
  profile: currentProfile(JSON.parse(r.profile_json), !!r.edited),
  edited: !!r.edited,
});

export async function listProfiles(db: SQLiteDatabase, workspaceId: string): Promise<StoredProfile[]> {
  const rows = await db.getAllAsync<ProfileRow>(
    'SELECT * FROM exam_profiles WHERE workspace_id = ? ORDER BY rowid', workspaceId,
  );
  return rows.map(toProfile);
}

export async function getProfile(db: SQLiteDatabase, id: string): Promise<StoredProfile | null> {
  const r = await db.getFirstAsync<ProfileRow>('SELECT * FROM exam_profiles WHERE id = ?', id);
  return r ? toProfile(r) : null;
}

export async function saveProfile(db: SQLiteDatabase, id: string, profile: ExamProfile): Promise<void> {
  await db.runAsync('UPDATE exam_profiles SET profile_json = ?, edited = 1 WHERE id = ?', JSON.stringify(profile), id);
}

export async function resetProfile(db: SQLiteDatabase, id: string): Promise<void> {
  const stored = await getProfile(db, id);
  const seed = stored && getSeedProfile(stored.profile.key);
  // The language is the user's choice, not part of the pattern, so a reset keeps it.
  const language = stored && chosenSubject(stored.profile);
  const profile = seed && language ? chooseSubject(seed, language) : seed;
  if (profile) await db.runAsync('UPDATE exam_profiles SET profile_json = ?, edited = 0 WHERE id = ?', JSON.stringify(profile), id);
}

// ---------- Questions ----------

/**
 * Inserts questions, storing each distinct question once per workspace. A
 * question already in the bank gains an appearance in the new paper instead.
 * Returns the number of new questions.
 */
export async function addQuestions(db: SQLiteDatabase, workspaceId: string, questions: Question[]): Promise<number> {
  let added = 0;
  await inTransaction(db, async () => {
    added = await insertQuestions(db, workspaceId, questions);
  });
  return added;
}

/** addQuestions without its own transaction, for callers that already have one. */
export async function insertQuestions(db: SQLiteDatabase, workspaceId: string, questions: Question[]): Promise<number> {
  let added = 0;
  for (const q of questions) {
    const id = `${workspaceId}:${q.id}`;
    const hash = contentHash(q);
    const res = await db.runAsync(
      `INSERT OR IGNORE INTO questions (id, workspace_id, type, subject, difficulty, trust, paper_label, content_hash, question_json, document_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, workspaceId, q.type, q.subject, q.difficulty, q.trust, q.source.paper_label ?? null, hash,
      JSON.stringify({ ...q, id }), q.source.document_id ?? null,
    );
    added += res.changes;
    const { paper_label, year, q_no } = q.source;
    if (!paper_label) continue;
    await db.runAsync(
      `INSERT OR IGNORE INTO question_appearances (question_id, workspace_id, paper_label, year, q_no)
       SELECT id, workspace_id, ?, ?, ? FROM questions WHERE workspace_id = ? AND content_hash = ?`,
      paper_label, year ?? null, q_no ?? null, workspaceId, hash,
    );
  }
  return added;
}

export async function listQuestions(db: SQLiteDatabase, workspaceId: string): Promise<Question[]> {
  const [rows, seen] = await Promise.all([
    db.getAllAsync<{ question_json: string; saved_at: number | null }>(
      'SELECT question_json, saved_at FROM questions WHERE workspace_id = ? ORDER BY rowid', workspaceId,
    ),
    db.getAllAsync<{ question_id: string; paper_label: string; year: number | null; q_no: number | null }>(
      'SELECT question_id, paper_label, year, q_no FROM question_appearances WHERE workspace_id = ?', workspaceId,
    ),
  ]);
  const byQuestion = new Map<string, PaperAppearance[]>();
  for (const a of seen) {
    const list = byQuestion.get(a.question_id) ?? [];
    list.push({ paper_label: a.paper_label, year: a.year ?? undefined, q_no: a.q_no ?? undefined });
    byQuestion.set(a.question_id, list);
  }
  return rows.map((r) => {
    const q: Question = JSON.parse(r.question_json);
    return { ...q, saved_at: r.saved_at ?? undefined, appearances: byQuestion.get(q.id) ?? [] };
  });
}

export async function getQuestionsByIds(db: SQLiteDatabase, ids: string[]): Promise<Map<string, Question>> {
  const map = new Map<string, Question>();
  if (!ids.length) return map;
  const rows = await db.getAllAsync<{ question_json: string; saved_at: number | null }>(
    `SELECT question_json, saved_at FROM questions WHERE id IN (${ids.map(() => '?').join(',')})`, ids,
  );
  for (const r of rows) {
    const q: Question = { ...JSON.parse(r.question_json), saved_at: r.saved_at ?? undefined };
    map.set(q.id, q);
  }
  return map;
}

/** Replaces a question's content, keeping the indexed columns in step. */
export async function updateQuestion(db: SQLiteDatabase, q: Question): Promise<void> {
  const { appearances: _a, saved_at: _s, ...stored } = q;
  // Editing one question into the exact text of another would break the one-copy rule; keep the old hash then.
  await db.runAsync(
    'UPDATE OR IGNORE questions SET content_hash = ? WHERE id = ?', contentHash(q), q.id,
  );
  await db.runAsync(
    'UPDATE questions SET type = ?, subject = ?, difficulty = ?, trust = ?, question_json = ? WHERE id = ?',
    q.type, q.subject, q.difficulty, q.trust, JSON.stringify(stored), q.id,
  );
}

export async function setSaved(db: SQLiteDatabase, id: string, saved: boolean): Promise<void> {
  await db.runAsync('UPDATE questions SET saved_at = ? WHERE id = ?', saved ? Date.now() : null, id);
}

export async function deleteQuestion(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM questions WHERE id = ?', id);
}

/** Every answer given in finished tests, oldest first. */
export async function listAttempts(db: SQLiteDatabase, workspaceId: string): Promise<Attempt[]> {
  return db.getAllAsync<Attempt>(
    `SELECT a.question_id, a.status, a.answered_at, q.subject, q.trust
     FROM attempts a JOIN questions q ON q.id = a.question_id
     WHERE a.workspace_id = ? ORDER BY a.answered_at, a.rowid`,
    workspaceId,
  );
}

// ---------- Sessions ----------

export interface SessionRecord {
  id: string;
  workspace_id: string;
  profile_id: string;
  mode: Paper['mode'];
  title: string;
  paper: Paper;
  profile: ExamProfile;
  responses: Record<string, Response>;
  summary: SessionSummary | null;
  /** Time the test was actually open, excluding time the app was closed. */
  elapsed_ms: number;
  started_at: number;
  finished_at: number | null;
}

interface SessionRow {
  id: string;
  workspace_id: string;
  profile_id: string;
  mode: Paper['mode'];
  title: string;
  paper_json: string;
  profile_snapshot: string;
  responses_json: string;
  summary_json: string | null;
  score: number | null;
  max_score: number | null;
  elapsed_ms: number;
  started_at: number;
  finished_at: number | null;
}

const toSession = (r: SessionRow): SessionRecord => ({
  id: r.id,
  workspace_id: r.workspace_id,
  profile_id: r.profile_id,
  mode: r.mode,
  title: r.title,
  paper: JSON.parse(r.paper_json),
  profile: JSON.parse(r.profile_snapshot),
  responses: JSON.parse(r.responses_json),
  summary: r.summary_json ? JSON.parse(r.summary_json) : null,
  elapsed_ms: r.elapsed_ms,
  started_at: r.started_at,
  finished_at: r.finished_at,
});

export async function createSession(db: SQLiteDatabase, workspaceId: string, profileId: string, profile: ExamProfile, paper: Paper): Promise<string> {
  const id = newId('se_');
  await db.runAsync(
    `INSERT INTO sessions (id, workspace_id, profile_id, mode, title, paper_json, profile_snapshot, started_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id, workspaceId, profileId, paper.mode, paper.title, JSON.stringify(paper), JSON.stringify(profile), Date.now(),
  );
  return id;
}

export async function getSession(db: SQLiteDatabase, id: string): Promise<SessionRecord | null> {
  const r = await db.getFirstAsync<SessionRow>('SELECT * FROM sessions WHERE id = ?', id);
  return r ? toSession(r) : null;
}

export async function saveProgress(db: SQLiteDatabase, id: string, responses: Record<string, Response>, elapsedMs: number): Promise<void> {
  await db.runAsync(
    'UPDATE sessions SET responses_json = ?, elapsed_ms = ? WHERE id = ? AND finished_at IS NULL',
    JSON.stringify(responses), Math.round(elapsedMs), id,
  );
}

export async function finishSession(
  db: SQLiteDatabase,
  session: SessionRecord,
  responses: Record<string, Response>,
  summary: SessionSummary,
  elapsedMs: number,
): Promise<void> {
  const now = Date.now();
  await inTransaction(db, async () => {
    await db.runAsync(
      'UPDATE sessions SET responses_json = ?, summary_json = ?, score = ?, max_score = ?, elapsed_ms = ?, finished_at = ? WHERE id = ?',
      JSON.stringify(responses), JSON.stringify(summary), summary.total_marks, summary.max_marks, Math.round(elapsedMs), now, session.id,
    );
    for (const r of summary.results) {
      await db.runAsync(
        `INSERT INTO attempts (id, session_id, workspace_id, question_id, response_json, status, marks, counted, answered_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        newId('at_'), session.id, session.workspace_id, r.question_id, JSON.stringify(responses[r.question_id] ?? {}),
        r.status, r.marks, r.counted ? 1 : 0, now,
      );
    }
  });
}

export interface SessionListItem {
  id: string;
  title: string;
  mode: Paper['mode'];
  score: number | null;
  max_score: number | null;
  started_at: number;
  finished_at: number | null;
}

export async function listSessions(db: SQLiteDatabase, workspaceId: string): Promise<SessionListItem[]> {
  return db.getAllAsync<SessionListItem>(
    'SELECT id, title, mode, score, max_score, started_at, finished_at FROM sessions WHERE workspace_id = ? ORDER BY started_at DESC LIMIT 50',
    workspaceId,
  );
}

export async function deleteSession(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM sessions WHERE id = ?', id);
}
