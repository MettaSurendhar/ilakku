import { useSQLiteContext } from 'expo-sqlite';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getSetting, setSetting } from '../data/library';
import { setServer } from '../data/server';

export interface Settings {
  /** Speed of the reading voice; 1 is normal. */
  voiceRate: number;
  /** Text size in the reader, in points. */
  readerSize: number;
  /** Server address and token typed by hand; null uses the development computer. */
  serverUrl: string | null;
  serverToken: string | null;
  theme: 'system' | 'light' | 'dark';
}
const DEFAULTS: Settings = { voiceRate: 1, readerSize: 17, serverUrl: null, serverToken: null, theme: 'system' };

const Context = createContext<{ settings: Settings; update: (patch: Partial<Settings>) => void }>({ settings: DEFAULTS, update: () => {} });
export const useSettings = () => useContext(Context);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const [settings, setSettings] = useState<Settings>(DEFAULTS);

  useEffect(() => {
    getSetting(db, 'app').then((v) => {
      if (!v) return;
      const s = { ...DEFAULTS, ...JSON.parse(v) };
      setServer(s.serverUrl, s.serverToken);
      setSettings(s);
    });
  }, [db]);

  const update = useCallback(
    (patch: Partial<Settings>) =>
      setSettings((cur) => {
        const next = { ...cur, ...patch };
        setServer(next.serverUrl, next.serverToken);
        setSetting(db, 'app', JSON.stringify(next)).catch((e) => console.warn('Could not save settings', e));
        return next;
      }),
    [db],
  );
  const value = useMemo(() => ({ settings, update }), [settings, update]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
