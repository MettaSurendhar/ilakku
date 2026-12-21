import type { SQLiteDatabase } from 'expo-sqlite';
import type { Question } from '../domain/types';
import { listActiveDocs, type LibraryDoc } from './library';
import { insertQuestions } from './repo';
import { deleteJob, getJob, ServerError, type ServerJob, type ServerQuestion } from './server';
import { inTransaction } from './tx';

// Copies import results from the server as they arrive. Counts of what has been
// copied are saved with the data, so a closed app continues where it stopped.

export function toQuestion(doc: LibraryDoc, s: ServerQuestion, index: number): Question {
  const mcq = s.options.length >= 2;
  return {
    id: `${doc.id}:${index}`,
    type: mcq ? 'mcq_single' : s.marks > 0 && s.marks < 10 ? 'short_answer' : 'long_answer',
    stem: s.stem,
    options: mcq ? s.options : undefined,
    correct_options: mcq ? [] : undefined,
    marks: mcq ? undefined : s.marks || undefined,
    // Nothing is scored until an answer key or the user supplies the answer.
    trust: 'unverified',
    doubtful: s.doubtful || undefined,
    source: { kind: 'pyq', paper_label: doc.title, year: doc.year ?? undefined, q_no: s.n, document_id: doc.id, page: s.page },
    subject: s.subject,
    difficulty: s.difficulty,
    citation: { kind: 'book', title: doc.title, locator: `Q${s.n}`, document_id: doc.id, page: s.page },
  };
}

function progressOf(job: ServerJob): number {
  if (job.status === 'done') return 1;
  const pages = job.total ? job.pagesDone / job.total : 0;
  if (job.kind === 'book') return pages;
  // Finding questions takes most of the time for papers and keys.
  return pages * 0.2 + (job.batchesTotal ? job.batchesDone / job.batchesTotal : 0) * 0.8;
}

const STATUS = { running: 'importing', paused: 'paused', failed: 'failed', done: 'ready' } as const;

export async function syncDoc(db: SQLiteDatabase, doc: LibraryDoc): Promise<void> {
  if (!doc.job_id) return;
  let job: ServerJob;
  try {
    job = await getJob(doc.job_id, doc.job_pages, doc.job_questions);
  } catch (e) {
    if (e instanceof ServerError && e.status === 404) {
      await db.runAsync(
        "UPDATE documents SET status = 'failed', message = ?, job_id = NULL WHERE id = ?",
        'The server no longer has this file. Import it again.', doc.id,
      );
      return;
    }
    throw e;
  }
  await inTransaction(db, async () => {
    // The user may have deleted it while the request was running.
    const still = await db.getFirstAsync<{ job_pages: number; job_questions: number }>('SELECT job_pages, job_questions FROM documents WHERE id = ?', doc.id);
    if (!still || still.job_pages !== doc.job_pages || still.job_questions !== doc.job_questions) return;
    for (const p of job.pages) {
      await db.runAsync('INSERT OR IGNORE INTO document_pages (document_id, page, text, scanned) VALUES (?, ?, ?, ?)', doc.id, p.page, p.text, p.scanned ? 1 : 0);
    }
    await insertQuestions(db, doc.workspace_id, job.questions.map((q, i) => toQuestion(doc, q, doc.job_questions + i)));
    await db.runAsync(
      `UPDATE documents SET status = ?, message = ?, retry_at = ?, pages_total = ?, unit = ?, progress = ?, keys_json = ?,
         job_pages = job_pages + ?, job_questions = job_questions + ?, job_id = ? WHERE id = ?`,
      STATUS[job.status], job.error ?? job.message, job.retryAt, job.total || null, job.unit, progressOf(job),
      job.keys.length ? JSON.stringify(job.keys) : null, job.pages.length, job.questions.length,
      job.status === 'done' ? null : doc.job_id, doc.id,
    );
  });
  // The phone now has everything, so the server can delete the file.
  if (job.status === 'done') await deleteJob(job.id).catch(() => undefined);
}

/** Updates every running import. Returns how many are still going. */
export async function syncImports(db: SQLiteDatabase): Promise<number> {
  for (const doc of await listActiveDocs(db)) await syncDoc(db, doc);
  return (await listActiveDocs(db)).length;
}
