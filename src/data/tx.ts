import type { SQLiteDatabase } from 'expo-sqlite';

let last: Promise<unknown> = Promise.resolve();

/**
 * Runs transactions one after another. All screens share one connection, and
 * SQLite refuses to begin a transaction inside another, for example when an
 * import saves pages at the moment a test is submitted.
 */
export function inTransaction(db: SQLiteDatabase, task: () => Promise<void>): Promise<void> {
  const run = last.then(() => db.withTransactionAsync(task));
  last = run.catch(() => undefined);
  return run;
}
