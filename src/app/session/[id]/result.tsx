import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getQuestionsByIds, getSession, type SessionRecord } from '../../../data/repo';
import type { Question } from '../../../domain/types';
import { useStartTest } from '../../../state/useStartTest';
import { Body, Button, Card, Chip, formatDuration, formatMarks, H1, H2, Loading, Notice, ProgressBar, Row, space, Stat, useColors } from '../../../ui/kit';
import { NewAchievements } from '../../../ui/Personality';
import { QuestionCard } from '../../../ui/QuestionCard';
import { stopSpeaking } from '../../../voice/speech';

type Filter = 'all' | 'wrong' | 'skipped' | 'marked' | 'correct';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'wrong', label: 'Wrong' },
  { id: 'skipped', label: 'Skipped' },
  { id: 'marked', label: 'Marked' },
  { id: 'correct', label: 'Correct' },
  { id: 'all', label: 'All' },
];

export default function Result() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [questions, setQuestions] = useState<Map<string, Question>>(new Map());
  const [filter, setFilter] = useState<Filter | null>(null);
  // When this page opened: the end of a test that never recorded one.
  const [openedAt] = useState(() => Date.now());
  const { start, starting } = useStartTest(session?.workspace_id ?? '');

  useEffect(() => {
    (async () => {
      const s = await getSession(db, id);
      if (!s) return;
      setQuestions(await getQuestionsByIds(db, s.paper.items.map((i) => i.question_id)));
      setSession(s);
    })();
    return stopSpeaking;
  }, [db, id]);

  const groups = useMemo(() => {
    const all = (session?.summary?.results ?? []).map((r, i) => ({ r, n: i + 1 }));
    return {
      all,
      wrong: all.filter(({ r }) => r.status === 'wrong' || r.status === 'partial'),
      skipped: all.filter(({ r }) => r.status === 'unanswered' || r.status === 'not_known'),
      marked: all.filter(({ r }) => session?.responses[r.question_id]?.marked_for_review),
      correct: all.filter(({ r }) => r.status === 'correct'),
    };
  }, [session]);

  if (!session?.summary) return <Loading />;
  const sum = session.summary;
  // Mistakes are what a learner needs first; with none, show everything.
  const shownFilter = filter ?? (groups.wrong.length ? 'wrong' : 'all');
  const elapsed = (session.elapsed_ms || (session.finished_at ?? openedAt) - session.started_at) / 1000;
  const uncounted = sum.results.filter((r) => !r.counted).length;

  const header = (
    <View style={{ gap: space(4), marginBottom: space(1) }}>
      <View style={{ gap: 4 }}>
        <Body muted>{session.paper.title}</Body>
        <H1>
          {formatMarks(sum.total_marks)} of {formatMarks(sum.max_marks)} marks
        </H1>
        <ProgressBar value={sum.percent / 100} label={`Score ${sum.percent}%`} />
      </View>
      {session.finished_at ? <NewAchievements workspaceId={session.workspace_id} since={session.finished_at} /> : null}
      <Row>
        <Stat label="Score" value={`${sum.percent}%`} />
        <Stat label="Right when answered" value={`${sum.accuracy}%`} />
      </Row>
      <Row style={{ marginTop: -space(2) }}>
        <Stat label="Answered" value={`${sum.attempted}/${sum.total_questions}`} />
        <Stat label="Time" value={formatDuration(elapsed)} />
      </Row>

      {sum.qualifying && (
        <Notice tone={sum.qualifying.passed ? 'success' : 'neutral'} icon={sum.qualifying.passed ? 'checkmark-circle' : 'flag-outline'}>
          <Body style={{ fontWeight: '600' }}>{sum.qualifying.passed ? 'Above the qualifying mark' : 'Below the qualifying mark so far'}</Body>
          <Body muted>
            {sum.qualifying.rule}{sum.qualifying.exact ? '' : ' · rough guide (not a full paper)'}
          </Body>
        </Notice>
      )}
      {uncounted > 0 && (
        <Notice>{`${uncounted} not scored: no confirmed answer`}</Notice>
      )}

      {sum.sections.length > 1 && (
        <Card style={{ gap: space(3) }}>
          <H2>By section</H2>
          {sum.sections.map((s) => (
            <View key={s.section_id} style={{ gap: 6 }}>
              <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                <Body style={{ flex: 1 }}>{s.name}</Body>
                <Body style={{ fontWeight: '600' }}>
                  {formatMarks(s.marks)}/{formatMarks(s.max_marks)}
                </Body>
              </Row>
              <ProgressBar value={s.max_marks ? s.marks / s.max_marks : 0} />
              <Body muted>
                {s.correct} right · {s.wrong} wrong · {s.unanswered + s.not_known} skipped
                {s.min_qualifying_marks !== undefined ? ` · needs ${formatMarks(s.min_qualifying_marks)} in a full paper` : ''}
              </Body>
            </View>
          ))}
        </Card>
      )}

      {groups.wrong.length > 0 && (
        <Button
          title={`Practise ${groups.wrong.length === 1 ? 'the mistake' : `these ${groups.wrong.length} mistakes`} again`}
          icon="refresh"
          loading={starting}
          onPress={() => start(groups.wrong.map((x) => x.r.question_id), 'Mistakes, second try', { replace: true })}
        />
      )}

      <H2>Review</H2>
      <Row>
        {FILTERS.filter((f) => f.id === 'all' || groups[f.id].length).map((f) => (
          <Chip key={f.id} label={`${f.label} ${groups[f.id].length}`} selected={shownFilter === f.id} onPress={() => setFilter(f.id)} />
        ))}
      </Row>
    </View>
  );

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        data={groups[shownFilter]}
        keyExtractor={(x) => x.r.question_id}
        contentContainerStyle={{ padding: space(4), gap: space(3) }}
        initialNumToRender={3}
        windowSize={7}
        ListHeaderComponent={header}
        renderItem={({ item }) => {
          const q = questions.get(item.r.question_id);
          return q ? (
            <QuestionCard q={q} n={item.n} workspaceId={session.workspace_id} result={item.r} given={session.responses[q.id]} />
          ) : (
            <Card>
              <Body muted>Q{item.n}: this question was deleted from the bank.</Body>
            </Card>
          );
        }}
        ListFooterComponent={<Button title="Done" kind="secondary" onPress={() => router.dismissTo(`/workspace/${session.workspace_id}`)} style={{ marginTop: space(2) }} />}
      />
    </SafeAreaView>
  );
}
