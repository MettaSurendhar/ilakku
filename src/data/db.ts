import type { SQLiteDatabase } from 'expo-sqlite';

// Local SQLite holds only small derived data (plan §3.9). Originals will live
// in the user's Google Drive or be deleted after ingestion.

const MIGRATIONS: string[] = [
  `
  CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    exam_id TEXT NOT NULL,
    stages_json TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS exam_profiles (
    id TEXT PRIMARY KEY NOT NULL,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    profile_key TEXT NOT NULL,
    stage TEXT NOT NULL,
    profile_json TEXT NOT NULL,
    edited INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY NOT NULL,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    file_name TEXT NOT NULL,
    drive_id TEXT,
    local_ref TEXT,
    status TEXT NOT NULL,
    pages_total INTEGER,
    pages_failed INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY NOT NULL,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    subject TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    trust TEXT NOT NULL,
    paper_label TEXT,
    content_hash TEXT NOT NULL,
    question_json TEXT NOT NULL,
    UNIQUE (workspace_id, content_hash)
  );
  CREATE INDEX IF NOT EXISTS idx_questions_ws ON questions(workspace_id, subject);
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY NOT NULL,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL,
    mode TEXT NOT NULL,
    title TEXT NOT NULL,
    paper_json TEXT NOT NULL,
    profile_snapshot TEXT NOT NULL,
    responses_json TEXT NOT NULL DEFAULT '{}',
    summary_json TEXT,
    score REAL,
    max_score REAL,
    started_at INTEGER NOT NULL,
    finished_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS attempts (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    workspace_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    response_json TEXT NOT NULL,
    status TEXT NOT NULL,
    marks REAL NOT NULL,
    counted INTEGER NOT NULL,
    remark TEXT,
    answered_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_attempts_q ON attempts(workspace_id, question_id);
  `,
  // 2: a question can appear in several papers; tests count only the time they were open.
  `
  CREATE TABLE question_appearances (
    question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    workspace_id TEXT NOT NULL,
    paper_label TEXT NOT NULL,
    year INTEGER,
    q_no INTEGER,
    PRIMARY KEY (question_id, paper_label)
  );
  CREATE INDEX idx_appearances_ws ON question_appearances(workspace_id);
  INSERT INTO question_appearances (question_id, workspace_id, paper_label, year, q_no)
    SELECT id, workspace_id, paper_label,
      json_extract(question_json, '$.source.year'), json_extract(question_json, '$.source.q_no')
    FROM questions WHERE paper_label IS NOT NULL;
  ALTER TABLE sessions ADD COLUMN elapsed_ms INTEGER NOT NULL DEFAULT 0;
  `,
  // 3: imported files with their text, saved questions, written answers and settings.
  `
  ALTER TABLE documents ADD COLUMN title TEXT NOT NULL DEFAULT '';
  ALTER TABLE documents ADD COLUMN unit TEXT NOT NULL DEFAULT 'page';
  ALTER TABLE documents ADD COLUMN lang TEXT NOT NULL DEFAULT 'eng';
  ALTER TABLE documents ADD COLUMN year INTEGER;
  ALTER TABLE documents ADD COLUMN job_id TEXT;
  ALTER TABLE documents ADD COLUMN job_pages INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE documents ADD COLUMN job_questions INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE documents ADD COLUMN progress REAL NOT NULL DEFAULT 0;
  ALTER TABLE documents ADD COLUMN message TEXT;
  ALTER TABLE documents ADD COLUMN retry_at INTEGER;
  ALTER TABLE documents ADD COLUMN keys_json TEXT;
  ALTER TABLE documents ADD COLUMN last_page INTEGER;
  ALTER TABLE documents ADD COLUMN opened_at INTEGER;
  CREATE INDEX idx_documents_ws ON documents(workspace_id);
  CREATE TABLE document_pages (
    id INTEGER PRIMARY KEY,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    page INTEGER NOT NULL,
    text TEXT NOT NULL,
    scanned INTEGER NOT NULL DEFAULT 0,
    UNIQUE (document_id, page)
  );
  ALTER TABLE questions ADD COLUMN saved_at INTEGER;
  ALTER TABLE questions ADD COLUMN document_id TEXT;
  CREATE INDEX idx_questions_doc ON questions(document_id);
  CREATE TABLE writings (
    id TEXT PRIMARY KEY NOT NULL,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    question TEXT NOT NULL,
    max_marks REAL NOT NULL,
    answer TEXT NOT NULL DEFAULT '',
    result_json TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  `,
  // 4: achievements, kept once earned; each exam's goals; and whether a test was taken by voice.
  `
  CREATE TABLE achievements (
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    key TEXT NOT NULL,
    earned_at INTEGER NOT NULL,
    PRIMARY KEY (workspace_id, key)
  );
  ALTER TABLE sessions ADD COLUMN by_voice INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE workspaces ADD COLUMN goal_daily INTEGER NOT NULL DEFAULT 20;
  ALTER TABLE workspaces ADD COLUMN goal_days INTEGER NOT NULL DEFAULT 5;
  `,
];

/**
 * Full-text index over imported pages. Kept out of the migrations because some
 * SQLite builds (the web one) lack FTS5; search then falls back to LIKE. Marks
 * are token characters, otherwise Tamil words would split at every vowel sign.
 */
const SEARCH_INDEX = `
  CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(
    text, content='document_pages', content_rowid='id',
    tokenize="unicode61 remove_diacritics 0 categories 'L* N* Co Mn Mc'"
  );
  CREATE TRIGGER IF NOT EXISTS pages_fts_insert AFTER INSERT ON document_pages BEGIN
    INSERT INTO pages_fts(rowid, text) VALUES (new.id, new.text);
  END;
  CREATE TRIGGER IF NOT EXISTS pages_fts_delete AFTER DELETE ON document_pages BEGIN
    INSERT INTO pages_fts(pages_fts, rowid, text) VALUES ('delete', old.id, old.text);
  END;
`;

let searchIndex = false;
export const hasSearchIndex = () => searchIndex;

export async function migrate(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATIONS[version]);
      // Inside the transaction, so a migration can never be applied twice.
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
    version += 1;
  }
  try {
    await db.execAsync(SEARCH_INDEX);
    searchIndex = true;
  } catch {
    searchIndex = false;
  }
}
