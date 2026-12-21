import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { createWriting, listWritings, type Writing } from '../../../data/library';
import { listQuestions } from '../../../data/repo';
import type { Question } from '../../../domain/types';
import { Body, Button, Card, Chip, Field, formatMarks, H2, ListRow, Row, RowGroup, Screen, SectionTitle } from '../../../ui/kit';

const MARKS = [5, 10, 15, 20];

export default function WritingList() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [items, setItems] = useState<Writing[]>([]);
  const [find, setFind] = useState('');
  const has = (t: string) => t.toLowerCase().includes(find.trim().toLowerCase());
  const [imported, setImported] = useState<Question[]>([]);
  const [question, setQuestion] = useState('');
  const [marks, setMarks] = useState(10);

  useFocusEffect(
    useCallback(() => {
      listWritings(db, id).then(setItems);
      listQuestions(db, id).then((qs) => setImported(qs.filter((q) => q.type === 'short_answer' || q.type === 'long_answer')));
    }, [db, id]),
  );
  const open = async (text: string, max: number) => router.push(`/writing/${await createWriting(db, id, text, max)}`);

  return (
    <Screen>
      <Body muted>Write or speak an answer. AI marks it as a guide.</Body>
      <Card>
        <Field label="Question" value={question} onChangeText={setQuestion} multiline placeholder="Type or paste a mains question" />
        <Row>
          <Body>Marks</Body>
          {MARKS.map((m) => (
            <Chip key={m} label={String(m)} selected={m === marks} onPress={() => setMarks(m)} />
          ))}
        </Row>
        <Button
          title="Start writing"
          icon="create-outline"
          disabled={question.trim().length < 8}
          onPress={() => {
            open(question.trim(), marks);
            setQuestion('');
          }}
        />
      </Card>
      {items.length + imported.length > 6 && <Field label="" value={find} onChangeText={setFind} placeholder="Search questions" accessibilityLabel="Search questions" />}
      {items.length > 0 && (
        <>
          <SectionTitle title="Your answers" />
          <RowGroup>
            {items.filter((w) => has(w.question)).map((w) => (
              <ListRow
                key={w.id}
                title={w.question}
                detail={new Date(w.created_at).toLocaleDateString()}
                onPress={() => router.push(`/writing/${w.id}`)}
                right={w.result ? <Body style={{ fontWeight: '700' }}>{formatMarks(w.result.marks)}/{formatMarks(w.max_marks)}</Body> : <Body muted>Draft</Body>}
              />
            ))}
          </RowGroup>
        </>
      )}
      {imported.length > 0 && (
        <>
          <H2>From your papers</H2>
          <RowGroup>
            {imported.filter((q) => has(q.stem)).slice(0, 50).map((q) => (
              <ListRow key={q.id} title={q.stem} detail={`${q.marks ?? 10} marks · ${q.source.paper_label ?? q.subject}`} onPress={() => open(q.stem, q.marks ?? 10)} />
            ))}
          </RowGroup>
        </>
      )}
    </Screen>
  );
}
