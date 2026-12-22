import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useMemo, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { type EarnedAchievement, setGoals, syncAchievements } from '../../../data/achievements';
import { getWorkspace, listAttempts, type Workspace } from '../../../data/repo';
import { type AchievementGroup, nameIn, type Tier } from '../../../domain/achievements';
import { type Attempt, today } from '../../../domain/progress';
import { Button, Chip, Icon, type IconName, Loading, makeStyles, Screen, space, Text, useColors } from '../../../ui/kit';
import { ACHIEVEMENTS_TITLE, Kuri } from '../../../ui/Personality';

interface Data {
  ws: Workspace;
  all: EarnedAchievement[];
  attempts: Attempt[];
}

export default function AchievementsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const c = useColors();
  const [data, setData] = useState<Data | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    const [ws, sync, attempts] = await Promise.all([getWorkspace(db, id), syncAchievements(db, id), listAttempts(db, id)]);
    if (ws) setData({ ws, all: sync.all, attempts });
  }, [db, id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!data) return <Loading />;
  const page = { iyal: Milestones, seyal: Badges, magil: Stickers, muthal: Records }[c.theme];
  return (
    <Screen>
      <Stack.Screen options={{ title: ACHIEVEMENTS_TITLE[c.theme] }} />
      <Goals data={data} onChange={() => setEditing(true)} />
      {React.createElement(page, { data })}
      <GoalsSheet
        open={editing}
        ws={data.ws}
        onClose={() => setEditing(false)}
        onSave={async (g) => {
          await setGoals(db, id, g);
          setEditing(false);
          load();
        }}
      />
    </Screen>
  );
}

// ---------- Goals, at the top of every theme ----------

/** Study days so far this week, Monday first. */
function daysThisWeek(attempts: Attempt[], now: number) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return new Set(attempts.filter((a) => a.answered_at >= d.getTime()).map((a) => new Date(a.answered_at).toDateString())).size;
}

function Goals({ data, onChange }: { data: Data; onChange: () => void }) {
  const styles = useStyles();
  const c = useColors();
  const [now] = useState(Date.now);
  const t = useMemo(() => today(data.attempts, now), [data.attempts, now]);
  const week = useMemo(() => daysThisWeek(data.attempts, now), [data.attempts, now]);
  const rows = [
    { label: `Every day: ${data.ws.goal_daily} questions`, value: `${t.answered} today`, frac: t.answered / data.ws.goal_daily, color: c.primary },
    { label: `Every week: study ${data.ws.goal_days} days`, value: `${week} so far`, frac: week / data.ws.goal_days, color: c.success },
  ];
  return (
    <View style={styles.card}>
      <View style={styles.spread}>
        <Text style={styles.title}>Your goals</Text>
        <Pressable onPress={onChange} hitSlop={12} accessibilityRole="button" accessibilityLabel="Change your goals">
          <Text style={[styles.link, { color: c.primary }]}>Change</Text>
        </Pressable>
      </View>
      {rows.map((r) => (
        <View key={r.label} style={{ gap: 6 }}>
          <View style={styles.spread}>
            <Text style={styles.body}>{r.label}</Text>
            <Text style={styles.muted}>{r.value}</Text>
          </View>
          <Bar frac={r.frac} color={r.color} />
        </View>
      ))}
    </View>
  );
}

function GoalsSheet({ open, ws, onClose, onSave }: { open: boolean; ws: Workspace; onClose: () => void; onSave: (g: { daily: number; days: number }) => void }) {
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  const [daily, setDaily] = useState(ws.goal_daily);
  const [days, setDays] = useState(ws.goal_days);
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: Math.max(bottom, space(4)) }]}>
        <Text style={styles.title} accessibilityRole="header">
          Your goals
        </Text>
        <Text style={styles.label}>Questions a day</Text>
        <View style={styles.wrap}>
          {[10, 20, 30, 50].map((n) => (
            <Chip key={n} label={String(n)} selected={daily === n} onPress={() => setDaily(n)} />
          ))}
        </View>
        <Text style={styles.label}>Study days a week</Text>
        <View style={styles.wrap}>
          {[3, 4, 5, 6, 7].map((n) => (
            <Chip key={n} label={String(n)} selected={days === n} onPress={() => setDays(n)} />
          ))}
        </View>
        <Button title="Save goals" onPress={() => onSave({ daily, days })} />
      </View>
    </Modal>
  );
}

