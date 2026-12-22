// What each theme adds to the top of the Practise tab, from the learner's own answers:
// Iyal a gentle goal for today, Seyal levels and quests, Magil a cheerful buddy, Muthal scores.
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { type EarnedAchievement, syncAchievements } from '../data/achievements';
import { nameIn } from '../domain/achievements';
import { dayStreak, latestAnswers, levelFor, subjectProgress, today, totalXp, weakSubjects } from '../domain/progress';
import { profileTotals } from '../domain/profile';
import { useWorkspace } from '../state/workspace';
import { Icon, type IconName, makeStyles, type Palette, space, Text, useColors } from './kit';
import { subjectTint } from './themes';

type Go = (params: Record<string, string>) => void;

/** What each theme calls its achievements. */
export const ACHIEVEMENTS_TITLE: Record<Palette['theme'], string> = { iyal: 'Milestones', seyal: 'Badges', magil: 'Sticker book', muthal: 'Records' };
const EARNED_LINE: Record<Palette['theme'], [string, string]> = {
  iyal: ['Milestone reached', 'Milestones reached'],
  seyal: ['Badge unlocked!', 'Badges unlocked!'],
  magil: ['New sticker!', 'New stickers!'],
  muthal: ['New record', 'New records'],
};
const ICON: Record<Palette['theme'], IconName> = { iyal: 'flag-outline', seyal: 'ribbon', magil: 'star', muthal: 'trophy-outline' };

/** A card that opens the achievements page: how many are earned, and the nearest next one. */
export function AchievementsLink({ workspaceId }: { workspaceId: string }) {
  const styles = useStyles();
  const c = useColors();
  const db = useSQLiteContext();
  const [all, setAll] = useState<EarnedAchievement[] | null>(null);
  const { attempts, sessions } = useWorkspace();
  useEffect(() => {
    syncAchievements(db, workspaceId).then((r) => setAll(r.all));
  }, [db, workspaceId, attempts, sessions]);
  if (!all) return null;
  const earned = all.filter((a) => a.done).length;
  const next = all.filter((a) => !a.done && a.value > 0).sort((a, b) => b.value / b.target - a.value / a.target)[0];
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/workspace/[id]/achievements', params: { id: workspaceId } })}
      accessibilityRole="button"
      accessibilityLabel={`${ACHIEVEMENTS_TITLE[c.theme]}: ${earned} of ${all.length}`}
      style={({ pressed }) => [styles.card, styles.row, pressed && { opacity: 0.8 }]}
    >
      <View style={[styles.questIcon, { backgroundColor: c.primarySoft }]}>
        <Icon name={ICON[c.theme]} size={22} color={c.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title}>
          {ACHIEVEMENTS_TITLE[c.theme]} · {earned} of {all.length}
        </Text>
        <Text style={styles.muted} numberOfLines={1}>
          {next ? `Next: ${nameIn(next, c.theme)}, ${next.progress}` : earned ? 'All in hand. Well done!' : 'Finish a quiz to begin.'}
        </Text>
      </View>
      <Icon name="chevron-forward" size={18} />
    </Pressable>
  );
}

/** On a test's result: what this test earned, said the theme's way. */
export function NewAchievements({ workspaceId, since }: { workspaceId: string; since: number }) {
  const styles = useStyles();
  const c = useColors();
  const db = useSQLiteContext();
  const [fresh, setFresh] = useState<EarnedAchievement[]>([]);
  useEffect(() => {
    syncAchievements(db, workspaceId).then((r) => setFresh(r.all.filter((a) => a.earned_at && a.earned_at >= since - 1000)));
  }, [db, workspaceId, since]);
  if (!fresh.length) return null;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/workspace/[id]/achievements', params: { id: workspaceId } })}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, { borderColor: c.primary, borderWidth: 2 }, pressed && { opacity: 0.85 }]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.row}>
        {c.theme === 'magil' ? <Kuri size={56} cheer /> : <Icon name={ICON[c.theme]} size={28} color={c.primary} />}
        <Text style={[styles.title, { flex: 1 }]}>{EARNED_LINE[c.theme][fresh.length > 1 ? 1 : 0]}</Text>
      </View>
      {fresh.map((a) => (
        <View key={a.key} style={styles.row}>
          <Icon name={a.icon as IconName} size={20} color={c.primary} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.body, { fontWeight: '700' }]}>{nameIn(a, c.theme)}</Text>
            <Text style={styles.small}>{a.about}</Text>
          </View>
        </View>
      ))}
    </Pressable>
  );
}

