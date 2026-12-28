// Import and AI server for Exam Prep. Runs on your computer during development.

import busboy from 'busboy';
import { createReadStream, createWriteStream } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { timingSafeEqual } from 'node:crypto';
import fs from 'node:fs/promises';
import { explain, generate, grade } from './lib/ai.js';
import { FileError, SUPPORTED } from './lib/extract.js';
import { AiError, hasKey, keys, transcribe } from './lib/groq.js';
import { createJob, deleteJob, getJob, newUpload, resumeJobs, retryJob, view } from './lib/jobs.js';
import { accessToken } from './lib/token.js';
import { getRelease, parseRelease, setRelease } from './lib/release.js';
import { createQuota, installIdOf, QuotaError } from './lib/quota.js';
import { csv, parseBatch, record, summary } from './lib/usage.js';

// Render and other hosts give the port in PORT.
const PORT = Number(process.env.PORT || process.env.SERVER_PORT || 8787);
const MB = 1024 * 1024;
const TOKEN = Buffer.from(await accessToken());
// The owner's password for the /usage page, sent as X-Usage-Key. Separate from TOKEN, which ships inside the app. Unset: page locked.
const USAGE_KEY = process.env.USAGE_KEY ? Buffer.from(process.env.USAGE_KEY) : null;
const quota = createQuota();
const use = (req, kind) => quota.take(kind, { installId: installIdOf(req), address: addressOf(req) });

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const limit = (max) => {
  let size = 0;
  return new Transform({
    transform(chunk, _enc, done) {
      size += chunk.length;
      done(size > max ? new HttpError(413, `This file is larger than ${Math.round(max / MB)} MB.`) : null, chunk);
    },
  });
};
/**
 * The file in a request: either the whole body, or the "file" part of a form.
 * Phones send forms, because React Native has always supported them.
 */
async function saveUpload(req, to, max) {
  if (!/^multipart\/form-data/i.test(req.headers['content-type'] ?? '')) return pipeline(req, limit(max), createWriteStream(to));
  let written;
  await new Promise((resolve, reject) => {
    const form = busboy({ headers: req.headers, limits: { files: 1, fileSize: max } });
    form.on('file', (_name, stream) => {
      stream.on('limit', () => reject(new HttpError(413, `This file is larger than ${Math.round(max / MB)} MB.`)));
      written = pipeline(stream, createWriteStream(to));
      written.catch(reject);
    });
    form.on('error', reject);
    form.on('close', resolve);
    req.pipe(form);
  });
  if (!written) throw new HttpError(400, 'No file was sent.');
  // The form can end before the file has reached the disk.
  await written;
}

async function body(req, max) {
  const chunks = [];
  await pipeline(req, limit(max), async (src) => {
    for await (const c of src) chunks.push(c);
  });
  return Buffer.concat(chunks);
}
const json = async (req) => {
  try {
    return JSON.parse((await body(req, 2 * MB)).toString('utf8'));
  } catch (e) {
    throw e instanceof HttpError ? e : new HttpError(400, 'The request was not valid.');
  }
};
const need = (id) => {
  const job = getJob(id);
  if (!job) throw new HttpError(404, 'This import is no longer on the server.');
  return job;
};

