import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { LogoMark, markLogoWritten, useReduceMotion, Wordmark } from './Logo';

// The splash writes the logo at every start, so the header and welcome screen show it finished.
markLogoWritten();

// The brand colours, the same in every theme: the phone's own splash is plain gold (app.json),
// so this screen takes over from it without a flash and writes the logo on it.
const GOLD = '#FFC93C';
const MAGENTA = '#B0164F';

let gone: () => void = () => undefined;
/** Settles once the splash has faded, so a first-time guide does not start underneath it. */
export const splashGone = new Promise<void>((resolve) => (gone = resolve));

const MARK = 168;
const WRITE_MS = 1500;
const NAME_MS = 700;
const HOLD_MS = 450;
const FADE_MS = 380;

/**
 * The opening screen, shown once each time the app starts: the pen writes இ, the name follows,
 * then the screen fades into the app. A tap skips it; with "reduce motion" on, the logo just appears.
 */
export function Splash({ onFinish }: { onFinish: () => void }) {
  const reduce = useReduceMotion();
  const [written, setWritten] = useState(false);
  const [fade] = useState(() => new Animated.Value(1));
  const leaving = useRef(false);

  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    Animated.timing(fade, { toValue: 0, duration: FADE_MS, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
      gone();
      onFinish();
    });
  };

  // Once the name has been written out, hold a moment, then fade into the app.
  useEffect(() => {
    if (!written) return;
    const t = setTimeout(leave, reduce ? 600 : NAME_MS + HOLD_MS);
    return () => clearTimeout(t);
    // leave is stable for this screen's one run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [written, reduce]);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.screen, { opacity: fade }]}
      // The phone's own splash stays up until this screen is ready to cover it.
      onLayout={() => SplashScreen.hideAsync().catch(() => undefined)}
    >
      <StatusBar style="dark" />
      <Pressable style={styles.fill} onPress={leave} accessibilityRole="button" accessibilityLabel="Ilakku" accessibilityHint="Opens the app">
        <Animated.View
          style={[
            styles.brand,
            { transform: [{ scale: fade.interpolate({ inputRange: [0, 1], outputRange: [1.06, 1] }) }] },
          ]}
        >
          <LogoMark size={MARK} ink={MAGENTA} write duration={WRITE_MS} onDone={() => setWritten(true)} />
          <View style={styles.name}>
            <Wordmark height={MARK * 0.28} write start={written} ink={MAGENTA} dot={MAGENTA} />
          </View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: GOLD, zIndex: 10, elevation: 10 },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  brand: { alignItems: 'center', marginBottom: 40 },
  name: { marginTop: MARK * 0.12 },
});
