import { router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { getExam } from '../domain/registry';
import { listWorkspaces, type Workspace } from '../data/repo';
import { Body, Button, Card, EmptyState, Field, H1, IconButton, ListRow, RowGroup, Screen } from '../ui/kit';

type Item = Workspace & { questions: number; sessions: number };

export default function WorkspaceList() {
  const db = useSQLiteContext();
  const [items, setItems] = useState<Item[] | null>(null);
  const [find, setFind] = useState('');
  const shown = items?.filter((w) => `${w.name} ${w.description} ${getExam(w.exam_id)?.name ?? ''}`.toLowerCase().includes(find.trim().toLowerCase()));

  useFocusEffect(
    useCallback(() => {
      listWorkspaces(db).then(setItems);
    }, [db]),
  );

  return (
    <Screen>
      <Stack.Screen options={{ headerRight: () => <IconButton name="settings-outline" label="Settings" onPress={() => router.push('/settings')} /> }} />
      {items?.length === 0 ? (
        <Card>
          <EmptyState icon="school-outline" title="Which exam are you preparing for?" text="Tests follow its real pattern and marking.">
            <Button title="Create a workspace" icon="add" onPress={() => router.push('/workspace/new')} />
          </EmptyState>
        </Card>
      ) : null}
      {items && items.length > 0 && (
        <>
          <View style={{ gap: 4 }}>
            <H1>Your exams</H1>
            
          </View>
          {items.length > 4 && <Field label="" value={find} onChangeText={setFind} placeholder="Search exams" accessibilityLabel="Search your exams" />}
          <RowGroup>
            {(shown ?? []).map((w) => (
              <ListRow
                key={w.id}
                icon="school-outline"
                title={w.name}
                detail={`${getExam(w.exam_id)?.name ?? w.exam_id}\n${w.questions} questions · ${w.sessions} ${w.sessions === 1 ? 'test' : 'tests'} taken`}
                onPress={() => router.push(`/workspace/${w.id}`)}
              />
            ))}
          </RowGroup>
          <Button title="Add another exam" icon="add" kind="secondary" onPress={() => router.push('/workspace/new')} />
        </>
      )}
    </Screen>
  );
}
