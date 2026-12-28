import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { getProfile, resetProfile, saveProfile } from '../../../../data/repo';
import { getSeedProfile } from '../../../../data/seed/profiles';
import { chooseSubject, chosenSubject, profileTotals, validateProfile } from '../../../../domain/profile';
import type { ExamProfile, SectionRule } from '../../../../domain/types';
import { Body, Button, Card, Chip, Field, H1, H2, IconButton, Loading, Notice, Pill, Row, Screen, space, useColors } from '../../../../ui/kit';
import { Alert } from '../../../../ui/alert';

// Numbers are edited as text so that partial input such as "1." does not jump.
interface SectionDraft {
  id: string;
  name: string;
  subjects: string;
  count: string;
  marks: string;
  negative: string;
  options: number;
  min: string;
  rule: SectionRule;
}
interface Draft {
  examName: string;
  paper: string;
  duration: string;
  notKnown: boolean;
  subject?: string;
  pass: 'none' | 'marks' | 'percent';
  passValue: string;
  sections: SectionDraft[];
}

const num = (v: string) => (v.trim() === '' ? NaN : Number(v));
const fmt = (n: number) => String(+n.toFixed(4));

const toDraft = (p: ExamProfile): Draft => ({
  examName: p.exam_name,
  paper: p.paper,
  duration: String(p.duration_min),
  notKnown: !!p.not_known_option,
  subject: chosenSubject(p),
  pass: p.qualifying?.total_min_marks !== undefined ? 'marks' : p.qualifying?.percent_min !== undefined ? 'percent' : 'none',
  passValue: String(p.qualifying?.total_min_marks ?? p.qualifying?.percent_min ?? ''),
  sections: p.sections.map((s) => ({
    id: s.id,
    name: s.name,
    subjects: (s.subject_choice ?? s.subjects ?? []).join(', '),
    count: String(s.count),
    marks: String(s.marks_per_q),
    // Notifications state the marks taken off per wrong answer, so that is what is shown.
    negative: fmt(s.marks_per_q * s.negative_fraction),
    options: s.options ?? 4,
    min: s.min_qualifying_marks !== undefined ? String(s.min_qualifying_marks) : '',
    rule: s,
  })),
});

function applyDraft(profile: ExamProfile, d: Draft): ExamProfile {
  const sections = d.sections.map((s): SectionRule => {
    const marks = num(s.marks);
    const list = s.subjects.split(',').map((x) => x.trim()).filter(Boolean);
    return {
      ...s.rule,
      id: s.id,
      name: s.name.trim() || 'Section',
      count: num(s.count),
      marks_per_q: marks,
      negative_fraction: marks > 0 ? (num(s.negative) || 0) / marks : 0,
      options: s.options,
      // A section offering a choice of language keeps its choice; others list their subjects.
      ...(s.rule.subject_choice ? { subject_choice: list } : { subjects: list.length ? list : undefined }),
      min_qualifying_marks: s.min.trim() ? num(s.min) : undefined,
    };
  });
  const p: ExamProfile = {
    ...profile,
    exam_name: d.examName.trim() || profile.exam_name,
    paper: d.paper.trim() || profile.paper,
    duration_min: num(d.duration),
    not_known_option: d.notKnown,
    sections,
    qualifying:
      d.pass === 'none'
        ? undefined
        : { counts_for_merit: profile.qualifying?.counts_for_merit ?? true, ...(d.pass === 'marks' ? { total_min_marks: num(d.passValue) } : { percent_min: num(d.passValue) }) },
  };
  return d.subject && p.sections.some((s) => s.subject_choice?.includes(d.subject!)) ? chooseSubject(p, d.subject) : p;
}

