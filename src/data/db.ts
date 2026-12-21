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
];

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
}
