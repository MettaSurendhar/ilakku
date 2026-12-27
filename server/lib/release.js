// The latest release of the app: its number, a name, the points of what's new, whether it is
// required and, when the update needs a new APK, where to download it. Every app reads it when it opens and offers
// the update; it is set from the owner's page (/usage) with the usage key.
// Kept in Postgres when DATABASE_URL is set, otherwise in a file next to the server.

import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const url = process.env.DATABASE_URL;
const pool = url ? new pg.Pool({ connectionString: url, max: 1, ssl: /sslmode=disable/.test(url) ? false : { rejectUnauthorized: false } }) : null;
const FILE = path.resolve(import.meta.dirname, '../release-data.json');

const NONE = { release: 0, version: '', notes: [], apk_url: null, required: false, published_at: null };

let ready;
const init = () => (ready ??= pool.query('CREATE TABLE IF NOT EXISTS app_release (id INT PRIMARY KEY, data JSONB NOT NULL)'));

/** Checks a release sent to be published. Throws with a message fit to show on a bad one. */
export function parseRelease(body, now = Date.now()) {
  const release = Number(body?.release);
  if (!Number.isInteger(release) || release < 1 || release > 100000) throw new Error('The release number must be a whole number from 1.');
  const version = typeof body.version === 'string' ? body.version.trim().slice(0, 20) : '';
  if (!version) throw new Error('Give the update a name, such as 1.1.');
  const notes = (Array.isArray(body.notes) ? body.notes : [])
    .filter((n) => typeof n === 'string')
    .map((n) => n.trim().slice(0, 160))
    .filter(Boolean)
    .slice(0, 12);
  if (!notes.length) throw new Error('Add at least one point about what is new.');
  let apk_url = null;
  if (typeof body.apk_url === 'string' && body.apk_url.trim()) {
    apk_url = body.apk_url.trim().slice(0, 500);
    if (!/^https:\/\/\S+$/.test(apk_url)) throw new Error('The APK link must start with https://.');
  }
  // A required update has no "Later": for a fix that matters, or a change the old version can't work with.
  const required = body.required === true;
  return { release, version, notes, apk_url, required, published_at: new Date(now).toISOString() };
}

export async function getRelease() {
  if (pool) {
    await init();
    const { rows } = await pool.query('SELECT data FROM app_release WHERE id = 1');
    return rows[0]?.data ?? NONE;
  }
  try {
    return JSON.parse(await fs.readFile(FILE, 'utf8'));
  } catch {
    return NONE;
  }
}

export async function setRelease(r) {
  if (pool) {
    await init();
    await pool.query('INSERT INTO app_release (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data', [r]);
  } else {
    await fs.writeFile(FILE, JSON.stringify(r));
  }
  return r;
}