// ---------- Shared parts ----------

const frac = (a: EarnedAchievement) => (a.done ? 1 : Math.min(1, a.value / a.target));
const started = (a: EarnedAchievement) => !a.done && a.value > 0;
const notStarted = (a: EarnedAchievement) => !a.done && a.value === 0;
const byEarned = (x: EarnedAchievement, y: EarnedAchievement) => (y.earned_at ?? 0) - (x.earned_at ?? 0);
const byCloseness = (x: EarnedAchievement, y: EarnedAchievement) => frac(y) - frac(x);
const when = (t: number | null) => (t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');

function Bar({ frac: f, color, height = 6 }: { frac: number; color: string; height?: number }) {
  const c = useColors();
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: c.subtle, overflow: 'hidden' }}>
      <View style={{ width: `${Math.min(1, f) * 100}%`, height: '100%', borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

function Section({ title, right }: { title: string; right?: string }) {
  const styles = useStyles();
  return (
    <View style={[styles.spread, { marginTop: space(2) }]}>
      <Text style={styles.section} accessibilityRole="header">
        {title}
      </Text>
      {right ? <Text style={styles.muted}>{right}</Text> : null}
    </View>
  );
}

// ---------- Iyal: milestones ----------

function Milestones({ data }: { data: Data }) {
  const styles = useStyles();
  const c = useColors();
  const [more, setMore] = useState(false);
  const onWay = data.all.filter(started).sort(byCloseness).slice(0, 6);
  const reached = data.all.filter((a) => a.done).sort(byEarned);
  const ahead = data.all.filter(notStarted).slice(0, 6);
  const shown = more ? reached : reached.slice(0, 6);
  return (
    <>
      <Text style={styles.muted}>
        {reached.length} reached, {onWay.length} on the way. Small steps add up.
      </Text>
      {onWay.length > 0 && (
        <>
          <Section title="On the way" />
          <View style={styles.card}>
            {onWay.map((a, i) => (
              <View key={a.key} style={[{ gap: 6, paddingVertical: space(1) }, i > 0 && styles.divider]}>
                <View style={styles.spread}>
                  <Text style={styles.strong}>{nameIn(a, 'iyal')}</Text>
                  <Text style={styles.muted}>{a.progress}</Text>
                </View>
                <Text style={styles.muted}>{a.about}</Text>
                <Bar frac={frac(a)} color={c.subjects[i % c.subjects.length].bar} height={5} />
              </View>
            ))}
          </View>
        </>
      )}
      {reached.length > 0 && (
        <>
          <Section title="Reached" />
          <View>
            {shown.map((a, i) => (
              <View key={a.key} style={{ flexDirection: 'row', gap: space(3.5) }}>
                <View style={{ alignItems: 'center' }}>
                  <View style={[styles.tick, { backgroundColor: c.successSoft }]}>
                    <Icon name="checkmark" size={14} color={c.success} />
                  </View>
                  {i < shown.length - 1 && <View style={{ flex: 1, width: 2, backgroundColor: c.border }} />}
                </View>
                <View style={{ paddingBottom: space(4), gap: 2, flex: 1 }}>
                  <Text style={styles.strong}>{nameIn(a, 'iyal')}</Text>
                  <Text style={styles.muted}>
                    {a.about} · {when(a.earned_at)}
                  </Text>
                </View>
              </View>
            ))}
            {reached.length > 6 && <Button title={more ? 'Show fewer' : `Show ${reached.length - 6} more`} kind="ghost" onPress={() => setMore(!more)} />}
          </View>
        </>
      )}
      {ahead.length > 0 && (
        <>
          <Section title="Ahead" />
          {ahead.map((a) => (
            <View key={a.key} style={{ flexDirection: 'row', gap: space(3), alignItems: 'center' }}>
              <View style={[styles.tick, { borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.border }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.body}>{nameIn(a, 'iyal')}</Text>
                <Text style={styles.muted}>{a.about}</Text>
              </View>
            </View>
          ))}
        </>
      )}
    </>
  );
}

// ---------- Seyal: badges ----------

const TIER: Record<Tier, { bg: string; fg: string }> = { bronze: { bg: '#E8A15C', fg: '#5A2E05' }, silver: { bg: '#C9D2DC', fg: '#38414C' }, gold: { bg: '#FFC93C', fg: '#5A3D00' } };
const GROUPS: { id: AchievementGroup | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'firsts', label: 'Firsts' },
  { id: 'consistency', label: 'Streaks' },
  { id: 'questions', label: 'Questions' },
  { id: 'accuracy', label: 'Accuracy' },
  { id: 'mastery', label: 'Mastery' },
  { id: 'exam', label: 'Exam' },
  { id: 'levels', label: 'Levels' },
];

function Ring({ frac: f, size = 76, children }: { frac: number; size?: number; children: React.ReactNode }) {
  const c = useColors();
  const r = size / 2 - 4;
  const len = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill={c.card} stroke={c.border} strokeWidth={6} />
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.primary} strokeWidth={6} strokeLinecap="round" strokeDasharray={`${len * f} ${len}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {children}
    </View>
  );
}

function Badges({ data }: { data: Data }) {
  const styles = useStyles();
  const c = useColors();
  const [group, setGroup] = useState<AchievementGroup | 'all'>('all');
  const list = data.all.filter((a) => group === 'all' || a.group === group);
  const earned = data.all.filter((a) => a.done).length;
  const next = data.all.filter(started).sort(byCloseness)[0];
  const badge = (a: EarnedAchievement) => {
    const t = TIER[a.tier];
    return (
      <View key={a.key} style={styles.badgeCell} accessible accessibilityLabel={`${a.name}. ${a.about}. ${a.done ? 'Unlocked' : a.progress}`}>
        {a.done ? (
          <View style={[styles.medal, { backgroundColor: t.bg, borderColor: c.card }]}>
            <Icon name={a.icon as IconName} size={30} color={t.fg} />
          </View>
        ) : a.value > 0 ? (
          <Ring frac={frac(a)}>
            <Icon name={a.icon as IconName} size={26} color={c.muted} />
          </Ring>
        ) : (
          <View style={[styles.medal, { backgroundColor: c.subtle, borderColor: c.subtle }]}>
            <Icon name={a.icon as IconName} size={26} color={c.border} />
            <View style={[styles.lock, { backgroundColor: c.card }]}>
              <Icon name="lock-closed" size={13} color={c.muted} />
            </View>
          </View>
        )}
        <Text style={[styles.strong, { fontSize: 14, textAlign: 'center' }]} numberOfLines={2}>
          {a.name}
        </Text>
        <Text style={[styles.small, { textAlign: 'center', color: a.done ? c.muted : c.primary }]} numberOfLines={2}>
          {a.done ? a.about : a.progress}
        </Text>
      </View>
    );
  };
  const part = (title: string, items: EarnedAchievement[]) =>
    items.length > 0 && (
      <>
        <Section title={title} />
        <View style={styles.badgeGrid}>{items.map(badge)}</View>
      </>
    );
  return (
    <>
      <View style={[styles.level, { backgroundColor: c.primary }]}>
        <Text style={[styles.title, { color: c.onPrimary, fontSize: 20 }]}>
          {earned} of {data.all.length} badges
        </Text>
        <View style={{ height: 12, borderRadius: 6, backgroundColor: c.dark ? c.bg : '#4B31D6', padding: 2 }}>
          <View style={{ width: `${(earned / data.all.length) * 100}%`, height: '100%', borderRadius: 4, backgroundColor: c.accent }} />
        </View>
        {next && <Text style={[styles.small, { color: c.onPrimary }]}>Next: {next.name}, {next.progress}</Text>}
      </View>
      <View style={styles.wrap}>
        {GROUPS.filter((g) => g.id === 'all' || data.all.some((a) => a.group === g.id)).map((g) => (
          <Chip key={g.id} label={g.label} selected={group === g.id} onPress={() => setGroup(g.id)} />
        ))}
      </View>
      {part('Unlocked', list.filter((a) => a.done).sort(byEarned))}
      {part('Almost there', list.filter(started).sort(byCloseness))}
      {part('Locked', list.filter(notStarted))}
    </>
  );
}

// ---------- Magil: sticker book ----------

const PAGES: { title: string; groups: AchievementGroup[] }[] = [
  { title: 'Firsts', groups: ['firsts'] },
  { title: 'Big numbers', groups: ['questions', 'accuracy'] },
  { title: 'Every day', groups: ['consistency', 'levels'] },
  { title: 'Exam ready', groups: ['exam', 'mastery'] },
];

function Stickers({ data }: { data: Data }) {
  const styles = useStyles();
  const c = useColors();
  const earned = data.all.filter((a) => a.done).length;
  const next = data.all.filter(started).sort(byCloseness)[0];
  let n = 0;
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space(2.5) }}>
        <Kuri size={76} cheer={earned > 0} />
        <View style={styles.bubble}>
          <Text style={styles.title}>{earned ? `${earned} stickers so far!` : 'Your book is waiting!'}</Text>
          <Text style={styles.body}>{next ? `${next.about}: ${next.progress}. Then it’s yours.` : 'Finish a quiz for your first sticker.'}</Text>
        </View>
      </View>
      {PAGES.map((p, pi) => {
        const items = data.all.filter((a) => p.groups.includes(a.group));
        return (
          <View key={p.title} style={styles.page}>
            <View style={[styles.pageHead, { backgroundColor: c.subjects[pi % c.subjects.length].bg }]}>
              <Text style={[styles.strong, { color: c.dark ? c.subjects[pi % c.subjects.length].fg : c.text }]}>{p.title}</Text>
              <Text style={styles.small}>Page {pi + 1}</Text>
            </View>
            <View style={styles.stickerGrid}>
              {items.map((a) => {
                const i = n++;
                return (
                  <View key={a.key} style={styles.badgeCell} accessible accessibilityLabel={`${nameIn(a, 'magil')}. ${a.done ? 'Collected' : a.progress}`}>
                    {a.done ? (
                      <View style={[styles.sticker, { backgroundColor: c.subjects[i % c.subjects.length].bar, borderRadius: i % 3 ? 36 : 22, transform: [{ rotate: `${((i * 37) % 22) - 11}deg` }] }]}>
                        <Icon name={a.icon as IconName} size={28} color="#FFFFFF" />
                      </View>
                    ) : (
                      <View style={[styles.sticker, styles.emptySticker, { borderColor: c.border }]}>
                        <Text style={[styles.title, { color: c.muted }]}>?</Text>
                      </View>
                    )}
                    <Text style={[styles.strong, { fontSize: 14, textAlign: 'center' }]} numberOfLines={2}>
                      {nameIn(a, 'magil')}
                    </Text>
                    {!a.done && (
                      <Text style={[styles.small, { textAlign: 'center', color: c.primary }]} numberOfLines={2}>
                        {a.value > 0 ? a.progress : a.about}
                      </Text>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </>
  );
}

// ---------- Muthal: records ----------

function Records({ data }: { data: Data }) {
  const styles = useStyles();
  const c = useColors();
  const v = (key: string) => data.all.find((a) => a.key === key)?.value ?? 0;
  const bests = [
    { label: 'Best mock', value: data.all.some((a) => a.key === 'above_line') ? String(Math.round(v('above_line'))) : '–' },
    { label: 'Longest right run', value: String(v('run10')) },
    { label: 'Longest streak', value: `${v('streak3')} days` },
    { label: 'Best test', value: `${v('sharp')}%` },
    { label: 'Questions answered', value: v('q50').toLocaleString() },
    { label: 'XP', value: v('level3').toLocaleString() },
  ];
  const honours = data.all.filter((a) => a.done).sort(byEarned);
  const pursuit = data.all.filter(started).sort(byCloseness).slice(0, 8);
  const notYet = data.all.filter(notStarted);
  return (
    <>
      <Section title="PERSONAL BESTS" />
      <View>
        {bests.map((b) => (
          <View key={b.label} style={[styles.spread, styles.ledger]}>
            <Text style={styles.muted}>{b.label}</Text>
            <Text style={[styles.figure, { color: c.dark ? '#F3E6C4' : c.text }]}>{b.value}</Text>
          </View>
        ))}
      </View>
      {honours.length > 0 && (
        <>
          <Section title="HONOURS" right={`${honours.length} of ${data.all.length}`} />
          {honours.map((a) => (
            <View key={a.key} style={[styles.spread, styles.ledger, { justifyContent: 'flex-start', gap: space(3) }]}>
              <View style={[styles.diamond, { backgroundColor: c.primary }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.strong}>{nameIn(a, 'muthal')}</Text>
                <Text style={styles.small}>{a.about}</Text>
              </View>
              <Text style={styles.small}>{when(a.earned_at)}</Text>
            </View>
          ))}
        </>
      )}
      {pursuit.length > 0 && (
        <>
          <Section title="IN PURSUIT" />
          {pursuit.map((a) => (
            <View key={a.key} style={{ gap: 6, paddingVertical: space(2) }}>
              <View style={styles.spread}>
                <Text style={styles.body}>{nameIn(a, 'muthal')}</Text>
                <Text style={[styles.small, { color: c.primary }]}>{a.progress}</Text>
              </View>
              <Bar frac={frac(a)} color={c.primary} height={2} />
            </View>
          ))}
        </>
      )}
      {notYet.length > 0 && (
        <>
          <Section title="NOT YET ATTEMPTED" />
          <View style={styles.wrap}>
            {notYet.map((a) => (
              <View key={a.key} style={[styles.tag, { borderColor: c.border }]}>
                <Text style={styles.small}>{nameIn(a, 'muthal')}</Text>
              </View>
            ))}
          </View>
        </>
      )}
    </>
  );
}

const useStyles = makeStyles((c) => ({
  card: { backgroundColor: c.card, borderRadius: c.radius, borderWidth: Math.max(1, c.line), borderColor: c.lineColor, padding: space(4), gap: space(3) },
  spread: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space(2) },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  title: { fontSize: 18, fontWeight: '700', color: c.text, fontFamily: c.fontDisplay },
  section: { fontSize: c.theme === 'muthal' ? 12 : 18, letterSpacing: c.theme === 'muthal' ? 1.5 : 0, fontWeight: '700', color: c.theme === 'muthal' ? c.primary : c.text, fontFamily: c.theme === 'muthal' ? c.font : c.fontDisplay },
  strong: { fontSize: 15, fontWeight: '700', color: c.text, fontFamily: c.fontDisplay },
  body: { fontSize: 15, color: c.text, fontFamily: c.font },
  muted: { fontSize: 14, color: c.muted, fontFamily: c.font },
  small: { fontSize: 12, color: c.muted, fontFamily: c.font },
  label: { fontSize: 12, fontWeight: '700', color: c.muted, textTransform: 'uppercase', letterSpacing: 0.5, fontFamily: c.font },
  link: { fontSize: 14, fontWeight: '700', fontFamily: c.font },
  divider: { borderTopWidth: 1, borderTopColor: c.border, paddingTop: space(3) },
  tick: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  level: { borderRadius: c.radius, padding: space(4), gap: space(2) },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space(4.5) },
  badgeCell: { width: '33.33%', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  medal: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  lock: { position: 'absolute', right: -4, bottom: -4, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  bubble: { flex: 1, backgroundColor: c.card, borderWidth: 2, borderColor: c.lineColor, borderRadius: 20, borderBottomLeftRadius: 4, padding: space(3.5), gap: space(1) },
  page: { backgroundColor: c.card, borderWidth: Math.max(1, c.line), borderColor: c.lineColor, borderRadius: c.radius, overflow: 'hidden' },
  pageHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: space(4), paddingVertical: space(2.5), borderBottomWidth: Math.max(1, c.line), borderBottomColor: c.lineColor },
  stickerGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space(3.5), paddingVertical: space(3.5), paddingHorizontal: space(1) },
  sticker: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  emptySticker: { borderWidth: 2.5, borderStyle: 'dashed' },
  ledger: { paddingVertical: space(3), borderBottomWidth: 1, borderBottomColor: c.border },
  figure: { fontSize: 22, fontFamily: c.fontDisplay },
  diamond: { width: 10, height: 10, transform: [{ rotate: '45deg' }] },
  tag: { borderWidth: 1, borderRadius: 999, paddingHorizontal: space(3), paddingVertical: space(1.5) },
  backdrop: { flex: 1, backgroundColor: c.scrim },
  sheet: { backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: space(5), gap: space(3) },
}));
