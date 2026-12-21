import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import type { Question, QuestionResult, ResultStatus } from '../../../domain/types';
import { getQuestionsByIds, getSession, type SessionRecord } from '../../../data/repo';
import { Body, Button, Card, Chip, colors, formatDuration, formatMarks, H1, H2, Loading, Pill, Row, Screen, Stat, TrustBadge } from '../../../ui/kit';

const LETTERS = 'ABCDEFGH';
type Filter = 'all' | 'wrong' | 'unanswered' | 'correct';

const STATUS: Record<ResultStatus, { label: string; tone: 'success' | 'danger' | 'warn' | 'neutral' | 'primary' }> = {
  correct: { label: 'Correct', tone: 'success' },
  partial: { label: 'Partly correct', tone: 'primary' },
  wrong: { label: 'Wrong', tone: 'danger' },
  unanswered: { label: 'Not answered', tone: 'neutral' },
  not_known: { label: 'Answer not known', tone: 'neutral' },
  pending_review: { label: 'Awaiting grading', tone: 'warn' },
};

export default function Result() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [questions, setQuestions] = useState<Map<string, Question>>(new Map());
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    (async () => {
      const s = await getSession(db, id);
      if (!s) return;
      setQuestions(await getQuestionsByIds(db, s.paper.items.map((i) => i.question_id)));
      setSession(s);
    })();
  }, [db, id]);

  if (!session?.summary) return <Loading />;
  const sum = session.summary;
  // Tests finished before open time was recorded only have start and finish times.
  const elapsed = (session.elapsed_ms || (session.finished_at ?? Date.now()) - session.started_at) / 1000;
  const shown = sum.results
    .map((r, i) => ({ r, i }))
    .filter(({ r }) =>
      filter === 'all'
        ? true
        : filter === 'wrong'
          ? r.status === 'wrong' || r.status === 'partial'
          : filter === 'unanswered'
            ? r.status === 'unanswered' || r.status === 'not_known'
            : r.status === 'correct',
    );
  const uncounted = sum.results.filter((r) => !r.counted).length;

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <H1>
          {formatMarks(sum.total_marks)} / {formatMarks(sum.max_marks)}
        </H1>
        <Body muted>{session.paper.title}</Body>
      </View>

      <Row>
        <Stat label="Score" value={`${sum.percent}%`} />
        <Stat label="Accuracy" value={`${sum.accuracy}%`} />
        <Stat label="Attempted" value={`${sum.attempted}/${sum.total_questions}`} />
        <Stat label="Time" value={formatDuration(elapsed)} />
      </Row>

      {sum.qualifying && (
        <Card style={{ backgroundColor: sum.qualifying.passed ? colors.successSoft : colors.dangerSoft, borderColor: 'transparent' }}>
          <H2>{sum.qualifying.passed ? 'Above the qualifying mark' : 'Below the qualifying mark'}</H2>
          <Body>
            Rule: {sum.qualifying.rule}.
            {sum.qualifying.exact ? '' : ' This was not a full paper, so the check is based on your percentage and is only indicative.'}
          </Body>
        </Card>
      )}

      {uncounted > 0 && (
        <Card style={{ backgroundColor: colors.warnSoft, borderColor: 'transparent' }}>
          <Body>
            {uncounted} question{uncounted === 1 ? ' was' : 's were'} not counted in the score because the answer is unverified or still
            awaiting grading.
          </Body>
        </Card>
      )}

      {sum.sections.length > 1 && (
        <Card>
          <H2>By section</H2>
          {sum.sections.map((s) => (
            <View key={s.section_id} style={{ gap: 2 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Body style={{ flexShrink: 1 }}>{s.name}</Body>
                <Body style={{ fontWeight: '600' }}>
                  {formatMarks(s.marks)} / {formatMarks(s.max_marks)}
                </Body>
              </Row>
              <Body muted>
                {s.correct} right · {s.wrong} wrong · {s.unanswered + s.not_known} skipped
              </Body>
            </View>
          ))}
        </Card>
      )}

      <H2>Review</H2>
      <Row>
        {(['all', 'wrong', 'unanswered', 'correct'] as Filter[]).map((f) => (
          <Chip key={f} label={f === 'all' ? 'All' : f === 'wrong' ? 'Wrong' : f === 'unanswered' ? 'Skipped' : 'Correct'} selected={filter === f} onPress={() => setFilter(f)} />
        ))}
      </Row>

      {shown.map(({ r, i }) => (
        <ReviewCard key={r.question_id} n={i + 1} result={r} q={questions.get(r.question_id)} given={session.responses[r.question_id]} />
      ))}
      {shown.length === 0 && <Body muted>Nothing to show for this filter.</Body>}

      <Button title="Back to workspace" onPress={() => router.dismissTo(`/workspace/${session.workspace_id}`)} />
    </Screen>
  );
}

