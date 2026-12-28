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
  // The timer calls the latest tick through this, since tick can't name itself while it is being made.
  const next = useRef(() => {});

  const tick = useCallback(() => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    if (timer.current) clearTimeout(timer.current);
    syncImports(db)
      .then(
        (active) => {
          setOffline(false);
          setVersion((v) => v + 1);
          return active ? 4000 : 0;
        },
        () => {
          setOffline(true);
          return 15_000;
        },
      )
      .then((wait) => {
        busy.current = false;
        if (again.current) {
          again.current = false;
          wait = 1;
        }
        if (wait && AppState.currentState !== 'background') timer.current = setTimeout(() => next.current(), wait);
      });
  }, [db]);

  useEffect(() => {
    next.current = tick;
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
