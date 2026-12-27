// Import and AI server for Exam Prep. Runs on your computer during development.

import busboy from 'busboy';
import { createWriteStream } from 'node:fs';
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
import { csv, parseBatch, publicTotals, record, setCounted, summary } from './lib/usage.js';

// Render and other hosts give the port in PORT.
const PORT = Number(process.env.PORT || process.env.SERVER_PORT || 8787);
const MB = 1024 * 1024;
const TOKEN = Buffer.from(await accessToken());
// Opens the full usage log, sent as X-Usage-Key. Separate from TOKEN, which ships inside the app. Unset: no log.
const USAGE_KEY = process.env.USAGE_KEY ? Buffer.from(process.env.USAGE_KEY) : null;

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
    if (run) return run(await json(req));
  }
  if (parts[0] === 'usage' && parts[1]) {
    if (at === 'GET /usage' && parts[1] === 'totals') return publicTotals(await summary());
    if (at === 'POST /usage' && parts[1] === 'leave-out') {
      const b = await json(req);
      try {
        await setCounted(b.install_id, b.counted === true);
      } catch {
        throw new HttpError(400, 'The request was not valid.');
      }
      return { ok: true, counted: b.counted === true };
    }
    if (at === 'GET /usage' && parts[1] === 'log') {
      if (!USAGE_KEY || !same(Buffer.from(String(req.headers['x-usage-key'] ?? '')), USAGE_KEY)) throw new HttpError(403, 'That usage key is not right.');
      return summary();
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
  // The latest release, which every app checks when it opens; publishing one needs the usage key.
  if (at === 'GET /release' && parts.length === 1) return getRelease();
  if (at === 'POST /release' && parts.length === 1) {
    if (!USAGE_KEY || !same(Buffer.from(String(req.headers['x-usage-key'] ?? '')), USAGE_KEY)) throw new HttpError(403, 'That usage key is not right.');
    let r;
    try {
      r = parseRelease(await json(req));
    } catch (e) {
      throw e instanceof HttpError ? e : new HttpError(400, e.message);
    }
    return setRelease(r);
  }
  if (at === 'POST /voice') {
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
    if (!allowed(req)) {
      req.resume();
      return send(401, { error: 'This phone is not connected to the server. Reload the app.' });
    }
    // The usage log as a spreadsheet file, for keeping as proof.
    if (req.method === 'GET' && url.pathname === '/usage/log.csv') {
      if (!USAGE_KEY || !same(Buffer.from(String(req.headers['x-usage-key'] ?? '')), USAGE_KEY)) return send(403, { error: 'That usage key is not right.' });
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(await csv());
    }
    send(200, await route(req, url));
  } catch (e) {
    if (e instanceof AiError || e instanceof HttpError || e instanceof FileError) return send(e.status ?? 400, { error: e.message, retryAt: e.retryAt });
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
