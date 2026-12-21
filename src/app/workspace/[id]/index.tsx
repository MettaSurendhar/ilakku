import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { listPaperLabels } from '../../../domain/paperBuilder';
import { profileTotals } from '../../../domain/profile';
import { getExam } from '../../../domain/registry';
import type { Question } from '../../../domain/types';
import {
  addQuestions,
  deleteWorkspace,
  getWorkspace,
  listProfiles,
  listQuestions,
  listSessions,
  type SessionListItem,
  type StoredProfile,
  type Workspace,
} from '../../../data/repo';
import { SAMPLE_QUESTIONS } from '../../../data/seed/sampleQuestions';
import { G4_2025_LABEL, G4_2025_QUESTIONS } from '../../../data/seed/tnpscG4_2025';
import { Body, Button, Card, colors, formatMarks, H1, H2, Loading, Pill, Row, Screen, Stat } from '../../../ui/kit';

const MODE_LABEL: Record<string, string> = {
  topic_quiz: 'Topic quiz',
  mixed_quiz: 'Mixed quiz',
  full_mock: 'Full mock',
  year_paper: 'Paper',
};

export default function WorkspaceHome() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [ws, setWs] = useState<Workspace | null>(null);
  const [profiles, setProfiles] = useState<StoredProfile[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [sessions, setSessions] = useState<SessionListItem[]>([]);

  const load = useCallback(async () => {
    const [w, p, q, s] = await Promise.all([
      getWorkspace(db, id),
      listProfiles(db, id),
      listQuestions(db, id),
      listSessions(db, id),
    ]);
    setWs(w);
    setProfiles(p);
    setQuestions(q);
    setSessions(s);
  }, [db, id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!ws) return <Loading />;
  const exam = getExam(ws.exam_id);
  const finished = sessions.filter((s) => s.finished_at);
  const avg =
    finished.length && finished.some((s) => (s.max_score ?? 0) > 0)
      ? Math.round(
          (finished.reduce((n, s) => n + (s.max_score ? (s.score ?? 0) / s.max_score : 0), 0) / finished.length) * 100,
        )
      : null;
  const byTrust = {
    key: questions.filter((q) => q.trust === 'key_provided').length,
    derived: questions.filter((q) => q.trust === 'derived_grounded').length,
    unverified: questions.filter((q) => q.trust === 'unverified').length,
  };

  const loadDemo = async () => {
    const n = await addQuestions(db, id, SAMPLE_QUESTIONS);
    await load();
    Alert.alert('Demo questions added', n ? `${n} TNPSC-style demo questions are ready.` : 'They were already in this workspace.');
  };

  const loadPaper = async () => {
    const n = await addQuestions(db, id, G4_2025_QUESTIONS);
    await load();
    Alert.alert('Paper added', `${G4_2025_LABEL}: ${n} new questions. Find it under Paper-wise, or start a full mock.`);
  };
  const canLoadPaper = ws.exam_id === 'tnpsc_g4' && !listPaperLabels(questions).includes(G4_2025_LABEL);

  const confirmDelete = () =>
    Alert.alert('Delete this workspace?', 'Its questions, tests and settings will be removed from this phone. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteWorkspace(db, id);
          router.back();
        },
      },
    ]);

  return (
    <Screen>
      <Stack.Screen options={{ title: ws.name }} />
      <View style={{ gap: 4 }}>
        <H1>{ws.name}</H1>
        {ws.description ? <Body muted>{ws.description}</Body> : null}
        <Row>
          <Pill text={exam?.name ?? ws.exam_id} tone="primary" />
        </Row>
      </View>

      <Row>
        <Stat label="Questions" value={String(questions.length)} />
        <Stat label="Tests taken" value={String(finished.length)} />
        <Stat label="Average score" value={avg === null ? '–' : `${avg}%`} />
      </Row>

      <Card>
        <H2>Practise</H2>
        {questions.length === 0 ? (
          <>
            <Body muted>
              The question bank is empty. Importing your study material and previous-year papers comes in the next build step.
              For now, load a built-in set to try the test engine.
            </Body>
            {canLoadPaper && <Button title="Load 2025 Group 4 paper" onPress={loadPaper} />}
            <Button title="Load demo questions" kind={canLoadPaper ? 'secondary' : 'primary'} onPress={loadDemo} />
          </>
        ) : profiles.length === 0 ? (
          <Body muted>This workspace has no objective exam pattern yet, so tests cannot be built.</Body>
        ) : (
          <>
            <Body muted>Topic quizzes, mixed quizzes, full mocks and paper-wise tests, all marked by this exam's rules.</Body>
            <Button title="Start practice" onPress={() => router.push(`/workspace/${id}/practice`)} />
          </>
        )}
      </Card>

      <Card>
        <H2>Question bank</H2>
        <Row>
          <Pill text={`${byTrust.key} with answer key`} tone="success" />
          <Pill text={`${byTrust.derived} derived from books`} tone="primary" />
          <Pill text={`${byTrust.unverified} unverified`} tone="warn" />
        </Row>
        <Body muted>Unverified questions appear in tests but never count toward your score until you confirm them.</Body>
        {questions.length > 0 && canLoadPaper && <Button title="Load 2025 Group 4 paper" kind="secondary" onPress={loadPaper} />}
        <Button title="Import study material and papers (next step)" kind="secondary" onPress={() => {}} disabled />
      </Card>

      <Card>
        <H2>Exam pattern</H2>
        {profiles.map((p) => {
          const t = profileTotals(p.profile);
          return (
            <Card key={p.id} onPress={() => router.push(`/workspace/${id}/profile/${p.id}`)} style={{ backgroundColor: colors.bg }}>
              <Row>
                <Body style={{ fontWeight: '600' }}>{p.profile.paper}</Body>
                {p.edited && <Pill text="Edited" />}
              </Row>
              <Body muted>
                {p.profile.stage} · {t.questions} questions · {t.marks} marks · {p.profile.duration_min} min
              </Body>
            </Card>
          );
        })}
        {exam?.stages
          .filter((s) => ws.stages.includes(s.stage) && s.pendingNote)
          .map((s) => (
            <Body key={s.stage} muted>
              {s.label}: {s.pendingNote}
            </Body>
          ))}
      </Card>

      {sessions.length > 0 && (
        <Card>
          <H2>Recent tests</H2>
          {sessions.slice(0, 10).map((s) => (
            <Card
              key={s.id}
              style={{ backgroundColor: colors.bg }}
              onPress={() => router.push(s.finished_at ? `/session/${s.id}/result` : `/session/${s.id}`)}
            >
              <Row style={{ justifyContent: 'space-between' }}>
                <Body style={{ fontWeight: '600', flexShrink: 1 }}>{s.title}</Body>
                {s.finished_at ? (
                  <Body>
                    {formatMarks(s.score ?? 0)} / {formatMarks(s.max_score ?? 0)}
                  </Body>
                ) : (
                  <Pill text="In progress" tone="warn" />
                )}
              </Row>
              <Body muted>
                {MODE_LABEL[s.mode]} · {new Date(s.started_at).toLocaleString()}
              </Body>
            </Card>
          ))}
        </Card>
      )}

      <Button title="Delete workspace" kind="danger" onPress={confirmDelete} />
    </Screen>
  );
}
