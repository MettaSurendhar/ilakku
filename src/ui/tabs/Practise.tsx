import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { addQuestions } from '../../data/repo';
import { SAMPLE_QUESTIONS } from '../../data/seed/sampleQuestions';
import { G4_2025_LABEL, G4_2025_QUESTIONS } from '../../data/seed/tnpscG4_2025';
import { listPaperLabels } from '../../domain/paperBuilder';
import { profileTotals } from '../../domain/profile';
import { mistakeIds, subjectProgress, weakSubjects } from '../../domain/progress';
import { getExam } from '../../domain/registry';
import { useGoToTab } from '../../state/tabs';
import { useStartTest } from '../../state/useStartTest';
import { useWorkspace } from '../../state/workspace';
import { Body, Button, Card, EmptyState, Icon, type IconName, ListRow, makeStyles, Notice, RowGroup, Screen, SectionTitle, space, Text, useColors } from '../../ui/kit';
import { AchievementsLink, ThemeExtras } from '../../ui/Personality';
import { SessionRow } from '../../ui/SessionRow';
import { Alert } from '../alert';
import { DOWNLOAD_URL, HAS_SERVER } from '../../features';

export default function Practise() {
  const styles = useStyles();
  const colors = useColors();
  const { ws, questions, profiles, sessions, attempts, docs, reload } = useWorkspace();
  const db = useSQLiteContext();
  const { start, starting } = useStartTest(ws.id);
  const goToTab = useGoToTab();
  const [loading, setLoading] = useState(false);

  const mistakes = useMemo(() => mistakeIds(attempts), [attempts]);
  const weak = useMemo(() => weakSubjects(subjectProgress(attempts))[0], [attempts]);
  const saved = questions.filter((q) => q.saved_at);
  const labels = useMemo(() => listPaperLabels(questions), [questions]);
  const unfinished = sessions.find((s) => !s.finished_at);
  const pattern = profiles[0]?.profile;
  const mock = pattern ? `${profileTotals(pattern).questions} questions · ${pattern.duration_min >= 60 ? `${+(pattern.duration_min / 60).toFixed(1)} h` : `${pattern.duration_min} min`}` : null;
  const importing = docs.filter((d) => d.status === 'importing' || d.status === 'paused');
  // The sample set uses TNPSC subjects, so it only fits TNPSC and UPSC patterns.
  const samplesFit = /^(tnpsc|upsc)_/.test(ws.exam_id);
  const canLoadPaper = ws.exam_id === 'tnpsc_g4' && !labels.includes(G4_2025_LABEL);
  const hasMains = HAS_SERVER && !!getExam(ws.exam_id)?.stages.some((s) => s.stage === 'mains');
  const go = (params: Record<string, string>) => router.push({ pathname: '/workspace/[id]/practice', params: { id: ws.id, ...params } });

  const load = async (list: typeof SAMPLE_QUESTIONS) => {
    setLoading(true);
    try {
      await addQuestions(db, ws.id, list);
      await reload();
    } catch (e) {
      Alert.alert('Could not add the questions', String(e));
    } finally {
      setLoading(false);
    }
  };

  const importNotice = importing.length > 0 && (
    <Notice tone="primary" icon="cloud-download-outline">
      <Body>
        Reading {importing[0].title}
        {importing.length > 1 ? ` and ${importing.length - 1} more` : ''}: {Math.round(importing[0].progress * 100)}%
      </Body>
    </Notice>
  );

  if (!questions.length) {
    return (
      <Screen>
        {importNotice}
        <Card>
          <EmptyState icon="albums-outline" title="Add your first questions" text={HAS_SERVER ? 'Import a paper, or start with a ready set.' : canLoadPaper || samplesFit ? 'Start with a ready set.' : 'This exam has no questions built in yet. In the Android app you can import your own papers.'}>
            {canLoadPaper && <Button title="Use the 2025 Group 4 paper" icon="document-text-outline" loading={loading} onPress={() => load(G4_2025_QUESTIONS)} />}
            {HAS_SERVER && <Button title="Import my own paper" icon="add" kind={canLoadPaper ? 'secondary' : 'primary'} onPress={() => router.push(`/workspace/${ws.id}/import`)} />}
            {!HAS_SERVER && !canLoadPaper && !samplesFit && <Button title="Get the Android app" icon="logo-android" onPress={() => Linking.openURL(DOWNLOAD_URL)} />}
            {samplesFit && <Button title="Try 39 sample questions" kind="ghost" disabled={loading} onPress={() => load(SAMPLE_QUESTIONS)} />}
          </EmptyState>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      {importNotice}

      {unfinished && <ContinueCard s={unfinished} />}

      <ThemeExtras go={go} />

      {profiles.length === 0 ? (
        <Notice>No objective pattern yet, so no tests.</Notice>
      ) : (
        <>
          {/* Starting practice is why this tab is open, so the ways to practise come first. */}
          <View style={styles.grid}>
            <Tile n={0} icon="flash-outline" title="Quick quiz" onPress={() => go({ mode: 'topic_quiz' })} />
            <Tile n={1} icon="shuffle-outline" title="Mixed quiz" onPress={() => go({ mode: 'mixed_quiz' })} />
            <Tile n={2} icon="document-text-outline" title="Past papers" detail={labels.length ? `${labels.length} ready` : undefined} onPress={() => go({ mode: 'year_paper' })} />
            {HAS_SERVER && <Tile n={3} icon="headset-outline" title="Voice quiz" onPress={() => go({ mode: 'mixed_quiz', voice: '1' })} />}
          </View>
          <Pressable onPress={() => go({ mode: 'full_mock' })} accessibilityRole="button" style={({ pressed }) => [styles.mock, pressed && { opacity: 0.8 }]}>
            <Icon name="timer-outline" size={26} color={colors.warn} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.tileTitle}>Full mock test</Text>
              {mock && <Text style={[styles.tileDetail, { color: colors.warn }]}>{mock}</Text>}
            </View>
            <Icon name="chevron-forward" size={18} color={colors.warn} />
          </Pressable>
        </>
      )}

      <AchievementsLink workspaceId={ws.id} />

      {(mistakes.length > 0 || saved.length > 0 || weak) && (
        <>
          <SectionTitle title="Worth another look" />
          <RowGroup>
            {mistakes.length > 0 && (
              <ListRow
                icon="refresh-outline"
                title="Past mistakes"
                detail={`${mistakes.length} to get right${mistakes.length > 10 ? ', 10 at a time' : ''}`}
                onPress={starting ? undefined : () => start(mistakes.slice(0, 10), 'Past mistakes')}
              />
            )}
            {weak && <ListRow icon="trending-up-outline" title={weak.subject} detail={`${weak.accuracy}% right · needs practice`} onPress={() => go({ mode: 'topic_quiz', subject: weak.subject })} />}
            {saved.length > 0 && (
              <ListRow icon="bookmark-outline" title="Saved questions" detail={`${saved.length} saved`} onPress={starting ? undefined : () => start(saved.map((q) => q.id), 'Saved questions', { count: 20 })} />
            )}
          </RowGroup>
        </>
      )}

      {(hasMains || canLoadPaper) && (
        <RowGroup>
          {hasMains && <ListRow icon="create-outline" title="Answer writing" detail="Mains answers, marked by AI" onPress={() => router.push(`/workspace/${ws.id}/writing`)} />}
          {canLoadPaper && <ListRow icon="add-circle-outline" title="Add the 2025 Group 4 paper" detail="200 questions with TNPSC’s final key" onPress={loading ? undefined : () => load(G4_2025_QUESTIONS)} />}
        </RowGroup>
      )}

      {sessions.some((s) => s.finished_at) && (
        <>
          <SectionTitle title="Recent tests" action="See all" onAction={() => goToTab('progress')} />
          <RowGroup>
            {sessions.filter((s) => s.finished_at).slice(0, 3).map((s) => (
              <SessionRow key={s.id} s={s} />
            ))}
          </RowGroup>
        </>
      )}
    </Screen>
  );
}

