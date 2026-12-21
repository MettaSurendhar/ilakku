import { useSQLiteContext } from 'expo-sqlite';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { syncImports } from '../data/imports';

interface ImportState {
  /** Goes up whenever imported data may have changed; screens reload on it. */
  version: number;
  /** An import is waiting because the server cannot be reached. */
  offline: boolean;
  /** Checks for progress now, for example after starting an import. */
  refresh: () => void;
}
const Context = createContext<ImportState>({ version: 0, offline: false, refresh: () => {} });
export const useImports = () => useContext(Context);

/** Copies finished pages and questions from the server while the app is open, on any screen. */
export function ImportProvider({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const [version, setVersion] = useState(0);
  const [offline, setOffline] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = useRef(false);
  const again = useRef(false);

  const tick = useCallback(async () => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    if (timer.current) clearTimeout(timer.current);
    let wait = 0;
    try {
      const active = await syncImports(db);
      setOffline(false);
      if (active) wait = 4000;
      setVersion((v) => v + 1);
    } catch {
      setOffline(true);
      wait = 15_000;
    }
    busy.current = false;
    if (again.current) {
      again.current = false;
      wait = 1;
    }
    if (wait && AppState.currentState !== 'background') timer.current = setTimeout(tick, wait);
  }, [db]);

  useEffect(() => {
    tick();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') tick();
    });
    return () => {
      sub.remove();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [tick]);

  const value = useMemo(() => ({ version, offline, refresh: tick }), [version, offline, tick]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
