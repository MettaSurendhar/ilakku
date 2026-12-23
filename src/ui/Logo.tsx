import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useColors } from './kit';
import { LOGO_LETTER, LOGO_VIEWBOX } from './logoPath';
import { WORDMARK, WORDMARK_DOT } from './wordmarkPath';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const WRITE_MS = 1800;
const NAME_MS = 700;

/** The phone's "reduce motion" setting, kept up to date. */
export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

/**
 * The mark: இ written with a broad pen, its curl wound into a target that closes in a circle.
 * With `write`, the pen draws it from the bullseye outwards, then calls `onDone`.
 */
export function LogoMark({
  size = 32,
  ink,
  write = false,
  duration = WRITE_MS,
  onDone,
}: {
  size?: number;
  ink?: string;
  write?: boolean;
  duration?: number;
  onDone?: () => void;
}) {
  const c = useColors();
  const reduce = useReduceMotion();
  // How much of the line is still to be drawn: the whole length, down to none.
  const [left] = useState(() => new Animated.Value(write ? LOGO_LETTER.length : 0));

  useEffect(() => {
    if (!write) return;
    if (reduce) {
      left.setValue(0);
      onDone?.();
      return;
    }
    const run = Animated.timing(left, { toValue: 0, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: false });
    run.start(({ finished }) => finished && onDone?.());
    return () => run.stop();
    // onDone is a callback for the end of this one run; a new one must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [write, reduce, left, duration]);

  const stroke = ink ?? c.primary;
  return (
    <Svg width={size} height={size} viewBox={LOGO_VIEWBOX} aria-hidden>
      {LOGO_LETTER.nib.map(([dx, dy], i) =>
        write ? (
          <AnimatedPath
            key={i}
            d={LOGO_LETTER.d}
            transform={`translate(${dx} ${dy})`}
            stroke={stroke}
            strokeWidth={LOGO_LETTER.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            strokeDasharray={[LOGO_LETTER.length, LOGO_LETTER.length]}
            strokeDashoffset={left}
          />
        ) : (
          <Path key={i} d={LOGO_LETTER.d} transform={`translate(${dx} ${dy})`} stroke={stroke} strokeWidth={LOGO_LETTER.width} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        ),
      )}
    </Svg>
  );
}

/**
 * "ilakku" with a target for the i's dot. `height` is the height of the l. With `write`, it is revealed left to right once `start` is true.
 * `ink` and `dot` replace the theme's text and primary colours, for a fixed background such as the splash.
 */
export function Wordmark({
  height = 22,
  write = false,
  start = true,
  ink,
  dot,
}: {
  height?: number;
  write?: boolean;
  start?: boolean;
  ink?: string;
  dot?: string;
}) {
  const c = useColors();
  const reduce = useReduceMotion();
  const width = (height * WORDMARK.width) / WORDMARK.height;
  const [shown] = useState(() => new Animated.Value(write ? 0 : 1));

  useEffect(() => {
    if (!write || !start) return;
    if (reduce) {
      shown.setValue(1);
      return;
    }
    const run = Animated.timing(shown, { toValue: 1, duration: NAME_MS, easing: Easing.out(Easing.quad), useNativeDriver: false });
    run.start();
    return () => run.stop();
  }, [write, start, reduce, shown]);

  const { x, y, r } = WORDMARK_DOT;
  const art = (
    <Svg width={width} height={height} viewBox={`0 0 ${WORDMARK.width} ${WORDMARK.height}`} aria-hidden>
      <Path d={WORDMARK.d} fill={ink ?? c.text} />
      <Circle cx={x} cy={y} r={r * 1.3} stroke={dot ?? c.primary} strokeWidth={r * 0.42} fill="none" />
      <Circle cx={x} cy={y} r={r * 0.5} fill={dot ?? c.primary} />
    </Svg>
  );
  if (!write) return art;
  return (
    <View style={{ width, height }}>
      <Animated.View style={{ width: shown.interpolate({ inputRange: [0, 1], outputRange: [0, width] }), height, overflow: 'hidden' }}>{art}</Animated.View>
    </View>
  );
}

// The logo is written once each time the app starts: by the splash, or else by the first Brand shown.
let writtenThisLaunch = false;

/** Called by the splash, which writes the logo itself, so the header shows it finished. */
export function markLogoWritten() {
  writtenThisLaunch = true;
}

/** The mark and the name: side by side in the header, or stacked on the welcome screen. Written by hand the first time it shows. */
export function Brand({ size = 30, stacked = false }: { size?: number; stacked?: boolean }) {
  const [write] = useState(() => !writtenThisLaunch);
  const [markDone, setMarkDone] = useState(!write);
  useEffect(() => {
    writtenThisLaunch = true;
  }, []);
  return (
    <View style={{ flexDirection: stacked ? 'column' : 'row', alignItems: 'center', gap: size * (stacked ? 0.12 : 0.3) }} accessible accessibilityRole="header" accessibilityLabel="Ilakku">
      <LogoMark size={size} write={write} onDone={() => setMarkDone(true)} />
      <Wordmark height={size * (stacked ? 0.28 : 0.72)} write={write} start={markDone} />
    </View>
  );
}