export default function ProfileScreen() {
  const colors = useColors();
  const { profileId } = useLocalSearchParams<{ id: string; profileId: string }>();
  const db = useSQLiteContext();
  const [profile, setProfile] = useState<ExamProfile | null>(null);
  const [edited, setEdited] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  const load = useCallback(
    () =>
      getProfile(db, profileId).then((p) => {
        if (!p) return;
        setProfile(p.profile);
        setEdited(p.edited);
        setDraft(toDraft(p.profile));
      }),
    [db, profileId],
  );
  useEffect(() => {
    load();
  }, [load]);

  if (!profile || !draft) return <Loading kind="list" />;
  const next = applyDraft(profile, draft);
  const errors = [
    ...validateProfile(next),
    ...(next.sections.some((s) => Number.isNaN(s.count) || Number.isNaN(s.marks_per_q)) ? ['Fill in every number.'] : []),
    ...(draft.pass !== 'none' && Number.isNaN(num(draft.passValue)) ? ['Enter the pass mark, or choose “None”.'] : []),
  ];
  const t = profileTotals(next);
  const hasSeed = !!getSeedProfile(profile.key) && profile.exam_id !== 'custom';
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const setSec = (i: number, patch: Partial<SectionDraft>) => set({ sections: draft.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const addSection = () =>
    set({
      sections: [
        ...draft.sections,
        {
          id: `section_${Date.now().toString(36)}`,
          name: `Section ${draft.sections.length + 1}`,
          subjects: '',
          count: '25',
          marks: draft.sections[0]?.marks ?? '1',
          negative: draft.sections[0]?.negative ?? '0',
          options: draft.sections[0]?.options ?? 4,
          min: '',
          rule: { id: '', name: '', type: 'mcq_single', count: 0, marks_per_q: 1, negative_fraction: 0 },
        },
      ],
    });
  const move = (i: number, d: -1 | 1) => {
    const list = [...draft.sections];
    [list[i], list[i + d]] = [list[i + d], list[i]];
    set({ sections: list });
  };

  const save = async () => {
    await saveProfile(db, profileId, next);
    router.back();
  };
  const reset = () =>
    Alert.alert('Back to the built-in pattern?', 'Your changes to this paper will be replaced.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: async () => {
          await resetProfile(db, profileId);
          await load();
        },
      },
    ]);

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <H1>{next.paper}</H1>
        <Body muted>
          {t.questions} questions · {t.marks} marks · {next.duration_min} min
        </Body>
        <Row>
          {edited && <Pill text="Edited" />}
          {!profile.source.verified && profile.exam_id !== 'custom' && <Pill text="Check the latest notification" tone="warn" />}
        </Row>
      </View>
      {profile.source.note && profile.exam_id !== 'custom' ? <Notice>{profile.source.note}</Notice> : null}

      <Card>
        <H2>Exam</H2>
        {profile.exam_id === 'custom' && <Field label="Exam name" value={draft.examName} onChangeText={(v) => set({ examName: v })} />}
        <Field label="Paper name" value={draft.paper} onChangeText={(v) => set({ paper: v })} />
        <Field label="Time (minutes)" keyboardType="number-pad" value={draft.duration} onChangeText={(v) => set({ duration: v })} />
        <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <Body style={{ flex: 1 }}>“Answer not known” option</Body>
          <Switch trackColor={{ true: colors.primary, false: colors.border }} thumbColor={colors.card} value={draft.notKnown} onValueChange={(v) => set({ notKnown: v })} accessibilityLabel="Answer not known option" />
        </Row>
        <Body>Pass mark</Body>
        <Row>
          {(['none', 'marks', 'percent'] as const).map((k) => (
            <Chip key={k} label={{ none: 'None', marks: 'Marks', percent: 'Percent' }[k]} selected={draft.pass === k} onPress={() => set({ pass: k })} />
          ))}
        </Row>
        {draft.pass !== 'none' && (
          <Field label={draft.pass === 'marks' ? `Marks out of ${t.marks}` : 'Percent'} keyboardType="decimal-pad" value={draft.passValue} onChangeText={(v) => set({ passValue: v })} />
        )}
      </Card>

      {draft.sections.map((s, i) => (
        <Card key={s.id}>
          <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
            <H2>Section {i + 1}</H2>
            <Row style={{ gap: 0 }}>
              <IconButton name="arrow-up" label={`Move section ${i + 1} up`} disabled={i === 0} onPress={() => move(i, -1)} />
              <IconButton name="arrow-down" label={`Move section ${i + 1} down`} disabled={i === draft.sections.length - 1} onPress={() => move(i, 1)} />
              <IconButton name="trash-outline" label={`Remove section ${i + 1}`} disabled={draft.sections.length === 1} onPress={() => set({ sections: draft.sections.filter((_, j) => j !== i) })} />
            </Row>
          </Row>
          <Field label="Name" value={s.name} onChangeText={(v) => setSec(i, { name: v })} />
          {s.rule.subject_choice ? (
            <>
              <Body>Language paper</Body>
              <Row>
                {s.rule.subject_choice.map((c) => (
                  <Chip key={c} label={c} selected={c === draft.subject} onPress={() => set({ subject: c })} />
                ))}
              </Row>
            </>
          ) : (
            <Field label="Subjects" value={s.subjects} onChangeText={(v) => setSec(i, { subjects: v })} hint="Comma separated. Questions are sorted into sections by subject." />
          )}
          <Row style={{ flexWrap: 'nowrap', gap: space(2) }}>
            <View style={{ flex: 1 }}>
              <Field label="Questions" keyboardType="number-pad" value={s.count} onChangeText={(v) => setSec(i, { count: v })} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Marks each" keyboardType="decimal-pad" value={s.marks} onChangeText={(v) => setSec(i, { marks: v })} />
            </View>
          </Row>
          <Row style={{ flexWrap: 'nowrap', gap: space(2) }}>
            <View style={{ flex: 1 }}>
              <Field label="Minus if wrong" keyboardType="decimal-pad" value={s.negative} onChangeText={(v) => setSec(i, { negative: v })} hint="0 = none" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Section minimum" keyboardType="decimal-pad" value={s.min} onChangeText={(v) => setSec(i, { min: v })} hint="Optional" />
            </View>
          </Row>
          <Row>
            <Body>Options</Body>
            {[4, 5].map((o) => (
              <Chip key={o} label={String(o)} selected={s.options === o} onPress={() => setSec(i, { options: o })} />
            ))}
          </Row>
          {s.rule.note ? <Body muted>{s.rule.note}</Body> : null}
        </Card>
      ))}
      <Button title="Add a section" kind="secondary" icon="add" onPress={addSection} />

      {errors.length > 0 && (
        <Notice tone="danger">
          {errors.map((e) => (
            <Body key={e}>{e}</Body>
          ))}
        </Notice>
      )}
      <Button title="Save pattern" onPress={save} disabled={errors.length > 0} />
      {hasSeed && <Button title="Reset to built-in" kind="ghost" onPress={reset} />}
      <Body muted>Past tests keep their old pattern.</Body>
    </Screen>
  );
}
