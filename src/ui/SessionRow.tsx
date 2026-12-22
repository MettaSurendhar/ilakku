import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React from 'react';
import { Alert, View } from 'react-native';
import { deleteSession, type SessionListItem } from '../data/repo';
import { useWorkspace } from '../state/workspace';
import { Body, IconButton, ListRow, Pill, useColors } from './kit';

export function SessionRow({ s }: { s: SessionListItem }) {
  const colors = useColors();
  const db = useSQLiteContext();
  const { reload } = useWorkspace();
  const when = new Date(s.started_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const discard = () =>
    Alert.alert(`Discard “${s.title}”?`, 'Its answers so far will be lost.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: async () => {
          await deleteSession(db, s.id);
          await reload();
        },
      },
    ]);
  return (
    <ListRow
      title={s.title}
      detail={s.finished_at || !s.total ? when : `${when} · ${s.answered} of ${s.total} answered`}
      onPress={() => router.push(s.finished_at ? `/session/${s.id}/result` : `/session/${s.id}`)}
      right={
        !s.finished_at ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Pill text="Resume" tone="primary" />
            <IconButton name="trash-outline" label={`Discard ${s.title}`} size={20} color={colors.muted} onPress={discard} />
          </View>
        ) : s.max_score ? (
          <Body style={{ fontWeight: '700' }}>{Math.round(((s.score ?? 0) / s.max_score) * 100)}%</Body>
        ) : (
          <Body muted>Not scored</Body>
        )
      }
    />
  );
}
