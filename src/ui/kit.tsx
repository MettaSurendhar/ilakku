import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  View,
  type ColorValue,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TrustLevel } from '../domain/types';
import { type Palette, paletteFor } from './themes';

export type { Palette, ThemeId } from './themes';
export { paletteFor, subjectTint, THEMES } from './themes';
const light = paletteFor('iyal', false);

/** Text in the theme's typeface, so the phone's own font theme does not replace it. */
export function Text({ style, ...props }: React.ComponentProps<typeof RNText>) {
  const c = useColors();
  return <RNText {...props} style={[{ fontFamily: c.font }, style]} />;
}
export function TextInput({ style, ...props }: React.ComponentProps<typeof RNTextInput>) {
  const c = useColors();
  return <RNTextInput {...props} style={[{ fontFamily: c.font }, style]} />;
}

const ThemeContext = createContext<Palette>(light);
export const ThemeProvider = ThemeContext.Provider;
export const useColors = () => useContext(ThemeContext);

/** Styles that follow the theme. Built once per palette. */
type Styles = Parameters<typeof StyleSheet.create>[0];

export function makeStyles<T extends Styles>(build: (colors: Palette) => T & Styles) {
  const cache = new Map<Palette, Readonly<T>>();
  return () => {
    const c = useColors();
    let s = cache.get(c);
    if (!s) cache.set(c, (s = StyleSheet.create(build(c))));
    return s;
  };
}

export const space = (n: number) => n * 4;

export function Screen({ children, scroll = true, style }: { children: React.ReactNode; scroll?: boolean; style?: ViewStyle }) {
  const styles = useStyles();
  if (!scroll) return <View style={[styles.screen, style]}>{children}</View>;
  return (
    <ScrollView style={styles.screenScroll} contentContainerStyle={[styles.screen, style]} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: ViewStyle; onPress?: () => void }) {
  const styles = useStyles();
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }, style]} accessibilityRole="button">
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function H1({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  return <Text style={styles.h1}>{children}</Text>;
}
export function H2({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  return <Text style={styles.h2}>{children}</Text>;
}
export function Body({ children, muted, style }: { children: React.ReactNode; muted?: boolean; style?: object }) {
  const styles = useStyles();
  const colors = useColors();
  return <Text style={[styles.body, muted && styles.muted, style]}>{children}</Text>;
}

type ButtonKind = 'primary' | 'secondary' | 'danger' | 'ghost';

export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled: off,
  loading,
  icon,
  style,
}: {
  title: string;
  icon?: IconName;
  /** Shows a spinner and blocks further taps. */
  loading?: boolean;
  onPress: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const styles = useStyles();
  const colors = useColors();
  const disabled = off || loading;
  const palette: Record<ButtonKind, { bg: string; fg: string; border: string }> = {
    primary: { bg: colors.cta, fg: colors.onCta, border: colors.line > 1 ? colors.lineColor : colors.cta },
    secondary: { bg: colors.card, fg: colors.text, border: colors.line > 1 ? colors.lineColor : colors.border },
    danger: { bg: colors.card, fg: colors.danger, border: colors.dangerSoft },
    ghost: { bg: 'transparent', fg: colors.primary, border: 'transparent' },
  };
  const p = palette[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: p.bg, borderColor: p.border },
        // Themes with depth stand the main buttons up on a darker edge, which presses down on tap.
        colors.depth > 0 && (kind === 'primary' || kind === 'secondary') && { borderBottomWidth: colors.depth + Math.max(1, colors.line), borderBottomColor: kind === 'primary' ? colors.ctaEdge : colors.lineColor },
        (pressed || disabled) && { opacity: disabled ? 0.45 : 0.8 },
        pressed && colors.depth > 0 && { borderBottomWidth: Math.max(1, colors.line), transform: [{ translateY: colors.depth }] },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={p.fg} /> : icon ? <Icon name={icon} size={20} color={p.fg} /> : null}
      <Text style={[styles.buttonText, { color: p.fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      hitSlop={4}
      style={[styles.chip, selected && { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
    >
      <Text style={[styles.chipText, selected && { color: colors.primary, fontWeight: '600' }]}>{label}</Text>
    </Pressable>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2), alignItems: 'center' }, style]}>{children}</View>;
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={{ gap: space(1) }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput placeholderTextColor={colors.muted} style={[styles.input, props.multiline && { minHeight: 88, textAlignVertical: 'top' }]} {...props} />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Pill({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'success' | 'danger' | 'warn' | 'primary' }) {
  const styles = useStyles();
  const colors = useColors();
  const map = {
    neutral: { bg: colors.subtle, fg: colors.muted },
    success: { bg: colors.successSoft, fg: colors.success },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    warn: { bg: colors.warnSoft, fg: colors.warn },
    primary: { bg: colors.primarySoft, fg: colors.primary },
  }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: map.bg }]}>
      <Text style={[styles.pillText, { color: map.fg }]}>{text}</Text>
    </View>
  );
}

