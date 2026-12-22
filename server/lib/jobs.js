// Background imports. Each job lives in .data/jobs/<id>, so it carries on after
// a restart. The app copies results as they arrive, then deletes the job.

import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { FileError, openFile } from './extract.js';
import { AiError } from './groq.js';
import { labelQuestions, readKeyPage, readQuestions } from './questions.js';
import { loadFile, loadJobs, removeJob, saveFile, saveJob, usesDatabase } from './store.js';

const DIR = path.resolve(import.meta.dirname, '../.data/jobs');
const jobs = new Map();
const running = new Map();
const BATCH = 3;

const save = async (job) => {
  await saveJob(job).catch((e) => console.warn('Could not save the job to the database:', e.message));
  const tmp = path.join(DIR, job.id, `job.${randomUUID()}.tmp`);
  try {
    await fs.writeFile(tmp, JSON.stringify(job));
    await fs.rename(tmp, path.join(DIR, job.id, 'job.json'));
  } catch (e) {
    if (jobs.has(job.id)) throw e;
  }
};

export async function newUpload() {
  const id = randomUUID();
  await fs.mkdir(path.join(DIR, id), { recursive: true });
  return { id, file: path.join(DIR, id, 'source') };
}

export async function createJob(id, { kind, name, lang, questionLang, subjects }) {
  const job = {
    id, kind, name, lang, questionLang, subjects,
    status: 'running', message: 'Opening the file', error: null, retryAt: null,
    unit: 'page', total: 0, batchesDone: 0, batchesTotal: 0,
    pages: [], questions: [], keys: [], createdAt: Date.now(),
  };
  jobs.set(id, job);
  await save(job);
  // Keep the file too, so the job can continue after the host restarts.
  if (usesDatabase()) await saveFile(id, await fs.readFile(path.join(DIR, id, 'source'))).catch((e) => console.warn('Could not save the file to the database:', e.message));
  start(job);
  return job;
}

export const getJob = (id) => jobs.get(id);

export async function deleteJob(id) {
  running.get(id)?.abort();
  jobs.delete(id);
  await removeJob(id).catch((e) => console.warn('Could not remove the job from the database:', e.message));
  await fs.rm(path.join(DIR, id), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

export function retryJob(job) {
  if (job.status === 'running' || job.status === 'done') return;
  job.status = 'running';
  job.error = null;
  job.retryAt = null;
  start(job);
}

export async function resumeJobs() {
  await fs.mkdir(DIR, { recursive: true });
  for (const job of await loadJobs().catch((e) => (console.warn('Could not read jobs from the database:', e.message), []))) {
    const file = path.join(DIR, job.id, 'source');
    const onDisk = await fs.stat(file).then(() => true, () => false);
    if (!onDisk) {
      const bytes = await loadFile(job.id);
      if (!bytes) {
        await removeJob(job.id);
        continue;
      }
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, bytes);
      await fs.writeFile(path.join(DIR, job.id, 'job.json'), JSON.stringify(job));
    }
  }
  for (const id of await fs.readdir(DIR)) {
    try {
      const job = JSON.parse(await fs.readFile(path.join(DIR, id, 'job.json'), 'utf8'));
      jobs.set(id, job);
      if (job.status === 'running') start(job);
      else if (job.retryAt) scheduleRetry(job);
    } catch {
      // An upload that never finished has no job.json.
      await fs.rm(path.join(DIR, id), { recursive: true, force: true });
    }
  }
}

function scheduleRetry(job) {
  setTimeout(() => jobs.has(job.id) && retryJob(job), Math.min(Math.max(1000, job.retryAt - Date.now()), 2 ** 31 - 1)).unref();
}

function start(job) {
  const ctl = new AbortController();
  running.set(job.id, ctl);
  run(job, ctl.signal)
    .catch(async (e) => {
      if (ctl.signal.aborted) return;
      job.status = e instanceof AiError && e.retryAt ? 'paused' : 'failed';
      job.retryAt = e.retryAt ?? null;
      job.error = e instanceof FileError || e instanceof AiError ? e.message : 'Something went wrong while reading this file.';
      if (!(e instanceof FileError || e instanceof AiError)) console.error(e);
      if (job.retryAt) scheduleRetry(job);
      await save(job);
    })
    .finally(() => running.get(job.id) === ctl && running.delete(job.id));
}

const isBlank = (p) => (p.text.match(/\p{L}/gu) ?? []).length < 60;

async function run(job, signal) {
  const file = await openFile(path.join(DIR, job.id, 'source'), job.name, job.lang);
  try {
    job.total = file.count;
    job.unit = file.unit;
    job.message = `Reading ${job.unit}s`;

    // Pages, a few at a time. A resumed job skips the ones it already has.
    const have = new Set(job.pages.map((p) => p.index));
    const todo = Array.from({ length: file.count }, (_, i) => i).filter((i) => !have.has(i));
    let unsaved = 0;
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        while (todo.length) {
          signal.throwIfAborted();
          const index = todo.shift();
          job.pages.push({ index, ...(await file.read(index)) });
          if (++unsaved >= 10) {
            unsaved = 0;
            await save(job);
          }
        }
      }),
    );
    const pages = [...job.pages].sort((a, b) => a.index - b.index);
    const useful = pages.filter((p) => !isBlank(p));

    if (job.kind === 'paper') {
      const lang = job.questionLang === 'tam' ? 'Tamil' : 'English';
      const batches = Array.from({ length: Math.ceil(useful.length / BATCH) }, (_, i) => useful.slice(i * BATCH, (i + 1) * BATCH));
      job.batchesTotal = batches.length;
      job.message = 'Finding questions';
      await save(job);
      while (job.batchesDone < batches.length) {
        signal.throwIfAborted();
        const found = await readQuestions(file, batches[job.batchesDone], { lang, signal });
        job.questions.push(...(await labelQuestions(found, job.subjects, { signal })));
        job.batchesDone += 1;
        await save(job);
      }
    } else if (job.kind === 'key') {
      job.batchesTotal = useful.length;
      job.message = 'Reading the answers';
      while (job.batchesDone < useful.length) {
        signal.throwIfAborted();
        const key = await readKeyPage(file, useful[job.batchesDone], { signal });
        if (key) job.keys.push(key);
        job.batchesDone += 1;
        await save(job);
      }
    }
    if (job.kind === 'paper' && !job.questions.length) throw new FileError('No questions were found in this file.');
    if (job.kind === 'key' && !job.keys.length) throw new FileError('No answer key was found in this file.');
    job.status = 'done';
    job.message = 'Done';
    await save(job);
  } finally {
    await file.close();
  }
}

/** What the app needs, leaving out pages and questions it already has. */
export function view(job, pagesFrom = 0, questionsFrom = 0) {
  const { pages, questions, subjects, ...rest } = job;
  return {
    ...rest,
    pagesDone: pages.length,
    questionsDone: questions.length,
    pages: pages.slice(pagesFrom).map((p) => ({ page: p.index + 1, text: p.text, scanned: p.scanned })),
    questions: questions.slice(questionsFrom),
  };
}
