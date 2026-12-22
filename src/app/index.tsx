import { router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { getExam } from '../domain/registry';
import { listWorkspaces, type Workspace } from '../data/repo';
import { Body, Button, Card, Field, H1, IconButton, type IconName, ListRow, makeStyles, RowGroup, Screen } from '../ui/kit';

const LOGO = require('../../assets/logo-mark.png');
const EXAM_ICON: Record<string, IconName> = { Banking: 'business-outline', Other: 'create-outline' };

type Item = Workspace & { questions: number; sessions: number };

export default function WorkspaceList() {
  const styles = useStyles();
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
      <Stack.Screen
        options={{
          headerTitle: () => (
            <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel="Ilakku">
              <Image source={LOGO} style={styles.logo} />
              <Text style={styles.name}>Ilakku</Text>
            </View>
          ),
          headerRight: () => <IconButton name="settings-outline" label="Settings" onPress={() => router.push('/settings')} />,
        }}
      />
      {items?.length === 0 ? (
        <View style={styles.welcome}>
          <Image source={LOGO} style={styles.hero} accessibilityIgnoresInvertColors />
          <Text style={styles.title}>இலக்கு</Text>
          <Text style={styles.latin}>Ilakku</Text>
          <Body muted style={{ textAlign: 'center' }}>Your exam. Your target.</Body>
          <Card style={{ alignSelf: 'stretch', marginTop: 16 }}>
            <Body style={{ fontWeight: '600' }}>Which exam are you preparing for?</Body>
            <Body muted>Tests follow its real pattern and marking.</Body>
            <Button title="Create a workspace" icon="add" onPress={() => router.push('/workspace/new')} />
          </Card>
        </View>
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
                icon={EXAM_ICON[getExam(w.exam_id)?.body ?? ''] ?? 'school-outline'}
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

const useStyles = makeStyles((colors) => ({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 30, height: 30 },
  name: { fontSize: 22, fontFamily: 'AtkinsonHyperlegible_700Bold', color: colors.primary, letterSpacing: 0.5 },
  welcome: { alignItems: 'center', gap: 6, paddingTop: 32 },
  hero: { width: 132, height: 132, marginBottom: 8 },
  title: { fontSize: 32, fontWeight: '800', color: colors.primary },
  latin: { fontSize: 18, fontFamily: 'AtkinsonHyperlegible_700Bold', color: colors.muted, letterSpacing: 1, marginTop: -4 },
}));
