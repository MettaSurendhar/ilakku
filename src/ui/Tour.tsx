import { useFocusEffect } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { track } from '../data/usage';
import { useSettings } from '../state/settings';
import { Body, Button, H2, Text, useColors } from './kit';
import { useReduceMotion } from './Logo';
import { splashGone } from './Splash';

/** One stop of a guide: the thing to light up, and a line about it. */
export interface TourStep {
  target: string;
  title: string;
  text: string;
}

type ViewRef = React.ComponentRef<typeof View>;
type Rect = { x: number; y: number; width: number; height: number };

// The things a guide can point at, by name. A screen marks them with useTourTarget.
const Targets = createContext<Map<string, React.RefObject<ViewRef | null>>>(new Map());

export function TourProvider({ children }: { children: React.ReactNode }) {
  const [targets] = useState(() => new Map<string, React.RefObject<ViewRef | null>>());
  return <Targets.Provider value={targets}>{children}</Targets.Provider>;
}

/** Put the returned ref on a View (with collapsable={false}) to let a guide light it up. */
export function useTourTarget(name: string) {
  const targets = useContext(Targets);
  const ref = useRef<ViewRef>(null);
  useEffect(() => {
    targets.set(name, ref);
    return () => {
      if (targets.get(name) === ref) targets.delete(name);
    };
  }, [targets, name]);
  return ref;
}

const measure = (ref: React.RefObject<ViewRef | null> | undefined) =>
  new Promise<Rect | null>((resolve) => {
    if (!ref?.current) return resolve(null);
    ref.current.measureInWindow((x, y, width, height) => resolve(width > 0 && height > 0 ? { x, y, width, height } : null));
  });

const PAD = 6;
const GAP = 14;

/**
 * A first-time guide: dims the screen, lights up one thing at a time with a line about it, and can be skipped.
 * Shown once, when its screen is in view and `when` is true; Settings can bring it back.
 */
export function Tour({ name, steps, when = true }: { name: string; steps: TourStep[]; when?: boolean }) {
  const c = useColors();
  const targets = useContext(Targets);
  const { settings, ready, update } = useSettings();
  const reduce = useReduceMotion();
  const win = useWindowDimensions();
  // The overlay's own size: on Android it can be taller than the window, which may leave out the system bars.
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const W = box?.width ?? win.width;
  const H = box?.height ?? win.height;
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [pulse] = useState(() => new Animated.Value(0));
  const done = settings.toursDone.includes(name);
  // The steps as text: a caller may pass a new array each render with the same steps.
  const stepKey = steps.map((st) => st.target).join('|');

  // Closes the guide and remembers it, finished or skipped.
  const finish = (completed: boolean) => {
    setOpen(false);
    setRect(null);
    track('guide_closed', { guide: name, completed, step: index + 1 });
    if (!settings.toursDone.includes(name)) update({ toursDone: [...settings.toursDone, name] });
  };


  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  // Starts once the splash has gone and the screen has settled.
  useEffect(() => {
    if (!ready || done || !when || !focused || open) return;
    let live = true;
    splashGone.then(() =>
      setTimeout(() => {
        if (!live) return;
        setIndex(0);
        setOpen(true);
        track('guide_started', { guide: name });
      }, 450),
    );
    return () => {
      live = false;
    };
  }, [ready, done, when, focused, open, name]);

  // Finds the current step's target; a step whose target is not on screen is passed over.
  useEffect(() => {
    if (!open) return;
    let live = true;
    (async () => {
      for (let i = index; i < steps.length; i++) {
        const r = await measure(targets.get(steps[i].target));
        if (!live) return;
        if (r) {
          if (i !== index) setIndex(i);
          setRect(r);
          return;
        }
      }
      finish(true);
    })();
    return () => {
      live = false;
    };
    // Reruns when the step or the steps change; finish and steps are read as they are now.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index, stepKey, targets]);

  useEffect(() => {
    if (!open || reduce) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [open, reduce, pulse]);

  if (!open || !rect) return null;

  const step = steps[index];
  const last = index === steps.length - 1;
  const hole = { x: rect.x - PAD, y: rect.y - PAD, w: rect.width + PAD * 2, h: rect.height + PAD * 2 };
  const r = Math.min(c.radius + 4, hole.h / 2);
  // The screen with a rounded hole cut where the target is.
  const shade =
    `M0 0H${W}V${H}H0Z ` +
    `M${hole.x + r} ${hole.y}H${hole.x + hole.w - r}Q${hole.x + hole.w} ${hole.y} ${hole.x + hole.w} ${hole.y + r}` +
    `V${hole.y + hole.h - r}Q${hole.x + hole.w} ${hole.y + hole.h} ${hole.x + hole.w - r} ${hole.y + hole.h}` +
    `H${hole.x + r}Q${hole.x} ${hole.y + hole.h} ${hole.x} ${hole.y + hole.h - r}V${hole.y + r}Q${hole.x} ${hole.y} ${hole.x + r} ${hole.y}Z`;
  // The card sits on whichever side of the target has more room.
  const below = hole.y + hole.h / 2 < H / 2;
  const place = below ? { top: hole.y + hole.h + GAP } : { bottom: H - hole.y + GAP };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => finish(false)}>
      <View style={StyleSheet.absoluteFill} accessibilityViewIsModal onLayout={(e) => setBox(e.nativeEvent.layout)}>
        <Svg width={W} height={H} style={StyleSheet.absoluteFill} aria-hidden>
          <Path d={shade} fill="rgba(10,8,20,0.66)" fillRule="evenodd" />
        </Svg>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ring,
            {
              left: hole.x,
              top: hole.y,
              width: hole.w,
              height: hole.h,
              borderRadius: r,
              borderColor: c.cta,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }],
            },
          ]}
        />
        <View pointerEvents="none" style={[styles.ring, { left: hole.x, top: hole.y, width: hole.w, height: hole.h, borderRadius: r, borderColor: c.cta }]} />
        <View style={[styles.card, place, { backgroundColor: c.card, borderRadius: c.radius + 4 }, c.dark && { borderWidth: 1, borderColor: c.border }]}>
          <Text style={[styles.count, { color: c.muted }]}>
            {index + 1} of {steps.length}
          </Text>
          <H2>{step.title}</H2>
          <Body>{step.text}</Body>
          <View style={styles.actions}>
            {!last ? (
              <Pressable onPress={() => finish(false)} accessibilityRole="button" hitSlop={10} style={({ pressed }) => [styles.skip, pressed && { opacity: 0.6 }]}>
                <Text style={{ color: c.muted, fontWeight: '600', fontSize: 15 }}>Skip</Text>
              </Pressable>
            ) : (
              <View />
            )}
            <Button title={last ? 'Got it' : 'Next'} onPress={() => (last ? finish(true) : setIndex(index + 1))} style={{ minWidth: 120 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', borderWidth: 2.5 },
  card: { position: 'absolute', left: 16, right: 16, padding: 18, gap: 8, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  count: { fontSize: 13, fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  skip: { paddingVertical: 8, paddingHorizontal: 4 },
});