/** The newest open test, to pick up where it stopped. */
function ContinueCard({ s }: { s: { id: string; title: string; answered: number; total: number } }) {
  const styles = useStyles();
  const colors = useColors();
  const left = s.total - s.answered;
  // Bold in light mode; in dark mode a solid bright card glares, so it takes the soft tint instead.
  const dark = colors.dark;
  const fg = dark ? colors.text : colors.onPrimary;
  return (
    <View style={[styles.continue, { backgroundColor: dark ? colors.primarySoft : colors.primary }]}>
      <View style={styles.spread}>
        <Text style={[styles.tileTitle, { color: fg, flex: 1 }]} numberOfLines={2}>
          {s.title}
        </Text>
        {s.total > 0 && <Text style={[styles.tileDetail, { color: fg }]}>{s.answered} of {s.total}</Text>}
      </View>
      {s.total > 0 && (
        <View style={[styles.continueTrack, { backgroundColor: `${fg}33` }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: s.total, now: s.answered }}>
          <View style={{ width: `${(s.answered / s.total) * 100}%`, height: '100%', borderRadius: 3, backgroundColor: dark ? colors.primary : colors.onPrimary }} />
        </View>
      )}
      <Pressable
        onPress={() => router.push(`/session/${s.id}`)}
        accessibilityRole="button"
        style={({ pressed }) => [styles.continueButton, { backgroundColor: dark ? colors.cta : colors.card }, pressed && { opacity: 0.8 }]}
      >
        <Icon name="play" size={18} color={dark ? colors.onCta : colors.primary} />
        <Text style={[styles.continueText, { color: dark ? colors.onCta : colors.primary }]}>{s.total > 0 && left > 0 ? `Continue · ${left} left` : s.total > 0 ? 'Finish the test' : 'Continue'}</Text>
      </Pressable>
    </View>
  );
}

