// Where import jobs are kept between restarts. Free hosts wipe their disk when
// they restart, so with DATABASE_URL set, jobs and their files also go to
// Postgres (Neon's free plan works). Without it, the disk alone is used.

import pg from 'pg';

const url = process.env.DATABASE_URL;
const pool = url ? new pg.Pool({ connectionString: url, max: 3, ssl: /sslmode=disable/.test(url) ? false : { rejectUnauthorized: false } }) : null;

export const usesDatabase = () => !!pool;

let ready;
const init = () =>
  (ready ??= pool.query(`
    CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS job_files (id TEXT PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE, bytes BYTEA NOT NULL);
  `));

export async function saveJob(job) {
  if (!pool) return;
  await init();
  await pool.query('INSERT INTO jobs (id, data) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET data = $2, updated_at = now()', [job.id, job]);
}

export async function saveFile(id, bytes) {
  if (!pool) return;
  await init();
  await pool.query('INSERT INTO job_files (id, bytes) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET bytes = $2', [id, bytes]);
}

/** Jobs to carry on with, each with its file if the disk lost it. */
export async function loadJobs() {
  if (!pool) return [];
  await init();
  // Anything untouched for a week was abandoned by its phone.
  await pool.query("DELETE FROM jobs WHERE updated_at < now() - interval '7 days'");
  const { rows } = await pool.query('SELECT data FROM jobs');
  return rows.map((r) => r.data);
}

export async function loadFile(id) {
  if (!pool) return null;
  const { rows } = await pool.query('SELECT bytes FROM job_files WHERE id = $1', [id]);
  return rows[0]?.bytes ?? null;
}

export async function removeJob(id) {
  if (!pool) return;
  await init();
  await pool.query('DELETE FROM jobs WHERE id = $1', [id]);
}
