// Usage records: which installs use the app, on what devices, and which features they use.
// No names, answers, question text or IP addresses. An install is a random id made on the phone,
// and only a one-way code of it is kept. Phones marked "don't count" are left out of every count.
// Kept in Postgres when DATABASE_URL is set, otherwise in a file next to the server.

import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const url = process.env.DATABASE_URL;
const pool = url ? new pg.Pool({ connectionString: url, max: 2, ssl: /sslmode=disable/.test(url) ? false : { rejectUnauthorized: false } }) : null;
const FILE = path.resolve(import.meta.dirname, '../usage-data.json');
const DAY = 86_400_000;

/** A one-way code of an install id, so the stored records can't be matched back to a phone's id. */
export const hashId = (id, salt = process.env.USAGE_KEY || process.env.SERVER_TOKEN || '') => createHash('sha256').update(`${salt}:${id}`).digest('hex').slice(0, 24);

let ready;
const init = () =>
  (ready ??= pool.query(`
    CREATE TABLE IF NOT EXISTS usage_installs (
      install_id TEXT PRIMARY KEY, first_seen TIMESTAMPTZ NOT NULL, last_seen TIMESTAMPTZ NOT NULL, device JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS usage_events (
      id BIGSERIAL PRIMARY KEY, install_id TEXT NOT NULL, name TEXT NOT NULL, props JSONB NOT NULL, at TIMESTAMPTZ NOT NULL
    );
    CREATE INDEX IF NOT EXISTS usage_events_at ON usage_events (at);
    CREATE TABLE IF NOT EXISTS usage_not_counted (install_id TEXT PRIMARY KEY);
  `));

/** Records are kept for a year, then deleted. Checked at most once a day. */
let lastPrune = 0;
async function prune(now) {
  if (now - lastPrune < DAY) return;
  lastPrune = now;
  await pool.query("DELETE FROM usage_events WHERE at < now() - interval '365 days'");
  await pool.query("DELETE FROM usage_installs WHERE last_seen < now() - interval '365 days'");
}

// ---------- Checking what a phone sends ----------

const text = (v, max = 80) => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' || typeof v === 'boolean' ? String(v).slice(0, max) : null);

/** Only short, plain values; anything else is dropped. */
function clean(obj, keys = 12) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj).slice(0, keys)) {
    if (!/^[a-zA-Z_]{1,30}$/.test(k)) continue;
    const t = text(v);
    if (t !== null) out[k] = typeof v === 'number' ? v : t;
  }
  return out;
}

/** A batch from one phone: its install id, device details and up to 200 events. Throws on a bad batch. */
export function parseBatch(body, now = Date.now()) {
  const id = body?.install_id;
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{8,64}$/.test(id)) throw new Error('bad install id');
  const events = (Array.isArray(body.events) ? body.events : []).slice(0, 200).flatMap((e) => {
    if (typeof e?.name !== 'string' || !/^[a-z_]{1,40}$/.test(e.name)) return [];
    // A phone's clock can be off; keep times within the last 30 days and not in the future.
    const at = Math.min(now, Math.max(now - 30 * DAY, Number(e.at) || now));
    return [{ name: e.name, props: clean(e.props), at }];
  });
  return { install_id: hashId(id), device: clean(body.device, 16), events };
}

// ---------- Saving ----------

let memory = null;
async function file() {
  if (memory) return memory;
  try {
    memory = JSON.parse(await fs.readFile(FILE, 'utf8'));
  } catch {
    memory = { installs: {}, events: [], notCounted: [] };
  }
  memory.notCounted ??= [];
  return memory;
}
let writing = Promise.resolve();
const persist = () => (writing = writing.then(() => fs.writeFile(FILE, JSON.stringify(memory))).catch((e) => console.error('Could not save usage', e)));

export async function record(batch, now = Date.now()) {
  if (pool) {
    await init();
    await prune(now).catch((e) => console.error('Could not delete old usage', e));
    await pool.query(
      `INSERT INTO usage_installs (install_id, first_seen, last_seen, device) VALUES ($1, to_timestamp($2 / 1000.0), to_timestamp($2 / 1000.0), $3)
       ON CONFLICT (install_id) DO UPDATE SET last_seen = EXCLUDED.last_seen, device = EXCLUDED.device`,
      [batch.install_id, now, batch.device],
    );
    for (const e of batch.events) {
      await pool.query('INSERT INTO usage_events (install_id, name, props, at) VALUES ($1, $2, $3, to_timestamp($4 / 1000.0))', [batch.install_id, e.name, e.props, e.at]);
    }
    return;
  }
  const m = await file();
  const had = m.installs[batch.install_id];
  m.installs[batch.install_id] = { first_seen: had?.first_seen ?? now, last_seen: now, device: batch.device };
  for (const e of batch.events) m.events.push({ install_id: batch.install_id, ...e });
  // Keep the file small: 90 days of events.
  m.events = m.events.filter((e) => e.at >= now - 90 * DAY);
  persist();
}