function ReviewCard({
  n,
  result,
  q,
  given,
}: {
  n: number;
  result: QuestionResult;
  q?: Question;
  given?: { selected?: number[]; text?: string; not_known?: boolean; time_ms?: number };
}) {
  if (!q) return null;
  const st = STATUS[result.status];
  const correct = new Set(q.correct_options ?? []);
  const chosen = new Set(given?.selected ?? []);
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ color: colors.muted, fontWeight: '600' }}>Q{n}</Text>
        <Row>
          <Pill text={st.label} tone={st.tone} />
          {result.counted && <Pill text={`${result.marks > 0 ? '+' : ''}${formatMarks(+result.marks.toFixed(2))}`} />}
        </Row>
      </Row>
      <Body style={{ fontWeight: '500' }}>{q.stem}</Body>

      {q.options?.map((o, i) => {
        const isRight = correct.has(i);
        const isChosen = chosen.has(i);
        const bg = isRight ? colors.successSoft : isChosen ? colors.dangerSoft : 'transparent';
        return (
          <View key={i} style={{ flexDirection: 'row', gap: 8, padding: 8, borderRadius: 8, backgroundColor: bg }}>
            <Text style={{ fontWeight: '700', color: colors.muted }}>{LETTERS[i]}</Text>
            <Text style={{ flex: 1, color: colors.text }}>
              {o}
              {isRight ? '  ✓' : ''}
              {isChosen && !isRight ? '  (your answer)' : ''}
            </Text>
          </View>
        );
      })}
      {q.type === 'fill_blank' && (
        <Body>
          Your answer: {given?.text || '—'} · Accepted: {(q.accepted_answers ?? []).join(', ')}
        </Body>
      )}
      {(q.type === 'short_answer' || q.type === 'long_answer') && <Body muted>Your answer: {given?.text || '—'}</Body>}

      {q.explanation ? <Body>{q.explanation}</Body> : null}

      {q.citation && (
        <View style={{ gap: 2, borderLeftWidth: 3, borderLeftColor: colors.border, paddingLeft: 10 }}>
          <Text style={{ color: colors.muted, fontSize: 13 }}>
            {q.citation.kind === 'computed' ? 'Working' : 'Source'}: {q.citation.title}
            {q.citation.locator ? ` · ${q.citation.locator}` : ''}
            {q.citation.date ? ` · ${q.citation.date}` : ''}
          </Text>
          {q.citation.excerpt ? <Text style={{ color: colors.muted, fontSize: 13, fontStyle: 'italic' }}>“{q.citation.excerpt}”</Text> : null}
          {q.citation.url ? (
            <Text style={{ color: colors.primary, fontSize: 13 }} onPress={() => Linking.openURL(q.citation!.url!)}>
              Open source
            </Text>
          ) : null}
        </View>
      )}

      <Row>
        <TrustBadge trust={q.trust} />
        <Pill text={q.subject} />
        {given?.time_ms ? <Pill text={`${Math.round(given.time_ms / 1000)} s`} /> : null}
      </Row>
    </Card>
  );
}