async function route(req, url) {
  const parts = url.pathname.split('/').filter(Boolean);
  const q = url.searchParams;
  const at = `${req.method} /${parts[0] ?? ''}`;

  if (at === 'GET /health') return { ok: true, ai: hasKey(), keys: keys().length, types: SUPPORTED };

  if (at === 'POST /jobs' && parts.length === 1) {
    use(req, 'import');
    const kind = q.get('kind');
    const name = path.basename(q.get('name') || '');
    if (!['paper', 'key', 'book'].includes(kind) || !name) throw new HttpError(400, 'The request was not valid.');
    if (!SUPPORTED.includes(path.extname(name).toLowerCase())) {
      req.resume();
      throw new HttpError(415, 'This file type is not supported. Use PDF, Word (.docx), PowerPoint (.pptx), text or a photo.');
    }
    if (kind === 'paper' && !hasKey()) throw new HttpError(503, 'Question papers need a Groq key. Add GROQ_API_KEY to .env.local and restart the server.');
    const up = await newUpload();
    try {
      await saveUpload(req, up.file, 200 * MB);
    } catch (e) {
      await deleteJob(up.id);
      throw e;
    }
    const lang = q.get('lang') === 'eng' ? 'eng' : 'tam+eng';
    const job = await createJob(up.id, { kind, name, lang, questionLang: q.get('questionLang') === 'tam' ? 'tam' : 'eng', subjects: q.getAll('subject') });
    return view(job);
  }
  if (parts[0] === 'jobs' && parts[1]) {
    if (req.method === 'DELETE') {
      await deleteJob(need(parts[1]).id);
      return { ok: true };
    }
    const job = need(parts[1]);
    if (req.method === 'POST' && parts[2] === 'retry') {
      retryJob(job);
      return view(job, Infinity, Infinity);
    }
    if (req.method === 'GET') return view(job, Number(q.get('pagesFrom') ?? 0), Number(q.get('questionsFrom') ?? 0));
  }
  if (req.method === 'POST' && parts[0] === 'ai') {
    const run = { explain, generate, grade }[parts[1]];
    if (run) {
      use(req, 'ai');
      return run(await json(req));
    }
  }
  if (at === 'POST /usage' && parts.length === 1) {
    let batch;
    try {
      batch = parseBatch(await json(req));
    } catch (e) {
      throw e instanceof HttpError ? e : new HttpError(400, 'The request was not valid.');
    }
    await record(batch);
    return { ok: true };
  }
  // The latest release, which every app checks when it opens. It is published from the owner's page.
  if (at === 'GET /release' && parts.length === 1) return getRelease();
  if (at === 'POST /voice') {
    use(req, 'voice');
    const up = await newUpload();
    let audio;
    try {
      await saveUpload(req, up.file, 20 * MB);
      audio = await fs.readFile(up.file);
    } finally {
      await deleteJob(up.id);
    }
    if (!audio.length) throw new HttpError(400, 'Nothing was recorded.');
    const language = { eng: 'en', tam: 'ta' }[q.get('lang')];
    return { text: await transcribe(audio, { filename: 'speech.m4a', language, prompt: q.get('hint') ?? undefined }) };
  }
  throw new HttpError(404, 'Not found.');
}

const same = (given, secret) => given.length === secret.length && timingSafeEqual(given, secret);

// ---------- The owner's page: usage and releases, opened with the usage key ----------
// The page itself is public and holds nothing; every number and every change needs the key.

const PUBLIC = path.resolve(import.meta.dirname, 'public');
const PAGE_FILES = { '/usage': ['usage.html', 'text/html'], '/usage/page.js': ['usage.js', 'text/javascript'], '/usage/page.css': ['usage.css', 'text/css'], '/usage/logo.svg': ['logo.svg', 'image/svg+xml'] };
const PAGE_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'Cache-Control': 'no-store',
};

// Wrong keys from one address: after 10 in 15 minutes, it waits until the 15 minutes are up.
const WRONG_MAX = 10;
const WRONG_WINDOW = 15 * 60_000;
const wrong = new Map();
const addressOf = (req) => String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || req.socket.remoteAddress || '?';
function keyOk(req) {
  const at = addressOf(req);
  const now = Date.now();
  const w = wrong.get(at);
  if (w && w.until > now && w.count >= WRONG_MAX) throw new HttpError(429, 'Too many wrong keys. Try again in 15 minutes.');
  if (USAGE_KEY && same(Buffer.from(String(req.headers['x-usage-key'] ?? '')), USAGE_KEY)) return;
  wrong.set(at, w && w.until > now ? { count: w.count + 1, until: w.until } : { count: 1, until: now + WRONG_WINDOW });
  throw new HttpError(403, USAGE_KEY ? 'That key is not right.' : 'USAGE_KEY is not set on the server.');
}

// ---------- The public download page at / ----------
// Static files from public/home, the latest version and its notes, and /download, which sends
// people to the APK link of the latest release published from the owner's page.
const HOME = path.join(PUBLIC, 'home');
const HOME_TYPES = { '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8' };
const HOME_FILE = /^\/home\/(?:(?:shots|fonts)\/)?[a-z0-9-]+\.(?:webp|png|svg|css|js|ttf|mp4|txt)$/;
const HOME_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