/** Stops counting a phone (the owner's test phones), or counts it again. Takes the stored code of the install. */
export async function setCounted(id, counted) {
  if (typeof id !== 'string' || !/^[0-9a-f]{24}$/.test(id)) throw new Error('bad install code');
  if (pool) {
    await init();
    await pool.query(counted ? 'DELETE FROM usage_not_counted WHERE install_id = $1' : 'INSERT INTO usage_not_counted (install_id) VALUES ($1) ON CONFLICT DO NOTHING', [id]);
    return;
  }
  const m = await file();
  m.notCounted = m.notCounted.filter((x) => x !== id);
  if (!counted) m.notCounted.push(id);
  persist();
}

/** Installs that count, and their events of the last `days` days. */
async function load(days, now) {
  return split(await loadAll(days, now)).kept;
}

/** Splits the records into installs that count and the ones marked "don't count". */
export function split(all) {
  const skip = new Set(all.notCounted);
  return {
    kept: { installs: all.installs.filter((i) => !skip.has(i.install_id)), events: all.events.filter((e) => !skip.has(e.install_id)) },
    left: all.installs
      .filter((i) => skip.has(i.install_id))
      .sort((a, b) => b.last_seen - a.last_seen)
      .map((i) => ({ key: i.install_id, id: i.install_id.slice(0, 6), last: i.last_seen, device: [i.device?.brand, i.device?.model].filter(Boolean).join(' ') })),
  };
}

async function loadAll(days, now) {
  const since = now - days * DAY;
  if (pool) {
    await init();
    const [i, e, n] = await Promise.all([
      pool.query('SELECT install_id, extract(epoch FROM first_seen) * 1000 AS first_seen, extract(epoch FROM last_seen) * 1000 AS last_seen, device FROM usage_installs'),
      pool.query('SELECT install_id, name, props, extract(epoch FROM at) * 1000 AS at FROM usage_events WHERE at >= to_timestamp($1 / 1000.0) ORDER BY at', [since]),
      pool.query('SELECT install_id FROM usage_not_counted'),
    ]);
    return {
      notCounted: n.rows.map((r) => r.install_id),
      installs: i.rows.map((r) => ({ ...r, first_seen: Number(r.first_seen), last_seen: Number(r.last_seen) })),
      events: e.rows.map((r) => ({ ...r, at: Number(r.at) })),
    };
  }
  const m = await file();
  return { installs: Object.entries(m.installs).map(([install_id, v]) => ({ install_id, ...v })), events: m.events.filter((e) => e.at >= since), notCounted: m.notCounted };
}

// ---------- Summing up ----------

const dayKey = (t) => new Date(t).toISOString().slice(0, 10);

