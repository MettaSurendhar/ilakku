import type { SQLiteDatabase } from 'expo-sqlite';
import { type Achievement, type AchievementInput, evaluate } from '../domain/achievements';
import { profileTotals } from '../domain/profile';
import type { PaperMode } from '../domain/types';
import { listAttempts, listProfiles } from './repo';
import { track } from './usage';
import { HAS_SERVER } from '../features';

export type EarnedAchievement = Achievement & { earned_at: number | null };

async function loadInput(db: SQLiteDatabase, workspaceId: string): Promise<AchievementInput> {
  const [attempts, sessions, subjects, profiles, ws] = await Promise.all([
    listAttempts(db, workspaceId),
    db.getAllAsync<{ mode: PaperMode; finished_at: number | null; score: number | null; max_score: number | null; elapsed_ms: number; duration_sec: number | null; by_voice: number }>(
      `SELECT mode, finished_at, score, max_score, elapsed_ms, json_extract(paper_json, '$.duration_sec') AS duration_sec, by_voice
       FROM sessions WHERE workspace_id = ?`,
      workspaceId,
    ),
    db.getAllAsync<{ subject: string }>('SELECT DISTINCT subject FROM questions WHERE workspace_id = ? ORDER BY subject', workspaceId),
    listProfiles(db, workspaceId),
    db.getFirstAsync<{ goal_days: number }>('SELECT goal_days FROM workspaces WHERE id = ?', workspaceId),
  ]);
  const q = profiles[0]?.profile.qualifying;
  const max = profiles[0] ? profileTotals(profiles[0].profile).marks : 0;
  return {
    attempts,
    sessions: sessions.map((s) => ({ ...s, by_voice: !!s.by_voice })),
    subjects: subjects.map((s) => s.subject),
    cutoff: q?.total_min_marks ?? (q?.percent_min ? (q.percent_min / 100) * max : undefined),
    goalDays: ws?.goal_days ?? 5,
  };
}

/**
 * Every achievement for an exam, with the date each was earned. Ones newly reached are saved now,
 * and stay earned even if the answers behind them are deleted later.
 */
export async function syncAchievements(db: SQLiteDatabase, workspaceId: string, now = Date.now()): Promise<{ all: EarnedAchievement[]; fresh: EarnedAchievement[] }> {
  const measured = evaluate(await loadInput(db, workspaceId), now);
  const saved = new Map((await db.getAllAsync<{ key: string; earned_at: number }>('SELECT key, earned_at FROM achievements WHERE workspace_id = ?', workspaceId)).map((r) => [r.key, r.earned_at]));
  // The voice quiz can't be taken without the server, so its badge shows only if it was already earned.
  const list = measured.filter((a) => HAS_SERVER || a.key !== 'first_voice' || a.done || saved.has(a.key));
  const fresh: EarnedAchievement[] = [];
  for (const a of list) {
    if (a.done && !saved.has(a.key)) {
      await db.runAsync('INSERT OR IGNORE INTO achievements (workspace_id, key, earned_at) VALUES (?, ?, ?)', workspaceId, a.key, now);
      saved.set(a.key, now);
      fresh.push({ ...a, earned_at: now });
      track('achievement_earned', { key: a.key });
    }
  }
  // Earned once means earned: an achievement whose numbers later fall stays done.
  const all = list.map((a) => ({ ...a, done: a.done || saved.has(a.key), earned_at: saved.get(a.key) ?? null }));
  return { all, fresh };
}

export async function setGoals(db: SQLiteDatabase, workspaceId: string, goals: { daily: number; days: number }): Promise<void> {
  await db.runAsync('UPDATE workspaces SET goal_daily = ?, goal_days = ? WHERE id = ?', goals.daily, goals.days, workspaceId);
}

export async function markByVoice(db: SQLiteDatabase, sessionId: string): Promise<void> {
  await db.runAsync('UPDATE sessions SET by_voice = 1 WHERE id = ?', sessionId);
}
