import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { deleteWriting, getWriting, saveWriting, type Writing } from '../../data/library';
import { gradeAnswer } from '../../data/study';
import { DictateButton } from '../../ui/DictateButton';
import { Body, Button, Card, formatMarks, H1, H2, Loading, makeStyles, Notice, ProgressBar, Row, Screen, space, TextInput, useColors } from '../../ui/kit';
import { openPage, SourceLink } from '../../ui/QuestionCard';
import { Alert } from '../../ui/alert';
import { HAS_SERVER } from '../../features';

export default function WritingScreen() {
  const styles = useStyles();
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [w, setW] = useState<Writing | null>(null);
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);
  const removed = useRef(false);

  useEffect(() => {
    getWriting(db, id).then((x) => {
      setW(x);
      setAnswer(x?.answer ?? '');
      loaded.current = true;
    });
  }, [db, id]);

  // Drafts save themselves. The marks stay until the answer is marked again.
  const latest = useRef({ answer, w });
  useLayoutEffect(() => {
    latest.current = { answer, w };
  });
  useEffect(() => {
    if (!loaded.current) return;
    const t = setTimeout(() => saveWriting(db, id, answer, latest.current.w?.result ?? null), 500);
    return () => clearTimeout(t);
  }, [answer, db, id]);
  useEffect(
    () => () => {
      if (loaded.current && !removed.current) saveWriting(db, id, latest.current.answer, latest.current.w?.result ?? null);
    },
    [db, id],
  );

  if (!w) return <Loading kind="text" />;
  const words = answer.trim() ? answer.trim().split(/\s+/).length : 0;
  const r = w.result;

  const mark = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await gradeAnswer(db, w.workspace_id, w.question, w.max_marks, answer);
      await saveWriting(db, id, answer, result);
      setW({ ...w, answer, result });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = () =>
    Alert.alert('Delete this answer?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          removed.current = true;
          await deleteWriting(db, id);
          router.back();
        },
      },
    ]);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={96} style={{ flex: 1 }}>
      <Screen>
        <Body style={{ fontSize: 17, lineHeight: 26, fontWeight: '600' }}>{w.question}</Body>
        <Body muted>{formatMarks(w.max_marks)} marks</Body>
        <TextInput value={answer} onChangeText={setAnswer} multiline placeholder={HAS_SERVER ? 'Write your answer here, or speak it' : 'Write your answer here'} placeholderTextColor={colors.muted} accessibilityLabel="Your answer" style={styles.answer} />
        <Body muted>{words} words. Saved as you write.</Body>
        {HAS_SERVER && <DictateButton onText={(t) => setAnswer((a) => (a.trim() ? `${a.trimEnd()} ${t}` : t))} />}
        {error && <Notice tone="danger">{error}</Notice>}
        {HAS_SERVER && <Button title={busy ? 'Marking…' : r ? 'Mark again' : 'Mark my answer'} icon="sparkles-outline" loading={busy} disabled={words < 5} onPress={mark} />}

        {r && (
          <>
            <Card style={{ gap: space(3) }}>
              <H1>
                {formatMarks(r.marks)} of {formatMarks(w.max_marks)}
              </H1>
              {r.criteria.map((c) => (
                <View key={c.name} style={{ gap: 4 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Body style={{ fontWeight: '600' }}>{c.name}</Body>
                    <Body>{c.score}/10</Body>
                  </Row>
                  <ProgressBar value={c.score / 10} label={`${c.name} ${c.score} of 10`} />
                  <Body muted>{c.comment}</Body>
                </View>
              ))}
            </Card>
            <Points title="What worked" items={r.strengths} />
            <Points title="To improve" items={r.improvements} />
            <Points title="A strong answer would cover" items={r.outline} />
            {r.citations.map((c, i) => (
              <SourceLink key={i} text={`${c.title}, page ${c.page}`} onPress={() => openPage(c.document_id, c.page)} />
            ))}
            <Body muted>Marked by AI. It can be wrong, so compare it with your books or a teacher.</Body>
          </>
        )}
        <Button title="Delete" kind="ghost" onPress={remove} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Points({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <Card>
      <H2>{title}</H2>
      {items.map((t, i) => (
        <Body key={i}>• {t}</Body>
      ))}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  answer: { minHeight: 220, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: space(4), fontSize: 16, lineHeight: 25, color: colors.text, textAlignVertical: 'top' },
}));
