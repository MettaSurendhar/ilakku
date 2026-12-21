import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { addQuestions } from '../../data/repo';
import { SAMPLE_QUESTIONS } from '../../data/seed/sampleQuestions';
import { G4_2025_LABEL, G4_2025_QUESTIONS } from '../../data/seed/tnpscG4_2025';
import { listPaperLabels } from '../../domain/paperBuilder';
import { mistakeIds, subjectProgress, weakSubjects } from '../../domain/progress';
import { getExam } from '../../domain/registry';
import { useGoToTab } from '../../state/tabs';
import { useStartTest } from '../../state/useStartTest';
import { useWorkspace } from '../../state/workspace';
import { Body, Button, Card, EmptyState, H2, ListRow, Notice, RowGroup, Screen, SectionTitle } from '../../ui/kit';
import { SessionRow } from '../../ui/SessionRow';

export default function Practise() {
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

      {unfinished && (
        <Card>
          <H2>Continue where you stopped</H2>
          <Body muted>{unfinished.title}</Body>
          <Button title="Continue test" icon="play" onPress={() => router.push(`/session/${unfinished.id}`)} />
        </Card>
      )}

      {profiles.length === 0 ? (
        <Notice>No objective pattern yet, so no tests.</Notice>
      ) : (
        <>
          <SectionTitle title="Practise" />
          <RowGroup>
            <ListRow icon="flash-outline" title="Quick quiz" detail="One subject, 5 to 50 questions" onPress={() => go({ mode: 'topic_quiz' })} />
            <ListRow icon="shuffle-outline" title="Mixed quiz" detail="Questions from every subject" onPress={() => go({ mode: 'mixed_quiz' })} />
            <ListRow icon="document-text-outline" title="Previous-year papers" detail={labels.length ? `${labels.length} ${labels.length === 1 ? 'paper' : 'papers'} ready` : 'Import a paper to use this'} onPress={() => go({ mode: 'year_paper' })} />
            <ListRow icon="headset-outline" title="Voice quiz" detail="Hear questions, answer aloud" onPress={() => go({ mode: 'mixed_quiz', voice: '1' })} />
            <ListRow icon="timer-outline" title="Full mock test" detail="Real pattern, time and marking" onPress={() => go({ mode: 'full_mock' })} />
          </RowGroup>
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