/** Answers the download page and its files; returns false for anything else. */
async function homePage(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const p = url.pathname;
  if (p === '/' || p === '/index.html') {
    const html = await fs.readFile(path.join(PUBLIC, 'home.html'));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', ...HOME_HEADERS });
    res.end(req.method === 'HEAD' ? undefined : html);
    return true;
  }
  if (p === '/download' || p === '/home/release.json') {
    const r = await getRelease().catch(() => null);
    const apk = r?.apk_url && /^https:\/\//.test(r.apk_url) ? r.apk_url : null;
    if (p === '/download') {
      res.writeHead(302, { Location: apk ?? '/#download', 'Cache-Control': 'no-store' });
      res.end();
      return true;
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...HOME_HEADERS });
    res.end(JSON.stringify(r ? { release: r.release, version: r.version, notes: r.notes, published_at: r.published_at, apk: !!apk } : {}));
    return true;
  }
  if (!HOME_FILE.test(p)) return false;
  // The logo is shared with the owner's page.
  const file = p === '/home/logo.svg' ? path.join(PUBLIC, 'logo.svg') : path.join(HOME, p.slice('/home/'.length));
  let stat;
  try {
    stat = await fs.stat(file);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...HOME_HEADERS });
    res.end('Not found.');
    return true;
  }
  const type = HOME_TYPES[path.extname(file)];
  const head = { 'Content-Type': type, 'Cache-Control': 'public, max-age=86400', 'Accept-Ranges': 'bytes', ...HOME_HEADERS };
  // Videos are played in parts, so phones can start and seek without loading the whole file.
  const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''));
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : Math.max(0, stat.size - Number(range[2]));
    let end = range[1] && range[2] ? Math.min(Number(range[2]), stat.size - 1) : stat.size - 1;
    if (start > end || start >= stat.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return true;
    }
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') res.end();
    else await pipeline(createReadStream(file, { start, end }), res);
    return true;
  }
  res.writeHead(200, { ...head, 'Content-Length': stat.size });
  if (req.method === 'HEAD') res.end();
  else await pipeline(createReadStream(file), res);
  return true;
}

/** Answers the owner's page and its API; returns false for anything else. */
async function ownerPage(req, res, url, send) {
  const file = PAGE_FILES[url.pathname];
  if (req.method === 'GET' && file) {
    res.writeHead(200, { 'Content-Type': `${file[1]}; charset=utf-8`, ...PAGE_HEADERS });
    res.end(await fs.readFile(path.join(PUBLIC, file[0])));
    return true;
  }
  if (!url.pathname.startsWith('/usage/api/')) return false;
  const at = `${req.method} ${url.pathname.slice('/usage/api'.length)}`;
  keyOk(req);
  if (at === 'GET /log') send(200, await summary());
  else if (at === 'GET /log.csv') {
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(await csv());
  } else if (at === 'GET /release') send(200, await getRelease());
  else if (at === 'POST /release') {
    let r;
    try {
      r = parseRelease(await json(req));
    } catch (e) {
      throw e instanceof HttpError ? e : new HttpError(400, e.message);
    }
    send(200, await setRelease(r));
  } else throw new HttpError(404, 'Not found.');
  return true;
}

function allowed(req) {
  return same(Buffer.from((req.headers.authorization ?? '').replace(/^Bearer /, '')), TOKEN);
}

const server = http.createServer(async (req, res) => {
  const send = (status, value) => {
    if (res.headersSent) return;
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(value));
  };
  try {
    const url = new URL(req.url, 'http://server');
    if (await homePage(req, res, url)) return;
    if (await ownerPage(req, res, url, send)) return;
    if (!allowed(req)) {
      req.resume();
      return send(401, { error: 'This phone is not connected to the server. Reload the app.' });
    }
    send(200, await route(req, url));
  } catch (e) {
    if (e instanceof AiError || e instanceof HttpError || e instanceof FileError || e instanceof QuotaError) {
      if (e instanceof QuotaError) req.resume();
      return send(e.status ?? 400, { error: e.message, retryAt: e.retryAt });
    }
    console.error(e);
    send(500, { error: 'The server had a problem. Try again.' });
  }
});

await resumeJobs();
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Is the server already running?` : e);
  process.exit(1);
});
server.listen(PORT, '0.0.0.0', () => console.log(`Import server ready on port ${PORT}${hasKey() ? '' : ' (no Groq key: only books can be imported)'}`));