export const TRUST_LABEL: Record<TrustLevel, string> = {
  key_provided: 'Answer key',
  derived_grounded: 'Derived from your books',
  unverified: 'Unverified · not scored',
};

export function TrustBadge({ trust }: { trust: TrustLevel }) {
  const tone = trust === 'key_provided' ? 'success' : trust === 'derived_grounded' ? 'primary' : 'warn';
  return <Pill text={TRUST_LABEL[trust]} tone={tone} />;
}

/** A soft pulse from dim to full, shared by every block of one placeholder; still with "reduce motion" on. */
function usePulse() {
  const [v] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!live || reduce) return;
      const step = (toValue: number) => Animated.timing(v, { toValue, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
      loop = Animated.loop(Animated.sequence([step(0.6), step(1)]));
      loop.start();
    });
    return () => {
      live = false;
      loop?.stop();
    };
  }, [v]);
  return v;
}

/**
 * What shows while a page loads: grey blocks in the shape of the page to come, so it does not jump.
 * `cards` for dashboards, `list` for lists, `text` for a question or document, `plain` for the bare ground.
 * `inline` sits inside a Screen that already has padding.
 */
export function Loading({ kind = 'cards', inline = false }: { kind?: 'cards' | 'list' | 'text' | 'plain'; inline?: boolean }) {
  const c = useColors();
  const pulse = usePulse();
  if (kind === 'plain') return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  // Darker than the page in light mode, lighter in dark mode, so the blocks read on either.
  const tone = c.dark ? c.subtle : c.border;
  const block = (height: number, width: ViewStyle['width'] = '100%', radius = c.radius) => ({ height, width, borderRadius: radius, backgroundColor: tone });
  const cardStyle = (height: number) => [block(height), { backgroundColor: c.card, borderWidth: Math.max(1, c.line), borderColor: c.border, padding: space(4), gap: 10 }];
  // A card with two lines of "text" in it, so it reads as content to come.
  const card = (height: number, style?: ViewStyle) => (
    <View style={[cardStyle(height), style]}>
      <View style={line('46%', 14)} />
      {height > 60 && <View style={line('28%')} />}
    </View>
  );
  function line(width: ViewStyle['width'], height = 12) {
    return block(height, width, 6);
  }
  const row = { flexDirection: 'row' as const, gap: space(3) };
  let shape: React.ReactNode;
  if (kind === 'list') {
    shape = (
      <>
        <View style={block(48)} />
        <View style={row}>
          {[64, 72, 88].map((w) => (
            <View key={w} style={block(34, w, 17)} />
          ))}
        </View>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={{ gap: 8, paddingVertical: 6 }}>
            <View style={line(i % 2 ? '72%' : '88%', 14)} />
            <View style={line('36%')} />
          </View>
        ))}
      </>
    );
  } else if (kind === 'text') {
    shape = (
      <>
        <View style={line('40%')} />
        <View style={{ gap: 10 }}>
          <View style={line('94%', 16)} />
          <View style={line('80%', 16)} />
        </View>
        {[0, 1, 2, 3].map((i) => (
          <React.Fragment key={i}>{card(52)}</React.Fragment>
        ))}
      </>
    );
  } else {
    shape = (
      <>
        {card(112)}
        <View style={row}>
          {card(64, { flex: 1 })}
          {card(64, { flex: 1 })}
        </View>
        <View style={row}>
          {card(64, { flex: 1 })}
          {card(64, { flex: 1 })}
        </View>
        {card(88)}
      </>
    );
  }
  return (
    <Animated.View
      style={[{ gap: space(4), opacity: pulse }, inline ? null : { flex: 1, padding: space(4), backgroundColor: c.bg }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
    >
      {shape}
    </Animated.View>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export function formatMarks(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '');
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  return `${h ? h + ':' : ''}${mm}:${String(r).padStart(2, '0')}`;
}

// ---------- Icons and list parts ----------

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Decorative by default; give `label` when the icon is the only sign of its meaning. */
export function Icon({ name, size = 22, color, label }: { name: IconName; size?: number; color?: ColorValue; label?: string }) {
  const colors = useColors();
  return <Ionicons name={name} size={size} color={color ?? colors.muted} accessible={!!label} accessibilityLabel={label} importantForAccessibility={label ? 'yes' : 'no'} />;
}

export function IconButton({ name, label, onPress, color, disabled, selected, size = 22 }: { name: IconName; label: string; onPress: () => void; color?: string; disabled?: boolean; selected?: boolean; size?: number }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      style={({ pressed }) => [styles.iconButton, selected && { backgroundColor: colors.primarySoft }, (pressed || disabled) && { opacity: disabled ? 0.35 : 0.6 }]}
    >
      <Icon name={name} size={size} color={selected ? colors.primary : (color ?? colors.text)} />
    </Pressable>
  );
}

/** One tappable line: icon, title, detail, and something at the end. */
export function ListRow({ icon, title, detail, right, onPress, lines = 2, tone = 'neutral' }: { icon?: IconName; title: string; detail?: React.ReactNode; right?: React.ReactNode; onPress?: () => void; lines?: number; tone?: 'neutral' | 'primary' | 'danger' }) {
  const styles = useStyles();
  const colors = useColors();
  const fg = tone === 'danger' ? colors.danger : tone === 'primary' ? colors.primary : colors.text;
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={({ pressed }) => [styles.listRow, pressed && { backgroundColor: colors.subtle }]}>
      {icon && (
        <View style={[styles.rowIcon, tone === 'danger' && { backgroundColor: colors.dangerSoft }]}>
          <Icon name={icon} size={20} color={tone === 'danger' ? colors.danger : colors.primary} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.rowTitle, { color: fg }]} numberOfLines={lines}>
          {title}
        </Text>
        {typeof detail === 'string' ? <Text style={styles.rowDetail}>{detail}</Text> : detail}
      </View>
      {right ?? (onPress ? <Icon name="chevron-forward" size={18} /> : null)}
    </Pressable>
  );
}