/** A practice mode. Seyal and Magil colour each one; Magil also tilts them a little, like stickers. */
function Tile({ n, icon, title, detail, onPress }: { n: number; icon: IconName; title: string; detail?: string; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const tint = colors.theme === 'seyal' || colors.theme === 'magil' ? colors.subjects[n % colors.subjects.length] : null;
  const tilt = colors.theme === 'magil' ? [-2, 2, 1.5, -1.5][n % 4] : 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={detail ? `${title}. ${detail}` : title}
      style={({ pressed }) => [styles.tile, tint && { backgroundColor: tint.bg }, tilt !== 0 && { transform: [{ rotate: `${tilt}deg` }] }, pressed && { opacity: 0.8 }]}
    >
      <Icon name={icon} size={24} color={tint ? tint.fg : colors.primary} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.tileTitle, tint && { color: tint.fg }]}>{title}</Text>
        {detail ? <Text style={[styles.tileDetail, tint && { color: colors.dark ? tint.fg : colors.text }]}>{detail}</Text> : null}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2.5) },
  tile: { flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', minHeight: 64, backgroundColor: colors.card, borderRadius: colors.radius, borderWidth: Math.max(1, colors.line), borderColor: colors.lineColor, paddingHorizontal: space(3.5), paddingVertical: space(3), gap: space(3) },
  tileTitle: { fontSize: 16, fontWeight: '700', color: colors.text, fontFamily: colors.fontDisplay },
  tileDetail: { fontSize: 13, color: colors.muted },
  mock: { flexDirection: 'row', alignItems: 'center', gap: space(3), backgroundColor: colors.warnSoft, borderRadius: colors.radius, paddingVertical: space(3.5), paddingHorizontal: space(4) },
  continue: { borderRadius: colors.radius, padding: space(4), gap: space(3) },
  continueTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  continueButton: { minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(2) },
  continueText: { fontSize: 16, fontWeight: '700', fontFamily: colors.font },
  spread: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space(2) },
}));
