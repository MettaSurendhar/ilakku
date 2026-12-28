import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { type LibraryDoc, listDocs } from '../data/library';
import {
  getWorkspace,
  listAttempts,
  listProfiles,
  listQuestions,
  listSessions,
  type SessionListItem,
  type StoredProfile,
  type Workspace,
} from '../data/repo';
import type { Attempt } from '../domain/progress';
import type { Question } from '../domain/types';
import { useImports } from './imports';

interface WorkspaceData {
  ws: Workspace;
  profiles: StoredProfile[];
  questions: Question[];
  sessions: SessionListItem[];
  attempts: Attempt[];
  docs: LibraryDoc[];
  reload: () => Promise<void>;
}
const Context = createContext<WorkspaceData | null>(null);

/** Data shared by the workspace tabs. */
export function useWorkspace(): WorkspaceData {
  const v = useContext(Context);
  if (!v) throw new Error('useWorkspace needs a WorkspaceProvider');
  return v;
}

export function WorkspaceProvider({ id, fallback, children }: { id: string; fallback: React.ReactNode; children: React.ReactNode }) {
  const db = useSQLiteContext();
  const { version } = useImports();
  const [data, setData] = useState<Omit<WorkspaceData, 'reload'> | null>(null);

  const reload = useCallback(
    () =>
      Promise.all([
        getWorkspace(db, id), listProfiles(db, id), listQuestions(db, id), listSessions(db, id), listAttempts(db, id), listDocs(db, id),
      ]).then(([ws, profiles, questions, sessions, attempts, docs]) => {
        if (ws) setData({ ws, profiles, questions, sessions, attempts, docs });
      }),
    [db, id],
  );

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  useEffect(() => {
    reload();
  }, [version, reload]);

  const value = useMemo(() => data && { ...data, reload }, [data, reload]);
  return value ? <Context.Provider value={value}>{children}</Context.Provider> : <>{fallback}</>;
}