/** Rows grouped in one card with thin lines between them. */
export function RowGroup({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  const rows = React.Children.toArray(children);
  return (
    <View style={styles.group}>
      {rows.map((r, i) => (
        <View key={i} style={i > 0 && styles.divider}>
          {r}
        </View>
      ))}
    </View>
  );
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.sectionTitle}>
      <Text style={styles.h2} accessibilityRole="header">
        {title}
      </Text>
      {action && onAction && (
        <Pressable onPress={onAction} hitSlop={12} accessibilityRole="button">
          <Text style={styles.action}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function ProgressBar({ value, tone = 'primary', label }: { value: number; tone?: 'primary' | 'success' | 'warn' | 'danger'; label?: string }) {
  const styles = useStyles();
  const colors = useColors();
  const v = Math.min(1, Math.max(0, value));
  return (
    <View style={styles.track} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}>
      <View style={{ width: `${v * 100}%`, height: '100%', borderRadius: 4, backgroundColor: colors[tone] }} />
    </View>
  );
}

export function EmptyState({ icon, title, text, children }: { icon: IconName; title: string; text: string; children?: React.ReactNode }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Icon name={icon} size={30} color={colors.primary} />
      </View>
      <Text style={[styles.h2, { textAlign: 'center' }]}>{title}</Text>
      <Text style={[styles.body, { color: colors.muted, textAlign: 'center' }]}>{text}</Text>
      {children && <View style={{ alignSelf: 'stretch', gap: space(2), marginTop: space(2) }}>{children}</View>}
    </View>
  );
}

export function Notice({ tone = 'neutral', icon, children }: { tone?: 'neutral' | 'warn' | 'danger' | 'success' | 'primary'; icon?: IconName; children: React.ReactNode }) {
  const styles = useStyles();
  const colors = useColors();
  const t = { neutral: [colors.subtle, colors.muted], warn: [colors.warnSoft, colors.warn], danger: [colors.dangerSoft, colors.danger], success: [colors.successSoft, colors.success], primary: [colors.primarySoft, colors.primary] }[tone];
  return (
    <View style={[styles.notice, { backgroundColor: t[0] }]} accessibilityLiveRegion="polite">
      <Icon name={icon ?? (tone === 'success' ? 'checkmark-circle' : 'information-circle')} size={20} color={t[1]} />
      <View style={{ flex: 1, gap: space(2) }}>{typeof children === 'string' ? <Text style={styles.body}>{children}</Text> : children}</View>
    </View>
  );
}

/** Buttons fixed to the bottom, clear of the phone's gesture area. */
export function BottomBar({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  return <View style={[styles.bottomBar, { paddingBottom: Math.max(bottom, space(3)) }]}>{children}</View>;
}

const useStyles = makeStyles((colors) => ({
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3), minHeight: 60 },
  rowIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 16, lineHeight: 22, fontWeight: '500' },
  rowDetail: { fontSize: 12, lineHeight: 17, color: colors.muted },
  group: { backgroundColor: colors.card, borderRadius: colors.radius, overflow: 'hidden', borderWidth: colors.line || StyleSheet.hairlineWidth, borderColor: colors.lineColor },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  sectionTitle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space(2), marginBottom: -space(1) },
  action: { color: colors.primary, fontSize: 15, fontWeight: '600' },
  track: { height: 6, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' },
  empty: { alignItems: 'center', gap: space(2), paddingVertical: space(8), paddingHorizontal: space(4) },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: space(1) },
  notice: { flexDirection: 'row', gap: space(3), padding: space(3), borderRadius: 12 },
  bottomBar: { flexDirection: 'row', gap: space(3), paddingHorizontal: space(4), paddingTop: space(3), borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.card },
  screenScroll: { flex: 1, backgroundColor: colors.bg },
  screen: { padding: space(4), gap: space(4), backgroundColor: colors.bg, flexGrow: 1 },
  card: {
    backgroundColor: colors.card,
    borderRadius: colors.radius,
    padding: space(4),
    gap: space(2),
    borderWidth: colors.line || StyleSheet.hairlineWidth,
    borderColor: colors.lineColor,
  },
  h1: { fontSize: 24, fontWeight: '700', color: colors.text, fontFamily: colors.fontDisplay },
  h2: { fontSize: 17, fontWeight: '700', color: colors.text, fontFamily: colors.fontDisplay },
  body: { fontSize: 15, lineHeight: 22, color: colors.text },
  muted: { fontSize: 13, lineHeight: 18, color: colors.muted },
  label: { fontSize: 12, fontWeight: '600', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4 },
  hint: { fontSize: 12, color: colors.muted },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: space(3),
    paddingVertical: space(3),
    fontSize: 16,
    color: colors.text,
  },
  button: {
    minHeight: 48,
    flexDirection: 'row',
    gap: space(2),
    borderRadius: Math.round(colors.radius * 0.7),
    borderWidth: Math.max(1, colors.line),
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space(4),
  },
  buttonText: { fontSize: 16, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  chip: {
    maxWidth: '100%',
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipText: { fontSize: 14, color: colors.text },
  pill: { alignSelf: 'flex-start', paddingHorizontal: space(2), paddingVertical: 2, borderRadius: 6 },
  pillText: { fontSize: 12, fontWeight: '600' },
  stat: { flexGrow: 1, flexBasis: 90, backgroundColor: colors.card, borderRadius: Math.round(colors.radius * 0.8), padding: space(3), borderWidth: colors.line || StyleSheet.hairlineWidth, borderColor: colors.lineColor },
  statValue: { fontSize: 22, fontWeight: '700', color: colors.text, fontFamily: colors.fontDisplay },
  statLabel: { fontSize: 11, color: colors.muted, marginTop: 2 },
}));
