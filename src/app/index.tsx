import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { getExam } from '../domain/registry';
import { listWorkspaces, type Workspace } from '../data/repo';
import { Body, Button, Card, colors, H1, H2, Pill, Row, Screen } from '../ui/kit';

type Item = Workspace & { questions: number; sessions: number };

export default function WorkspaceList() {
  const db = useSQLiteContext();
  const [items, setItems] = useState<Item[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      listWorkspaces(db).then(setItems);
    }, [db]),
  );

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <H1>Your exams</H1>
        <Body muted>One workspace per exam. Pick one to continue, or create a new one.</Body>
      </View>

      {items?.length === 0 && (
        <Card>
          <H2>No workspaces yet</H2>
          <Body muted>
            Create a workspace for the exam you are preparing for. The app sets up that exam's pattern so every quiz and mock test
            follows the real rules.
          </Body>
        </Card>
      )}

      {items?.map((w) => {
        const exam = getExam(w.exam_id);
        return (
          <Card key={w.id} onPress={() => router.push(`/workspace/${w.id}`)}>
            <H2>{w.name}</H2>
            {w.description ? <Body muted>{w.description}</Body> : null}
            <Row>
              <Pill text={exam?.name ?? w.exam_id} tone="primary" />
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                {w.questions} questions · {w.sessions} tests taken
              </Text>
            </Row>
          </Card>
        );
      })}

      <Button title="Create workspace" onPress={() => router.push('/workspace/new')} />
    </Screen>
  );
}
