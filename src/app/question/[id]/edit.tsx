import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { getQuestion } from '../../../data/library';
import { listProfiles, updateQuestion } from '../../../data/repo';
import type { Difficulty, Question } from '../../../domain/types';
import { Body, Button, Card, Chip, Field, H2, IconButton, Loading, Notice, Row, Screen, space } from '../../../ui/kit';
import { LETTERS } from '../../../ui/QuestionCard';

export default function EditQuestion() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [q, setQ] = useState<Question | null>(null);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const found = await getQuestion(db, id);
      const row = await db.getFirstAsync<{ workspace_id: string }>('SELECT workspace_id FROM questions WHERE id = ?', id);
      const profiles = row ? await listProfiles(db, row.workspace_id) : [];
      const list = profiles.flatMap((p) => p.profile.sections.flatMap((s) => s.subjects ?? []));
      setSubjects([...new Set([...list, ...(found ? [found.subject] : [])])]);
      setQ(found);
    })();
  }, [db, id]);
  if (!q) return <Loading />;

  const isMcq = q.type === 'mcq_single' || q.type === 'mcq_multi';
  const options = q.options ?? [];
  const correct = q.correct_options ?? [];
  const patch = (p: Partial<Question>) => setQ({ ...q, ...p });
  const toggle = (i: number) => patch({ correct_options: correct.includes(i) ? correct.filter((x) => x !== i) : [...correct, i].sort() });
  const removeOption = (i: number) => patch({ options: options.filter((_, k) => k !== i), correct_options: correct.filter((c) => c !== i).map((c) => (c > i ? c - 1 : c)) });

  const save = async () => {
    const texts = options.map((o) => o.trim());
    if (!q.stem.trim()) return setError('The question can’t be empty.');
    if (isMcq && texts.length < 2) return setError('Add at least 2 options.');
    if (isMcq && texts.some((o) => !o)) return setError('Fill in every option, or remove the empty ones.');
    const answered = isMcq && correct.length > 0;
    await updateQuestion(db, {
      ...q,
      stem: q.stem.trim(),
      options: isMcq ? texts : q.options,
      // Your own confirmation counts as an answer key. Removing the answer takes the question out of scoring.
      doubtful: undefined,
      trust: !isMcq ? q.trust : !answered ? 'unverified' : q.trust === 'unverified' ? 'key_provided' : q.trust,
    });
    router.back();
  };

  return (
    <Screen>
      <Field label="Question" value={q.stem} onChangeText={(stem) => patch({ stem })} multiline />
      {isMcq && (
        <Card style={{ gap: space(3) }}>
          <H2>Options</H2>
          <Body muted>Tap a letter to set the correct answer. Choose more than one only if the official key accepts either.</Body>
          {options.map((o, i) => (
            <Row key={i} style={{ flexWrap: 'nowrap' }}>
              <Chip label={correct.includes(i) ? `${LETTERS[i]} ✓` : LETTERS[i]} selected={correct.includes(i)} onPress={() => toggle(i)} />
              <View style={{ flex: 1 }}>
                <Field label="" value={o} onChangeText={(v) => patch({ options: options.map((x, k) => (k === i ? v : x)) })} accessibilityLabel={`Option ${LETTERS[i]}`} multiline={o.length > 40} />
              </View>
              <IconButton name="close" label={`Remove option ${LETTERS[i]}`} onPress={() => removeOption(i)} />
            </Row>
          ))}
          {options.length < 6 && <Button title="Add an option" kind="ghost" icon="add" onPress={() => patch({ options: [...options, ''] })} />}
        </Card>
      )}
      <Card>
        <H2>Subject</H2>
        <Row>
          {subjects.map((s) => (
            <Chip key={s} label={s} selected={s === q.subject} onPress={() => patch({ subject: s })} />
          ))}
        </Row>
        <H2>Level</H2>
        <Row>
          {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
            <Chip key={d} label={d[0].toUpperCase() + d.slice(1)} selected={d === q.difficulty} onPress={() => patch({ difficulty: d })} />
          ))}
        </Row>
      </Card>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button title="Save" onPress={save} />
    </Screen>
  );
}