/** Counts for the usage page. Pure, so it can be tested. */
export function summarise({ installs, events }, now, days = 30) {
  const deviceOf = new Map(installs.map((i) => [i.install_id, i.device ?? {}]));
  const activeSince = (ms) => new Set(events.filter((e) => e.at >= now - ms).map((e) => e.install_id)).size;
  const dayList = Array.from({ length: days }, (_, k) => dayKey(now - (days - 1 - k) * DAY));
  const activeByDay = new Map(dayList.map((d) => [d, new Set()]));
  for (const e of events) activeByDay.get(dayKey(e.at))?.add(e.install_id);
  const newByDay = new Map(dayList.map((d) => [d, 0]));
  for (const i of installs) if (newByDay.has(dayKey(i.first_seen))) newByDay.set(dayKey(i.first_seen), newByDay.get(dayKey(i.first_seen)) + 1);

  /** Count of something per install or per event, largest first. */
  const rank = (pairs) => {
    const m = new Map();
    for (const [k, n] of pairs) if (k) m.set(k, (m.get(k) ?? 0) + n);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const features = new Map();
  for (const e of events) {
    if (e.name === 'app_open' || e.name === 'app_session') continue;
    const label = e.props?.mode ? `${e.name} · ${e.props.mode}` : e.props?.kind ? `${e.name} · ${e.props.kind}` : e.name;
    const f = features.get(label) ?? { uses: 0, installs: new Set() };
    f.uses++;
    f.installs.add(e.install_id);
    features.set(label, f);
  }
  const ofDevice = (field) => rank(installs.map((i) => [i.device?.[field], 1]));
  // Foreground time, sent when the app goes to the background; capped at 3 hours a session.
  const seconds = events.filter((e) => e.name === 'app_session').reduce((n, e) => n + Math.min(3 * 3600, Math.max(0, Number(e.props?.seconds) || 0)), 0);
  // ---------- Totals and one row per person, for the period ----------
  const num = (v) => Math.max(0, Number(v) || 0);
  const capped = (v, max) => Math.min(max, num(v));
  const per = new Map();
  const row = (id) => {
    let r = per.get(id);
    if (!r) {
      const d = deviceOf.get(id) ?? {};
      r = { key: id, id: id.slice(0, 6), days: new Set(), first: Infinity, last: 0, appSeconds: 0, opens: 0, visits: 0, tests: 0, mocks: 0, questions: 0, testSeconds: 0, ai: 0, voice: 0, imports: 0, timezone: d.timezone ?? '', device: [d.brand, d.model].filter(Boolean).join(' '), os: [d.os, d.os_version].filter(Boolean).join(' '), version: d.app_version ?? '' };
      per.set(id, r);
    }
    return r;
  };
  for (const e of events) {
    const r = row(e.install_id);
    r.days.add(dayKey(e.at));
    r.first = Math.min(r.first, e.at);
    r.last = Math.max(r.last, e.at);
    if (e.name === 'app_open') r.opens++;
    else if (e.name === 'app_session') {
      r.visits++;
      r.appSeconds += capped(e.props?.seconds, 3 * 3600);
    } else if (e.name === 'test_finished') {
      r.tests++;
      if (e.props?.mode === 'full_mock') r.mocks++;
      // Older records have only the number of questions in the test.
      r.questions += num(e.props?.answered ?? e.props?.questions);
      r.testSeconds += capped(e.props?.seconds, 4 * 3600);
    } else if (e.name === 'ai_used') r.ai++;
    else if (e.name === 'voice_answer') r.voice++;
    else if (e.name === 'import_started') r.imports++;
  }
  const people = [...per.values()].sort((a, b) => b.last - a.last);
  const sum = (k) => people.reduce((n, r) => n + r[k], 0);
  const totals = {
    people: people.length,
    returning: people.filter((r) => r.days.size >= 2).length,
    opens: sum('opens'),
    visits: sum('visits'),
    tests: sum('tests'),
    mocks: sum('mocks'),
    questions: sum('questions'),
    testSeconds: sum('testSeconds'),
    appSeconds: sum('appSeconds'),
    ai: sum('ai'),
    voice: sum('voice'),
    imports: sum('imports'),
  };

  return {
    totals,
    people: people.slice(0, 200).map(({ days, first, ...r }) => ({ ...r, firstSeen: first, daysActive: days.size })),
    totalInstalls: installs.length,
    active: { today: activeSince(DAY), week: activeSince(7 * DAY), month: activeSince(30 * DAY) },
    events: events.length,
    minutes: Math.round(seconds / 60),
    daily: dayList.map((d) => ({ day: d, active: activeByDay.get(d).size, new: newByDay.get(d) })),
    features: [...features.entries()].map(([name, f]) => ({ name, uses: f.uses, installs: f.installs.size })).sort((a, b) => b.uses - a.uses),
    devices: rank(installs.map((i) => [[i.device?.brand, i.device?.model].filter(Boolean).join(' '), 1])),
    os: rank(installs.map((i) => [[i.device?.os, i.device?.os_version].filter(Boolean).join(' '), 1])),
    versions: ofDevice('app_version'),
    themes: ofDevice('theme'),
    locales: ofDevice('locale'),
    timezones: ofDevice('timezone'),
    recent: events.slice(-60).reverse().map((e) => ({ ...e, device: [deviceOf.get(e.install_id)?.brand, deviceOf.get(e.install_id)?.model].filter(Boolean).join(' ') })),
  };
}

export async function summary(now = Date.now(), days = 30) {
  const { kept, left } = split(await loadAll(days, now));
  return { ...summarise(kept, now, days), notCounted: left };
}

export async function csv(now = Date.now(), days = 90) {
  const { installs, events } = await load(days, now);
  const dev = new Map(installs.map((i) => [i.install_id, i.device ?? {}]));
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['time_utc', 'install_id', 'event', 'details', 'brand', 'model', 'os', 'os_version', 'app_version'];
  const rows = events.map((e) => {
    const d = dev.get(e.install_id);
    return [new Date(e.at).toISOString(), e.install_id, e.name, JSON.stringify(e.props), d?.brand, d?.model, d?.os, d?.os_version, d?.app_version].map(cell).join(',');
  });
  return [head.join(','), ...rows].join('\n');
}
