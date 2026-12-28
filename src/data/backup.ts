import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase, SQLiteBindValue } from 'expo-sqlite';
import { Platform } from 'react-native';
import { inTransaction } from './tx';

// One file with everything the user has. Order matters: a table comes after the ones it refers to.
const TABLES = ['workspaces', 'exam_profiles', 'documents', 'document_pages', 'questions', 'question_appearances', 'sessions', 'attempts', 'writings', 'achievements'] as const;
const FORMAT = 'exam-prep-backup';

type Row = Record<string, SQLiteBindValue>;
interface Backup {
  format: string;
  version: number;
  created_at: number;
  tables: Record<string, Row[]>;
}

export async function makeBackup(db: SQLiteDatabase): Promise<Backup> {
  const version = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
  const tables: Record<string, Row[]> = {};
  for (const t of TABLES) tables[t] = await db.getAllAsync<Row>(`SELECT * FROM ${t}`);
  // Page ids belong to this phone's database; the other phone gives its own.
  for (const p of tables.document_pages) delete p.id;
  // An unfinished import cannot continue on another phone.
  for (const d of tables.documents) if (d.job_id) Object.assign(d, { status: 'failed', job_id: null, message: 'This import was not finished when the backup was made.' });
  return { format: FORMAT, version, created_at: Date.now(), tables };
}

/** Adds a backup's workspaces to the phone. Ones already here are left as they are. Returns how many were added. */
export async function restoreBackup(db: SQLiteDatabase, text: string): Promise<number> {
  let b: Backup;
  try {
    b = JSON.parse(text);
  } catch {
    throw new Error('This is not an Exam Prep backup file.');
  }
  if (b?.format !== FORMAT || typeof b.tables !== 'object') throw new Error('This is not an Exam Prep backup file.');
  const version = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
  if (b.version > version) throw new Error('This backup was made by a newer version of the app. Update the app first.');
  const here = new Set((await db.getAllAsync<{ id: string }>('SELECT id FROM workspaces')).map((w) => w.id));
  const fresh = new Set((b.tables.workspaces ?? []).map((w) => w.id).filter((id) => !here.has(String(id))));
  const docs = new Set((b.tables.documents ?? []).filter((d) => fresh.has(d.workspace_id)).map((d) => d.id));
  const wanted = (t: string, r: Row) => (t === 'workspaces' ? fresh.has(r.id) : t === 'document_pages' ? docs.has(r.document_id) : fresh.has(r.workspace_id));
  await inTransaction(db, async () => {
    for (const t of TABLES) {
      const columns = new Set((await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${t})`)).map((c) => c.name));
      for (const row of (b.tables[t] ?? []).filter((r) => wanted(t, r))) {
        // Only known column names reach the SQL text.
        const cols = Object.keys(row).filter((c) => columns.has(c));
        await db.runAsync(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c]));
      }
    }
  });
  return fresh.size;
}

export async function shareBackup(db: SQLiteDatabase): Promise<void> {
  const name = `exam-prep-backup-${new Date().toISOString().slice(0, 10)}.json`;
  if (Platform.OS === 'web') {
    // A browser has no files to share, so the backup is downloaded.
    const url = URL.createObjectURL(new Blob([JSON.stringify(await makeBackup(db))], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  await file.write(JSON.stringify(await makeBackup(db)));
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your backup' });
}

/** Returns null when the user closes the picker. */
export async function pickAndRestore(db: SQLiteDatabase): Promise<number | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'application/octet-stream', 'text/plain'], copyToCacheDirectory: true });
  if (picked.canceled) return null;
  // Browsers hand over the file itself; phones give its address.
  const { file, uri } = picked.assets[0];
  return restoreBackup(db, await (file ?? new File(uri)).text());
}