export function ThemeExtras({ go }: { go: Go }) {
  const c = useColors();
  if (c.theme === 'seyal') return <Seyal />;
  if (c.theme === 'magil') return <Magil go={go} />;
  if (c.theme === 'muthal') return <Muthal go={go} />;
  return <Iyal go={go} />;
}

// ---------- Iyal: ten a day, and a soft colour for each subject ----------

function Iyal({ go }: { go: Go }) {
  const styles = useStyles();
  const c = useColors();
  const { ws, attempts } = useWorkspace();
  const goal = ws.goal_daily;
  // Up to 20 dots fit on a line; with a larger goal each dot stands for a few questions.
  const dots = Math.min(goal, 20);
  const per = goal / dots;
  const [now] = useState(Date.now);
  const t = useMemo(() => today(attempts, now), [attempts, now]);
  const subjects = useMemo(() => subjectProgress(attempts).slice(0, 4), [attempts]);
  return (
    <>
      <View style={styles.card}>
        <View style={styles.spread}>
          <Text style={styles.title}>Today’s {goal}</Text>
          <Text style={styles.muted}>{t.answered >= goal ? 'Done for today' : `${t.answered} done`}</Text>
        </View>
        <View style={styles.dots} accessible accessibilityLabel={`${Math.min(t.answered, goal)} of ${goal} answered today`}>
          {Array.from({ length: dots }, (_, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: t.answered >= (i + 1) * per ? subjectTint(c, t.subjects[Math.floor(i * per)]).bar : c.subtle }]} />
          ))}
        </View>
      </View>
      {subjects.length > 0 && (
        <View style={styles.grid}>
          {subjects.map((s) => {
            const tint = subjectTint(c, s.subject);
            return (
              <Pressable
                key={s.subject}
                onPress={() => go({ mode: 'topic_quiz', subject: s.subject })}
                accessibilityRole="button"
                accessibilityLabel={`${s.subject}, ${s.accuracy}% right. Practise`}
                style={({ pressed }) => [styles.tile, { backgroundColor: tint.bg }, pressed && { opacity: 0.8 }]}
              >
                <Text style={[styles.tileTitle, { color: c.dark ? tint.fg : c.text }]} numberOfLines={2}>
                  {s.subject}
                </Text>
                <View style={styles.row}>
                  <View style={[styles.track, { backgroundColor: c.dark ? c.bg : '#FFFFFF' }]}>
                    <View style={{ width: `${s.accuracy}%`, height: '100%', borderRadius: 3, backgroundColor: tint.bar }} />
                  </View>
                  <Text style={[styles.small, { color: tint.fg, fontWeight: '700' }]}>{s.accuracy}%</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </>
  );
}

// ---------- Seyal: level, XP, streak and three daily quests ----------

function Seyal() {
  const styles = useStyles();
  const c = useColors();
  const { ws, attempts, sessions } = useWorkspace();
  const [now] = useState(Date.now);
  const xp = useMemo(() => totalXp(attempts), [attempts]);
  const lv = levelFor(xp);
  const t = useMemo(() => today(attempts, now), [attempts, now]);
  const streak = useMemo(() => dayStreak(attempts, now), [attempts, now]);
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const finishedToday = sessions.filter((s) => s.finished_at && s.finished_at >= midnight).length;
  const quests: { icon: IconName; title: string; done: number; of: number }[] = [
    { icon: 'flash', title: `Answer ${ws.goal_daily} questions`, done: t.answered, of: ws.goal_daily },
    { icon: 'checkmark-done', title: '5 right in a row', done: t.bestRun, of: 5 },
    { icon: 'timer', title: 'Finish a test', done: finishedToday, of: 1 },
  ];
  return (
    <>
      <View style={[styles.level, { backgroundColor: c.primary, borderBottomColor: c.dark ? c.primarySoft : '#4B31D6' }]}>
        <View style={[styles.badge, { backgroundColor: c.accent }]}>
          <Text style={[styles.badgeSmall, { color: c.onAccent }]}>LEVEL</Text>
          <Text style={[styles.badgeBig, { color: c.onAccent }]}>{lv.level}</Text>
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <View style={styles.spread}>
            <Text style={[styles.title, { color: c.onPrimary }]}>{xp.toLocaleString()} XP</Text>
            <View style={styles.flame} accessible accessibilityLabel={`${streak} days in a row`}>
              <Icon name="flame" size={18} color="#FF7A1A" />
              <Text style={styles.flameText}>{streak}</Text>
            </View>
          </View>
          <View style={[styles.xpTrack, { backgroundColor: c.dark ? c.bg : '#4B31D6' }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: lv.needed, now: lv.into }}>
            <View style={{ width: `${(lv.into / lv.needed) * 100}%`, height: '100%', borderRadius: 4, backgroundColor: c.accent }} />
          </View>
          <Text style={[styles.small, { color: c.onPrimary }]}>{lv.needed - lv.into} XP to level {lv.level + 1}</Text>
        </View>
      </View>
      <View style={styles.card}>
        <Text style={styles.title}>Daily quests</Text>
        {quests.map((q, i) => {
          const tint = c.subjects[i];
          const complete = q.done >= q.of;
          return (
            <View key={q.title} style={styles.quest}>
              <View style={[styles.questIcon, { backgroundColor: tint.bg }]}>
                <Icon name={complete ? 'checkmark' : q.icon} size={20} color={tint.fg} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.body}>{q.title}</Text>
                <View style={[styles.track, { height: 8, backgroundColor: c.subtle }]}>
                  <View style={{ width: `${Math.min(1, q.done / q.of) * 100}%`, height: '100%', borderRadius: 4, backgroundColor: complete ? c.success : tint.bar }} />
                </View>
              </View>
              <Text style={[styles.small, { fontWeight: '700', color: complete ? c.success : c.muted }]}>{complete ? 'Done' : `${q.done}/${q.of}`}</Text>
            </View>
          );
        })}
      </View>
    </>
  );
}

// ---------- Magil: Kuri says hello, and a sticker for each day this week ----------

/** Kuri, the study buddy: a smiling target. */
export function Kuri({ size = 80, cheer = false }: { size?: number; cheer?: boolean }) {
  const c = useColors();
  const ink = c.dark ? '#1E1824' : '#2B2233';
  return (
    <Svg width={size} height={(size * 96) / 86} viewBox="0 0 86 96" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Ellipse cx={43} cy={90} rx={26} ry={5} fill={c.dark ? '#00000055' : '#F2DDB8'} />
      <Circle cx={43} cy={48} r={37} fill="#FF6B6B" />
      <Circle cx={43} cy={48} r={27} fill="none" stroke="#FFFFFF" strokeWidth={5} />
      <Circle cx={43} cy={48} r={16} fill="#FFFFFF" />
      {cheer ? (
        <Path d="M34 45c2-3 5-3 7 0M45 45c2-3 5-3 7 0" stroke={ink} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      ) : (
        <>
          <Circle cx={37} cy={46} r={3} fill={ink} />
          <Circle cx={49} cy={46} r={3} fill={ink} />
        </>
      )}
      <Path d={cheer ? 'M35 52c4 6 12 6 16 0z' : 'M37 53c3 4 9 4 12 0'} stroke={ink} strokeWidth={2.4} fill={cheer ? ink : 'none'} strokeLinecap="round" />
      <Path d={cheer ? 'M10 38c-6-10-4-22 2-28' : 'M8 42c-6-6-6-14 0-18'} stroke="#FF6B6B" strokeWidth={6} fill="none" strokeLinecap="round" />
      <Path d={cheer ? 'M76 38c6-10 4-22-2-28' : 'M78 42c6-6 6-14 0-18'} stroke="#FF6B6B" strokeWidth={6} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

function Magil({ go }: { go: Go }) {
  const styles = useStyles();
  const c = useColors();
  const { attempts } = useWorkspace();
  const [now] = useState(Date.now);
  const t = useMemo(() => today(attempts, now), [attempts, now]);
  const days = useMemo(() => {
    const set = new Set(attempts.map((a) => new Date(a.answered_at).toDateString()));
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (6 - i));
      return { label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), on: set.has(d.toDateString()), today: i === 6 };
    });
  }, [attempts, now]);
  const line = t.answered === 0 ? 'Hi! Five quick ones before tea?' : t.correct >= 5 ? `Wow, ${t.correct} right today! One more round?` : `Nice, ${t.answered} done today. Shall we play again?`;
  return (
    <>
      <View style={styles.buddy}>
        <Kuri size={76} cheer={t.correct >= 5} />
        <View style={styles.bubble}>
          <Text style={[styles.title, { fontSize: 17 }]}>{line}</Text>
          <Pressable onPress={() => go({ mode: 'mixed_quiz' })} accessibilityRole="button" style={({ pressed }) => [styles.funButton, pressed && { transform: [{ translateY: 3 }], borderBottomWidth: 2 }]}>
            <Text style={[styles.title, { fontSize: 16, color: c.onCta }]}>Let’s go!</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.card} accessible accessibilityLabel={`Stickers this week: ${days.filter((d) => d.on).length} of 7 days`}>
        <Text style={styles.title}>This week’s stickers</Text>
        <View style={styles.spread}>
          {days.map((d, i) => (
            <View key={i} style={{ alignItems: 'center', gap: 4 }}>
              <View style={[styles.sticker, d.on ? { backgroundColor: c.subjects[i % c.subjects.length].bar, transform: [{ rotate: `${((i * 37) % 24) - 12}deg` }] } : { borderWidth: 2, borderStyle: 'dashed', borderColor: d.today ? c.text : c.border }]}>
                {d.on && <Icon name="star" size={18} color="#FFFFFF" />}
              </View>
              <Text style={[styles.small, d.today && { fontWeight: '700', color: c.text }]}>{d.label}</Text>
            </View>
          ))}
        </View>
      </View>
    </>
  );
}

