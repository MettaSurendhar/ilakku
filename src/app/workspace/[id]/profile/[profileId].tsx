import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useState } from 'react';
import { Alert, Switch, View } from 'react-native';
import { chooseSubject, chosenSubject, profileTotals, validateProfile } from '../../../../domain/profile';
import type { ExamProfile, SectionRule } from '../../../../domain/types';
import { getProfile, resetProfile, saveProfile } from '../../../../data/repo';
import { Body, Button, Card, Chip, Field, H1, H2, Loading, Pill, Row, Screen, useColors } from '../../../../ui/kit';

// Number fields are edited as text so partial input ("1.") does not jump.
type Draft = {
  duration: string;
  notKnown: boolean;
  subject?: string;
  sections: { count: string; marks: string; negative: string }[];
};

const toDraft = (p: ExamProfile): Draft => ({
  duration: String(p.duration_min),
  notKnown: !!p.not_known_option,
  subject: chosenSubject(p),
  sections: p.sections.map((s) => ({
    count: String(s.count),
    marks: String(s.marks_per_q),
    // Shown as marks deducted per wrong answer, which is how notifications state it.
    negative: String(+(s.marks_per_q * s.negative_fraction).toFixed(4)),
  })),
});

function applyDraft(profile: ExamProfile, d: Draft): ExamProfile {
  const p = d.subject ? chooseSubject(profile, d.subject) : profile;
  return {
    ...p,
    duration_min: Number(d.duration),
    not_known_option: d.notKnown,
    sections: p.sections.map((s, i): SectionRule => {
      const marks = Number(d.sections[i].marks);
      const neg = Number(d.sections[i].negative);
      return { ...s, count: Number(d.sections[i].count), marks_per_q: marks, negative_fraction: marks > 0 ? neg / marks : 0 };
    }),
  };
}

export default function ProfileScreen() {
  const colors = useColors();
  const { profileId } = useLocalSearchParams<{ id: string; profileId: string }>();
  const db = useSQLiteContext();
  const [profile, setProfile] = useState<ExamProfile | null>(null);
  const [edited, setEdited] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  const load = async () => {
    const p = await getProfile(db, profileId);
    if (!p) return;
    setProfile(p.profile);
    setEdited(p.edited);
    setDraft(toDraft(p.profile));
  };
  useEffect(() => {
    load();
  }, [profileId]);

  if (!profile || !draft) return <Loading />;
  const next = applyDraft(profile, draft);
  const errors = validateProfile(next);
  const t = profileTotals(next);
  const setSec = (i: number, k: keyof Draft['sections'][number], v: string) =>
    setDraft({ ...draft, sections: draft.sections.map((s, j) => (j === i ? { ...s, [k]: v } : s)) });

  const save = async () => {
    await saveProfile(db, profileId, next);
    router.back();
  };
  const reset = () =>
    Alert.alert('Reset to the default pattern?', 'Your edits to this paper will be replaced with the built-in values.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: async () => { await resetProfile(db, profileId); await load(); } },
    ]);

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <H1>{profile.paper}</H1>
        <Body muted>
          {profile.exam_name} · {profile.stage}
        </Body>
        <Row>
          {edited && <Pill text="Edited" />}
          {!profile.source.verified && <Pill text="Not yet checked against the official notification" tone="warn" />}
        </Row>
      </View>

      <Card>
        <Body muted>{profile.source.note}</Body>
        {profile.source.url ? <Body muted>Source: {profile.source.url}</Body> : null}
      </Card>

      <Card>
        <H2>Paper</H2>
        <Field label="Duration (minutes)" keyboardType="numeric" value={draft.duration} onChangeText={(v) => setDraft({ ...draft, duration: v })} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Body>“Answer not known” option</Body>
          <Switch value={draft.notKnown} onValueChange={(v) => setDraft({ ...draft, notKnown: v })} />
        </Row>
        <Body muted>
          Total: {t.questions} questions · {t.marks} marks
        </Body>
      </Card>

      {profile.sections.map((s, i) => (
        <Card key={s.id}>
          <H2>{s.name}</H2>
          {s.subject_choice ? (
            <Row>
              {s.subject_choice.map((c) => (
                <Chip key={c} label={c} selected={c === draft.subject} onPress={() => setDraft({ ...draft, subject: c })} />
              ))}
            </Row>
          ) : s.subjects?.length ? (
            <Body muted>Subjects: {s.subjects.join(', ')}</Body>
          ) : null}
          <Field label="Questions" keyboardType="numeric" value={draft.sections[i].count} onChangeText={(v) => setSec(i, 'count', v)} />
          <Field label="Marks per question" keyboardType="decimal-pad" value={draft.sections[i].marks} onChangeText={(v) => setSec(i, 'marks', v)} />
          <Field
            label="Marks deducted per wrong answer"
            keyboardType="decimal-pad"
            value={draft.sections[i].negative}
            onChangeText={(v) => setSec(i, 'negative', v)}
            hint="0 means no negative marking."
          />
          {s.note ? <Body muted>{s.note}</Body> : null}
        </Card>
      ))}

      {errors.length > 0 && (
        <Card style={{ backgroundColor: colors.dangerSoft, borderColor: colors.dangerSoft }}>
          {errors.map((e) => (
            <Body key={e} style={{ color: colors.danger }}>
              {e}
            </Body>
          ))}
        </Card>
      )}

      <Button title="Save pattern" onPress={save} disabled={errors.length > 0} />
      <Button title="Reset to default" kind="secondary" onPress={reset} />
      <Body muted>Tests already taken keep the pattern they were taken with.</Body>
    </Screen>
  );
}
