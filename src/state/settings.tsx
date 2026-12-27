import { useSQLiteContext } from 'expo-sqlite';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getSetting, setSetting } from '../data/library';
import { setServer } from '../data/server';
import { setUsageEnabled, setUsageTheme, startUsage, track } from '../data/usage';
import type { ThemeId } from '../ui/themes';

export interface Settings {
  /** Speed of the reading voice; 1 is normal. */
  voiceRate: number;
  /** Text size in the reader, in points. */
  readerSize: number;
  /** Server address and token typed by hand; null uses the development computer. */
  serverUrl: string | null;
  serverToken: string | null;
  /** Light or dark: the phone's choice, or a fixed one. */
  theme: 'system' | 'light' | 'dark';
  /** The personality theme: colours, fonts and the Practise tab's extras. */
  look: ThemeId;
  /** Send anonymous usage records: which features are used, on what kind of device. */
  shareUsage: boolean;
  /** The first-time guides already seen or skipped, by name. */
  toursDone: string[];
  /** A release put off with "Later", and when to offer it again. */
  updateLater: { release: number; until: number } | null;
}
const DEFAULTS: Settings = { voiceRate: 1, readerSize: 17, serverUrl: null, serverToken: null, theme: 'system', look: 'iyal', shareUsage: true, toursDone: [], updateLater: null };

/** `ready` turns true once the saved settings are read, so nothing acts on the defaults by mistake. */
const Context = createContext<{ settings: Settings; ready: boolean; update: (patch: Partial<Settings>) => void }>({ settings: DEFAULTS, ready: false, update: () => {} });
export const useSettings = () => useContext(Context);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    getSetting(db, 'app').then((v) => {
      const s: Settings = v ? { ...DEFAULTS, ...JSON.parse(v) } : DEFAULTS;
      if (v) {
        setServer(s.serverUrl, s.serverToken);
        setSettings(s);
      }
      setReady(true);
      // After the server address is known, so records go to the right place.
      startUsage(db, { enabled: s.shareUsage, theme: s.look }).catch((e) => console.warn('Usage records could not start', e));
    });
  }, [db]);

  const update = useCallback(
    (patch: Partial<Settings>) =>
      setSettings((cur) => {
        const next = { ...cur, ...patch };
        setServer(next.serverUrl, next.serverToken);
        if (patch.shareUsage !== undefined && patch.shareUsage !== cur.shareUsage) setUsageEnabled(patch.shareUsage);
        if (patch.look && patch.look !== cur.look) {
          setUsageTheme(patch.look);
          track('theme_changed', { theme: patch.look });
        }
        setSetting(db, 'app', JSON.stringify(next)).catch((e) => console.warn('Could not save settings', e));
        return next;
      }),
    [db],
  );
  const value = useMemo(() => ({ settings, ready, update }), [settings, ready, update]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