// ---------- Muthal: best mock against the cut-off, the numbers, and the next weak spot ----------

function Muthal({ go }: { go: Go }) {
  const styles = useStyles();
  const c = useColors();
  const { attempts, sessions, profiles } = useWorkspace();
  const [now] = useState(Date.now);
  const latest = useMemo(() => latestAnswers(attempts), [attempts]);
  const right = latest.filter((a) => a.status === 'correct').length;
  const streak = useMemo(() => dayStreak(attempts, now), [attempts, now]);
  const weakest = useMemo(() => [...weakSubjects(subjectProgress(attempts))].sort((a, b) => a.accuracy - b.accuracy)[0], [attempts]);
  const mocks = sessions.filter((s) => s.finished_at && s.mode === 'full_mock' && s.max_score);
  const best = [...mocks].sort((a, b) => (b.score ?? 0) / (b.max_score ?? 1) - (a.score ?? 0) / (a.max_score ?? 1))[0];
  const profile = profiles[0]?.profile;
  const max = best?.max_score ?? (profile ? profileTotals(profile).marks : 0);
  const cutoff = profile?.qualifying?.total_min_marks ?? (profile?.qualifying?.percent_min ? (profile.qualifying.percent_min / 100) * max : undefined);
  const score = best?.score ?? 0;
  const stats = [
    { value: latest.length ? `${Math.round((right / latest.length) * 100)}%` : '–', label: 'Accuracy' },
    { value: latest.length.toLocaleString(), label: 'Questions solved' },
    { value: String(streak), label: streak === 1 ? 'Day in a row' : 'Days in a row' },
    { value: String(sessions.filter((s) => s.finished_at).length), label: 'Tests finished' },
  ];
  return (
    <>
      <View style={styles.card}>
        <Text style={styles.label}>BEST MOCK</Text>
        {best ? (
          <>
            <View style={styles.row}>
              <Text style={styles.score}>{Math.round(score)}</Text>
              <Text style={[styles.body, { color: c.muted }]}>/ {Math.round(max)}</Text>
            </View>
            <View style={styles.gauge} accessible accessibilityLabel={`${Math.round(score)} of ${Math.round(max)}${cutoff ? `, cut-off ${Math.round(cutoff)}` : ''}`}>
              <View style={[styles.gaugeLine, { backgroundColor: c.border }]} />
              <View style={[styles.gaugeFill, { width: `${Math.min(1, score / max) * 100}%`, backgroundColor: c.primary }]} />
              {cutoff ? <View style={[styles.cut, { left: `${(cutoff / max) * 100}%`, backgroundColor: c.accent }]} /> : null}
            </View>
            {cutoff ? (
              <Text style={styles.muted}>{score >= cutoff ? `${Math.round(score - cutoff)} marks clear of the cut-off of ${Math.round(cutoff)}.` : `${Math.round(cutoff - score)} marks short of the cut-off of ${Math.round(cutoff)}.`}</Text>
            ) : null}
          </>
        ) : (
          <Text style={styles.muted}>No full mock yet. Take one to see where you stand.</Text>
        )}
      </View>
      <View style={styles.statGrid}>
        {stats.map((s) => (
          <View key={s.label} style={styles.stat}>
            <Text style={styles.statValue}>{s.value}</Text>
            <Text style={styles.small}>{s.label}</Text>
          </View>
        ))}
      </View>
      {weakest && (
        <Pressable onPress={() => go({ mode: 'topic_quiz', subject: weakest.subject })} accessibilityRole="button" style={({ pressed }) => [styles.mission, pressed && { opacity: 0.8 }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.label, { color: c.primary }]}>NEXT MISSION</Text>
            <Text style={[styles.title, { fontFamily: c.fontDisplay }]}>{weakest.subject}</Text>
            <Text style={styles.muted}>{weakest.accuracy}% right: the most marks to win back.</Text>
          </View>
          <Icon name="arrow-forward" size={22} color={c.primary} />
        </Pressable>
      )}
    </>
  );
}

