import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { dailyActivity, latestAnswers, MIN_ANSWERS, subjectProgress, WEAK_BELOW } from '../../domain/progress';
import { useWorkspace } from '../../state/workspace';
import { Body, Button, Card, Chip, EmptyState, H2, Icon, makeStyles, ProgressBar, Row, RowGroup, Screen, SectionTitle, space, Text, useColors } from '../../ui/kit';
import { AchievementsLink } from '../../ui/Personality';
import { SessionRow } from '../../ui/SessionRow';
import { SortButton } from '../SortButton';

const CHART = 88;

export default function Progress() {
  const styles = useStyles();
  const colors = useColors();
  const { ws, attempts, sessions, questions } = useWorkspace();
  const subjects = useMemo(() => subjectProgress(attempts), [attempts]);
  const week = useMemo(() => dailyActivity(attempts, Date.now()), [attempts]);
  const latest = useMemo(() => latestAnswers(attempts), [attempts]);
  const finished = sessions.filter((s) => s.finished_at);
  const [order, setOrder] = useState<'date' | 'best' | 'worst'>('date');
  const [kind, setKind] = useState<'quiz' | 'mock' | 'paper' | null>(null);
  const share = (s: (typeof sessions)[number]) => (s.max_score ? (s.score ?? 0) / s.max_score : -1);
  const tests = sessions
    .filter((s) => !kind || (kind === 'mock' ? s.mode === 'full_mock' : kind === 'paper' ? s.mode === 'year_paper' : !['full_mock', 'year_paper'].includes(s.mode)))
    .sort((a, b) => (order === 'best' ? share(b) - share(a) : order === 'worst' ? share(a) - share(b) : b.started_at - a.started_at));

  if (!finished.length) {
    return (
      <Screen>
        <AchievementsLink workspaceId={ws.id} />
        <Card>
          <EmptyState icon="stats-chart-outline" title="Your progress starts here" text="Finish a quiz to see strong and weak subjects." />
        </Card>
        {sessions.length > 0 && (
          <>
            <SectionTitle title="Unfinished tests" />
            <RowGroup>
              {sessions.map((s) => (
                <SessionRow key={s.id} s={s} />
              ))}
            </RowGroup>
          </>
        )}
      </Screen>
    );
  }

  const right = latest.filter((a) => a.status === 'correct').length;
  const most = Math.max(1, ...week.map((d) => d.count));
  const total = week.reduce((n, d) => n + d.count, 0);
  const steady = subjects.filter((s) => s.answered >= MIN_ANSWERS);
  const early = subjects.filter((s) => s.answered < MIN_ANSWERS);
  const weakest = [...steady].sort((a, b) => a.accuracy - b.accuracy).find((s) => s.accuracy < WEAK_BELOW);

  return (
    <Screen>
      <AchievementsLink workspaceId={ws.id} />
      <Card style={styles.ready}>
        <Ring value={questions.length ? right / questions.length : 0} />
        <View style={{ flex: 1, gap: space(1) }}>
          <H2>Known now</H2>
          <Body muted>
            {right} of {questions.length} questions right on their latest try · {latest.length} tried · {finished.length} {finished.length === 1 ? 'test' : 'tests'} finished
          </Body>
        </View>
      </Card>

      <Card>
        <H2>Last 7 days</H2>
        <View style={styles.chart} accessible accessibilityLabel={week.map((d) => `${new Date(d.day).toLocaleDateString(undefined, { weekday: 'long' })}, ${d.count} questions`).join('. ')}>
          {week.map((d) => (
            <View key={d.day} style={styles.column}>
              <Text style={styles.count}>{d.count || ''}</Text>
              <View style={[styles.bar, { height: Math.max(3, (d.count / most) * CHART), backgroundColor: d.count ? colors.primary : colors.border }]} />
              <Text style={styles.day}>{new Date(d.day).toLocaleDateString(undefined, { weekday: 'short' })}</Text>
            </View>
          ))}
        </View>
        <Body muted>{total ? `${total} questions answered this week.` : 'Nothing yet this week.'}</Body>
      </Card>

      {steady.length > 0 && (
        <Card style={{ gap: space(1) }}>
          <H2>By subject</H2>
          <Body muted>Latest answers · tap to practise</Body>
          {steady.map((s) => {
            const weak = s.accuracy < WEAK_BELOW;
            return (
              <Pressable
                key={s.subject}
                onPress={() => router.push({ pathname: '/workspace/[id]/practice', params: { id: ws.id, mode: 'topic_quiz', subject: s.subject } })}
                accessibilityRole="button"
                accessibilityLabel={`${s.subject}, ${s.accuracy}% right${weak ? ', needs practice' : ''}. Practise`}
                style={({ pressed }) => [styles.subject, pressed && { opacity: 0.6 }]}
              >
                <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                  <Body style={{ flex: 1 }}>{s.subject}</Body>
                  {weak && <Text style={styles.weak}>Needs practice</Text>}
                  <Body style={{ fontWeight: '700' }}>{s.accuracy}%</Body>
                  <Icon name="chevron-forward" size={16} />
                </Row>
                <ProgressBar value={s.accuracy / 100} tone={weak ? 'warn' : 'success'} />
                <Text style={styles.day}>
                  {s.correct} of {s.answered} right
                </Text>
              </Pressable>
            );
          })}
        </Card>
      )}
      {weakest && (
        <Button
          title={`Practise ${weakest.subject}, your weakest`}
          icon="trending-up-outline"
          kind="secondary"
          onPress={() => router.push({ pathname: '/workspace/[id]/practice', params: { id: ws.id, mode: 'topic_quiz', subject: weakest.subject } })}
        />
      )}
      {early.length > 0 && <Body muted>Answer at least {MIN_ANSWERS} questions to see: {early.map((s) => s.subject).join(', ')}.</Body>}

      <SectionTitle title="All tests" />
      <Row>
        <SortButton options={[{ id: 'date', label: 'Newest first' }, { id: 'best', label: 'Best score' }, { id: 'worst', label: 'Lowest score' }]} value={order} onChange={setOrder} />
        {(['quiz', 'mock', 'paper'] as const).map((k) => (
          <Chip key={k} label={{ quiz: 'Quizzes', mock: 'Mocks', paper: 'Papers' }[k]} selected={kind === k} onPress={() => setKind(kind === k ? null : k)} />
        ))}
      </Row>
      <RowGroup>
        {tests.map((s) => (
          <SessionRow key={s.id} s={s} />
        ))}
      </RowGroup>
    </Screen>
  );
}

/** How much of the question bank is known, as a ring. */
function Ring({ value, size = 88 }: { value: number; size?: number }) {
  const colors = useColors();
  const stroke = 10;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityRole="progressbar" accessibilityLabel={`${pct}% known`}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.subtle} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.primary}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${(length * pct) / 100} ${length}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={{ fontSize: 20, fontWeight: '700', color: colors.text }}>{pct}%</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  ready: { flexDirection: 'row', alignItems: 'center', gap: space(4) },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: space(2), marginTop: space(2) },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  bar: { width: '70%', maxWidth: 28, borderRadius: 4 },
  count: { fontSize: 12, color: colors.text, fontWeight: '600' },
  day: { fontSize: 12, color: colors.muted },
  subject: { gap: 6, paddingVertical: space(2) },
  weak: { color: colors.warn, fontSize: 12, fontWeight: '700' },
}));
