import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { createSession, listProfiles, listQuestions } from '../data/repo';
import { sectionFor } from '../domain/profile';
import { buildPaper } from '../domain/paperBuilder';

/** Starts a test from a chosen list of questions, marked by the exam's own rules. */
export function useStartTest(workspaceId: string) {
  const db = useSQLiteContext();
  const [starting, setStarting] = useState(false);

  const start = useCallback(
    async (ids: string[], title: string, opts: { count?: number; replace?: boolean } = {}) => {
      setStarting(true);
      try {
        const [profiles, pool] = await Promise.all([listProfiles(db, workspaceId), listQuestions(db, workspaceId)]);
        const wanted = new Set(ids);
        const chosen = pool.filter((q) => wanted.has(q.id));
        // Exams with several papers: use the one that fits most of these questions.
        const fits = (p: (typeof profiles)[number]) => chosen.filter((q) => sectionFor(q, p.profile)).length;
        const best = [...profiles].sort((a, b) => fits(b) - fits(a))[0];
        const paper = best && buildPaper(best.profile, chosen, { mode: 'custom', ids, title, count: opts.count });
        if (!paper?.items.length) {
          Alert.alert('Nothing to practise', 'These questions do not fit this exam’s pattern. Check their subject, or the language chosen in the exam pattern.');
          return;
        }
        const id = await createSession(db, workspaceId, best.id, best.profile, paper);
        if (opts.replace) router.replace(`/session/${id}`);
        else router.push(`/session/${id}`);
      } catch (e) {
        Alert.alert('Could not start the test', String(e));
      } finally {
        setStarting(false);
      }
    },
    [db, workspaceId],
  );
  return { start, starting };
}