const useStyles = makeStyles((c) => ({
  card: { backgroundColor: c.card, borderRadius: c.radius, borderWidth: Math.max(c.line, 1), borderColor: c.lineColor, padding: space(4), gap: space(3) },
  spread: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space(2) },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  title: { fontSize: 18, fontWeight: '700', color: c.text, fontFamily: c.fontDisplay },
  body: { fontSize: 15, color: c.text, fontFamily: c.font },
  muted: { fontSize: 14, color: c.muted, fontFamily: c.font },
  small: { fontSize: 12, color: c.muted, fontFamily: c.font },
  label: { fontSize: 12, letterSpacing: 1.4, fontWeight: '700', color: c.muted, fontFamily: c.font },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { flex: 1, height: 10, borderRadius: 5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3) },
  tile: { flexGrow: 1, flexBasis: '45%', borderRadius: c.radius, padding: space(3.5), gap: space(2.5) },
  tileTitle: { fontSize: 16, fontWeight: '700', fontFamily: c.fontDisplay, minHeight: 40 },
  track: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  level: { flexDirection: 'row', alignItems: 'center', gap: space(3.5), borderRadius: c.radius, padding: space(4), borderBottomWidth: 5 },
  badge: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-4deg' }] },
  badgeSmall: { fontSize: 11, fontWeight: '700', fontFamily: c.font },
  badgeBig: { fontSize: 28, lineHeight: 32, fontWeight: '700', fontFamily: c.fontDisplay },
  flame: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: '#FFE8D6', borderRadius: 14, paddingHorizontal: 8, paddingVertical: 2 },
  flameText: { color: '#A33F00', fontWeight: '700', fontSize: 15, fontFamily: c.font },
  xpTrack: { height: 12, borderRadius: 6, padding: 2, overflow: 'hidden' },
  quest: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  questIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  buddy: { flexDirection: 'row', alignItems: 'flex-end', gap: space(2.5) },
  bubble: { flex: 1, backgroundColor: c.card, borderWidth: 2, borderColor: c.lineColor, borderRadius: 20, borderBottomLeftRadius: 4, padding: space(3.5), gap: space(2.5) },
  funButton: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: space(4.5), borderRadius: 22, backgroundColor: c.cta, borderWidth: 2, borderBottomWidth: 5, borderColor: c.ctaEdge, justifyContent: 'center' },
  sticker: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  score: { fontSize: 46, lineHeight: 52, fontWeight: '700', color: c.dark ? '#F3E6C4' : c.text, fontFamily: c.fontDisplay },
  gauge: { height: 18, justifyContent: 'center' },
  gaugeLine: { position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 2 },
  gaugeFill: { position: 'absolute', left: 0, height: 4, borderRadius: 2 },
  cut: { position: 'absolute', width: 2, height: 18, marginLeft: -1 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderLeftWidth: 1, borderColor: c.border },
  stat: { flexBasis: '50%', flexGrow: 1, padding: space(3.5), borderRightWidth: 1, borderBottomWidth: 1, borderColor: c.border, gap: 2 },
  statValue: { fontSize: 24, color: c.text, fontFamily: c.fontDisplay },
  mission: { flexDirection: 'row', alignItems: 'center', gap: space(3), borderRadius: c.radius, borderWidth: 1, borderColor: c.primary, backgroundColor: c.primarySoft, padding: space(4) },
}));
