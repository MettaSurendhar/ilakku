import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dailyActivity, latestAnswers, MIN_ANSWERS, subjectProgress, WEAK_BELOW } from '../../../../domain/progress';
import { useWorkspace } from '../../../../state/workspace';
import { Body, Card, EmptyState, H2, Icon, makeStyles, ProgressBar, Row, RowGroup, Screen, SectionTitle, space, Stat, useColors } from '../../../../ui/kit';
import { SessionRow } from '../../../../ui/SessionRow';

const CHART = 88;

export default function Progress() {
  const styles = useStyles();
  const colors = useColors();
  const { ws, attempts, sessions } = useWorkspace();
  const subjects = useMemo(() => subjectProgress(attempts), [attempts]);
  const week = useMemo(() => dailyActivity(attempts, Date.now()), [attempts]);
  const latest = useMemo(() => latestAnswers(attempts), [attempts]);
  const finished = sessions.filter((s) => s.finished_at);

  if (!finished.length) {
    return (
      <Screen>
        <Card>
          <EmptyState icon="stats-chart-outline" title="Your progress starts here" text="Finish a quiz to see which subjects are strong and which need more time." />
        </Card>
      </Screen>
    );
  }

  const right = latest.filter((a) => a.status === 'correct').length;
  const most = Math.max(1, ...week.map((d) => d.count));
  const total = week.reduce((n, d) => n + d.count, 0);
  const steady = subjects.filter((s) => s.answered >= MIN_ANSWERS);
  const early = subjects.filter((s) => s.answered < MIN_ANSWERS);

  return (
    <Screen>
      <Row>
        <Stat label="Questions tried" value={String(latest.length)} />
        <Stat label="Known now" value={latest.length ? `${Math.round((right / latest.length) * 100)}%` : '–'} />
        <Stat label="Tests taken" value={String(finished.length)} />
      </Row>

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
        <Body muted>{total ? `${total} questions answered this week.` : 'No questions this week. Five minutes is enough to start again.'}</Body>
      </Card>

      {steady.length > 0 && (
        <Card style={{ gap: space(1) }}>
          <H2>By subject</H2>
          <Body muted>Based on your latest answer to each question. Tap one to practise it.</Body>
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
      {early.length > 0 && <Body muted>Answer at least {MIN_ANSWERS} questions to see: {early.map((s) => s.subject).join(', ')}.</Body>}

      <SectionTitle title="All tests" />
      <RowGroup>
        {sessions.map((s) => (
          <SessionRow key={s.id} s={s} />
        ))}
      </RowGroup>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: space(2), marginTop: space(2) },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  bar: { width: '70%', maxWidth: 28, borderRadius: 4 },
  count: { fontSize: 12, color: colors.text, fontWeight: '600' },
  day: { fontSize: 12, color: colors.muted },
  subject: { gap: 6, paddingVertical: space(2) },
  weak: { color: colors.warn, fontSize: 12, fontWeight: '700' },
}));
