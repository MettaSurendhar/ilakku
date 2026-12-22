import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { addQuestions } from '../../data/repo';
import { SAMPLE_QUESTIONS } from '../../data/seed/sampleQuestions';
import { G4_2025_LABEL, G4_2025_QUESTIONS } from '../../data/seed/tnpscG4_2025';
import { listPaperLabels } from '../../domain/paperBuilder';
import { mistakeIds, subjectProgress, weakSubjects } from '../../domain/progress';
import { getExam } from '../../domain/registry';
import { useGoToTab } from '../../state/tabs';
import { useStartTest } from '../../state/useStartTest';
import { useWorkspace } from '../../state/workspace';
import { Body, Button, Card, EmptyState, Icon, type IconName, ListRow, makeStyles, Notice, RowGroup, Screen, SectionTitle, space, Text, useColors } from '../../ui/kit';
import { AchievementsLink, ThemeExtras } from '../../ui/Personality';
import { SessionRow } from '../../ui/SessionRow';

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
  const importing = docs.filter((d) => d.status === 'importing' || d.status === 'paused');
  // The sample set uses TNPSC subjects, so it only fits TNPSC and UPSC patterns.
  const samplesFit = /^(tnpsc|upsc)_/.test(ws.exam_id);
  const canLoadPaper = ws.exam_id === 'tnpsc_g4' && !labels.includes(G4_2025_LABEL);
  const hasMains = !!getExam(ws.exam_id)?.stages.some((s) => s.stage === 'mains');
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
          <EmptyState icon="albums-outline" title="Add your first questions" text="Import a paper, or start with a ready set.">
            {canLoadPaper && <Button title="Use the 2025 Group 4 paper" icon="document-text-outline" loading={loading} onPress={() => load(G4_2025_QUESTIONS)} />}
            <Button title="Import my own paper" icon="add" kind={canLoadPaper ? 'secondary' : 'primary'} onPress={() => router.push(`/workspace/${ws.id}/import`)} />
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
      <AchievementsLink workspaceId={ws.id} />

      {profiles.length === 0 ? (
        <Notice>No objective pattern yet, so no tests.</Notice>
      ) : (
        <>
          <SectionTitle title="Practise" />
          <View style={styles.grid}>
            <Tile n={0} icon="flash-outline" title="Quick quiz" detail="One subject, 5 to 50" onPress={() => go({ mode: 'topic_quiz' })} />
            <Tile n={1} icon="shuffle-outline" title="Mixed quiz" detail="Every subject" onPress={() => go({ mode: 'mixed_quiz' })} />
            <Tile n={2} icon="document-text-outline" title="Past papers" detail={labels.length ? `${labels.length} ${labels.length === 1 ? 'paper' : 'papers'} ready` : 'Import one first'} onPress={() => go({ mode: 'year_paper' })} />
            <Tile n={3} icon="headset-outline" title="Voice quiz" detail="Listen, answer aloud" onPress={() => go({ mode: 'mixed_quiz', voice: '1' })} />
          </View>
          <Pressable onPress={() => go({ mode: 'full_mock' })} accessibilityRole="button" style={({ pressed }) => [styles.mock, pressed && { opacity: 0.8 }]}>
            <Icon name="timer-outline" size={26} color={colors.warn} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.tileTitle}>Full mock test</Text>
              <Text style={[styles.tileDetail, { color: colors.warn }]}>Real pattern, time and marking</Text>
            </View>
            <Icon name="chevron-forward" size={18} color={colors.warn} />
          </Pressable>
        </>
      )}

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
  return (
    <View style={styles.continue}>
      <View style={styles.spread}>
        <Text style={[styles.tileTitle, { color: colors.onPrimary, flex: 1 }]} numberOfLines={2}>
          {s.title}
        </Text>
        {s.total > 0 && <Text style={[styles.tileDetail, { color: colors.onPrimary }]}>{s.answered} of {s.total}</Text>}
      </View>
      {s.total > 0 && (
        <View style={styles.continueTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: s.total, now: s.answered }}>
          <View style={{ width: `${(s.answered / s.total) * 100}%`, height: '100%', borderRadius: 3, backgroundColor: colors.onPrimary }} />
        </View>
      )}
      <Pressable onPress={() => router.push(`/session/${s.id}`)} accessibilityRole="button" style={({ pressed }) => [styles.continueButton, pressed && { opacity: 0.8 }]}>
        <Icon name="play" size={18} color={colors.primary} />
        <Text style={styles.continueText}>{s.total > 0 && left > 0 ? `Continue · ${left} left` : 'Continue'}</Text>
      </Pressable>
    </View>
  );
}

/** A practice mode. Seyal and Magil colour each one; Magil also tilts them a little, like stickers. */
function Tile({ n, icon, title, detail, onPress }: { n: number; icon: IconName; title: string; detail: string; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const tint = colors.theme === 'seyal' || colors.theme === 'magil' ? colors.subjects[n % colors.subjects.length] : null;
  const tilt = colors.theme === 'magil' ? [-2, 2, 1.5, -1.5][n % 4] : 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      style={({ pressed }) => [styles.tile, tint && { backgroundColor: tint.bg }, tilt !== 0 && { transform: [{ rotate: `${tilt}deg` }] }, pressed && { opacity: 0.8 }]}
    >
      <Icon name={icon} size={24} color={tint ? tint.fg : colors.primary} />
      <Text style={[styles.tileTitle, tint && { color: tint.fg }]}>{title}</Text>
      <Text style={[styles.tileDetail, tint && { color: colors.dark ? tint.fg : colors.text }]}>{detail}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2.5) },
  tile: { flexGrow: 1, flexBasis: '45%', backgroundColor: colors.card, borderRadius: colors.radius, borderWidth: Math.max(1, colors.line), borderColor: colors.lineColor, padding: space(3.5), gap: space(1.5) },
  tileTitle: { fontSize: 16, fontWeight: '700', color: colors.text, fontFamily: colors.fontDisplay },
  tileDetail: { fontSize: 13, color: colors.muted },
  mock: { flexDirection: 'row', alignItems: 'center', gap: space(3), backgroundColor: colors.warnSoft, borderRadius: colors.radius, paddingVertical: space(3.5), paddingHorizontal: space(4) },
  continue: { backgroundColor: colors.primary, borderRadius: colors.radius, padding: space(4), gap: space(3) },
  continueTrack: { height: 6, borderRadius: 3, backgroundColor: `${colors.onPrimary}40`, overflow: 'hidden' },
  continueButton: { minHeight: 48, borderRadius: 12, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(2) },
  continueText: { fontSize: 16, fontWeight: '700', color: colors.primary },
  spread: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space(2) },
}));
