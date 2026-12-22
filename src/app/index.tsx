import { router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { getExam } from '../domain/registry';
import { listWorkspaces, practiceToday, type WorkspaceListItem } from '../data/repo';
import { Body, Button, Card, Field, Icon, IconButton, type IconName, makeStyles, ProgressBar, Row, Screen, space, Stat, Text, useColors } from '../ui/kit';
import { Brand } from '../ui/Logo';

const EXAM_ICON: Record<string, IconName> = { Banking: 'business-outline', Other: 'create-outline' };

export default function WorkspaceList() {
  const styles = useStyles();
  const db = useSQLiteContext();
  const [items, setItems] = useState<WorkspaceListItem[] | null>(null);
  const [today, setToday] = useState<{ answered: number; correct: number; streak: number } | null>(null);
  const [find, setFind] = useState('');
  const shown = items?.filter((w) => `${w.name} ${w.description} ${getExam(w.exam_id)?.name ?? ''}`.toLowerCase().includes(find.trim().toLowerCase()));

  useFocusEffect(
    useCallback(() => {
      listWorkspaces(db).then(setItems);
      practiceToday(db).then(setToday);
    }, [db]),
  );

  return (
    <Screen>
      <Stack.Screen
        options={{
          headerTitle: () => <Brand size={30} />,
          headerRight: () => <IconButton name="settings-outline" label="Settings" onPress={() => router.push('/settings')} />,
        }}
      />
      {items?.length === 0 ? (
        <View style={styles.welcome}>
          <Brand size={140} stacked />
          <Body muted style={{ textAlign: 'center' }}>Your exam. Your target.</Body>
          <Card style={{ alignSelf: 'stretch', marginTop: 16 }}>
            <Body style={{ fontWeight: '700' }}>Which exam are you preparing for?</Body>
            <Body muted>Tests follow its real pattern and marking.</Body>
            <Button title="Create a workspace" icon="add" onPress={() => router.push('/workspace/new')} />
          </Card>
        </View>
      ) : null}
      {items && items.length > 0 && (
        <>
          {today && (today.answered > 0 || today.streak > 0) && (
            <Row style={{ flexWrap: 'nowrap' }}>
              <Stat label="answered today" value={String(today.answered)} />
              <Stat label="right today" value={today.answered ? `${Math.round((today.correct / today.answered) * 100)}%` : '–'} />
              <Stat label={today.streak === 1 ? 'day in a row' : 'days in a row'} value={String(today.streak)} />
            </Row>
          )}
          <View style={styles.heading}>
            <Text style={styles.h1} accessibilityRole="header">
              Your exams
            </Text>
            <Text style={styles.sub}>உங்கள் தேர்வுகள்</Text>
          </View>
          {items.length > 4 && <Field label="" value={find} onChangeText={setFind} placeholder="Search exams" accessibilityLabel="Search your exams" />}
          {(shown ?? []).map((w) => (
            <ExamCard key={w.id} w={w} />
          ))}
          <Button title="Add another exam" icon="add" kind="secondary" onPress={() => router.push('/workspace/new')} />
        </>
      )}
    </Screen>
  );
}

function ExamCard({ w }: { w: WorkspaceListItem }) {
  const styles = useStyles();
  const colors = useColors();
  const exam = getExam(w.exam_id);
  const open = () => router.push(`/workspace/${w.id}`);
  return (
    <View style={[styles.exam, w.open && { borderColor: colors.primary, borderWidth: 1.5 }]}>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`${w.name}, ${exam?.name ?? ''}`} style={({ pressed }) => [styles.examTop, pressed && { opacity: 0.7 }]}>
        <View style={styles.examIcon}>
          <Icon name={EXAM_ICON[exam?.body ?? ''] ?? 'school-outline'} size={24} color={colors.primary} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.examName} numberOfLines={2}>
            {w.name}
          </Text>
          <Text style={styles.examKind}>{exam?.name ?? w.exam_id}</Text>
        </View>
        {w.questions === 0 ? <Text style={styles.setUp}>Set up</Text> : <Icon name="chevron-forward" size={18} />}
      </Pressable>
      {w.questions > 0 && (
        <View style={{ gap: space(1.5) }}>
          <View style={styles.spread}>
            <Text style={styles.examKind}>
              Practised {w.tried} of {w.questions}
            </Text>
            <Text style={styles.examKind}>
              {w.sessions} {w.sessions === 1 ? 'test' : 'tests'} taken
            </Text>
          </View>
          <ProgressBar value={w.tried / w.questions} label={`${w.name}: practised ${w.tried} of ${w.questions}`} />
        </View>
      )}
      {w.open && (
        <Button
          title={`Continue ${w.open.title}${w.open.total ? ` · ${w.open.total - w.open.answered} left` : ''}`}
          icon="play"
          onPress={() => router.push(`/session/${w.open!.id}`)}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  welcome: { alignItems: 'center', gap: 8, paddingTop: 32 },
  heading: { flexDirection: 'row', alignItems: 'baseline', gap: space(2), flexWrap: 'wrap', marginTop: space(1) },
  h1: { fontSize: 24, fontWeight: '700', color: colors.text, fontFamily: colors.fontDisplay },
  sub: { fontSize: 14, color: colors.muted },
  exam: { backgroundColor: colors.card, borderRadius: colors.radius, padding: space(4), gap: space(3.5), borderWidth: Math.max(1, colors.line), borderColor: colors.lineColor },
  examTop: { flexDirection: 'row', alignItems: 'center', gap: space(3.5) },
  examIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  examName: { fontSize: 18, fontWeight: '700', color: colors.text, fontFamily: colors.fontDisplay },
  examKind: { fontSize: 14, color: colors.muted },
  setUp: { fontSize: 14, fontWeight: '700', color: colors.primary },
  spread: { flexDirection: 'row', justifyContent: 'space-between', gap: space(2) },
}));
