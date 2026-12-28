import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { getQuestion } from '../../../data/library';
import { deleteQuestion } from '../../../data/repo';
import type { Question } from '../../../domain/types';
import { ListRow, Loading, RowGroup, Screen } from '../../../ui/kit';
import { QuestionCard } from '../../../ui/QuestionCard';
import { stopSpeaking } from '../../../voice/speech';
import { Alert } from '../../../ui/alert';

export default function QuestionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [q, setQ] = useState<Question | null>(null);
  const [workspaceId, setWorkspaceId] = useState('');

  useFocusEffect(
    useCallback(() => {
      getQuestion(db, id).then(setQ);
      db.getFirstAsync<{ workspace_id: string }>('SELECT workspace_id FROM questions WHERE id = ?', id).then((r) => setWorkspaceId(r?.workspace_id ?? ''));
      return stopSpeaking;
    }, [db, id]),
  );
  if (!q) return <Loading kind="text" />;

  const remove = () =>
    Alert.alert('Delete this question?', 'It will no longer appear in tests.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteQuestion(db, q.id);
          router.back();
        },
      },
    ]);

  return (
    <Screen>
      <QuestionCard q={q} n={q.source.q_no} workspaceId={workspaceId} />
      <RowGroup>
        <ListRow icon="create-outline" title={q.trust === 'unverified' ? 'Set the answer or fix the text' : 'Edit'} onPress={() => router.push({ pathname: '/question/[id]/edit', params: { id: q.id } })} />
        <ListRow icon="trash-outline" title="Delete" tone="danger" onPress={remove} right={<></>} />
      </RowGroup>
    </Screen>
  );
}
