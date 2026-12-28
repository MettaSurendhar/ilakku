import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Body, Button, H1, ThemeProvider } from './kit';
import { paletteFor } from './themes';

const NAME = 'ilakku-open-tab';
/** Reloading a tab frees its lock a moment later, so a short wait is normal. */
const PATIENCE_MS = 800;
const TAKEOVER_MS = 5000;
// The chosen theme and its fonts are read from the database, which this screen comes before.
const PLAIN = { ...paletteFor('iyal', false), font: 'system-ui', fontDisplay: 'system-ui' };

/**
 * A browser lets only one tab open the database. The first tab holds a lock; any other
 * waits here, and opens when that tab closes or when "Use Ilakku here" asks it to let go.
 */
export function OneTab({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<'starting' | 'open' | 'waiting' | 'asking'>(() => ('locks' in navigator ? 'starting' : 'open'));
  const channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (!('locks' in navigator)) return;
    let open = false;
    let release: () => void = () => undefined;
    const ctl = new AbortController();
    const talk = new BroadcastChannel(NAME);
    channel.current = talk;
    // Reloading closes the database and puts this tab at the back of the queue.
    talk.onmessage = () => open && window.location.reload();
    navigator.locks
      .request(NAME, { signal: ctl.signal }, () => {
        open = true;
        setState('open');
        return new Promise<void>((resolve) => (release = resolve));
      })
      .catch(() => undefined);
    const patience = setTimeout(() => setState((s) => (s === 'starting' ? 'waiting' : s)), PATIENCE_MS);
    return () => {
      clearTimeout(patience);
      ctl.abort();
      release();
      talk.close();
    };
  }, []);

  useEffect(() => {
    if (state !== 'asking') return;
    const t = setTimeout(() => setState((s) => (s === 'asking' ? 'waiting' : s)), TAKEOVER_MS);
    return () => clearTimeout(t);
  }, [state]);

  if (state === 'open') return children;
  if (state === 'starting') return null;
  return (
    <ThemeProvider value={PLAIN}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16, width: '100%', maxWidth: 480, alignSelf: 'center' }}>
        <H1>Ilakku is open in another tab</H1>
        <Body muted>It can only be used in one tab at a time, so your answers stay safe. Close the other tab, or carry on in this one.</Body>
        <Button
          title={state === 'asking' ? 'Opening…' : 'Use Ilakku here'}
          loading={state === 'asking'}
          onPress={() => {
            setState('asking');
            channel.current?.postMessage('let go');
          }}
        />
      </View>
    </ThemeProvider>
  );
}
