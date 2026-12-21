import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { chooseSubject, profileTotals, subjectChoices } from '../../domain/profile';
import { EXAM_REGISTRY, getExam, matchExam } from '../../domain/registry';
import type { Stage } from '../../domain/types';
import { getSeedProfile } from '../../data/seed/profiles';
import { createWorkspace, listProfiles } from '../../data/repo';
import { Body, Button, Card, Chip, Field, H1, H2, Icon, ListRow, Pill, Row, RowGroup, Screen, SectionTitle, useColors } from '../../ui/kit';

type Step = 'details' | 'exam' | 'stage' | 'review';

export default function NewWorkspace() {
  const colors = useColors();
  const db = useSQLiteContext();
  const [step, setStep] = useState<Step>('details');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [examId, setExamId] = useState<string | null>(null);
  const [stages, setStages] = useState<Stage[]>([]);
  const [language, setLanguage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState('');

  const suggestions = useMemo(() => matchExam(`${name} ${description}`), [name, description]);
  const exam = examId ? getExam(examId) : undefined;

  const goToExam = () => {
    // Pre-select the best match; the user confirms on the next screen.
    if (!examId && suggestions[0]) setExamId(suggestions[0].examId);
    setStep('exam');
  };

  const goToStage = () => {
    if (!exam) return;
    // Exams with a single stage skip the question.
    if (exam.stages.length === 1) {
      setStages([exam.stages[0].stage]);
      setStep('review');
    } else {
      setStages((s) => (s.length ? s : [exam.stages[0].stage]));
      setStep('stage');
    }
  };

  const toggleStage = (s: Stage) =>
    setStages((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  const chosenStages = exam?.stages.filter((s) => stages.includes(s.stage)) ?? [];
  const profileKeys = chosenStages.flatMap((s) => s.profileKeys);

  const profiles = profileKeys.flatMap((key) => getSeedProfile(key) ?? []);
  const choices = [...new Set(profiles.flatMap(subjectChoices))];
  // Start from what the description says; the user confirms on the review step.
  const suggestedChoice = choices.find((c) => `${name} ${description}`.toLowerCase().includes(c.toLowerCase()));
  const subjectChoice = choices.find((c) => c === language) ?? suggestedChoice ?? choices[0];

  const create = async () => {
    if (!exam) return;
    setSaving(true);
    try {
      const id = await createWorkspace(db, {
        name: name.trim(),
        description: description.trim(),
        exam_id: exam.id,
        stages,
        profileKeys,
        subjectChoice,
      });
      router.dismiss();
      router.push(`/workspace/${id}`);
      // An exam of one's own starts with its pattern, since it has no built-in one.
      if (exam.id === 'custom') {
        const [p] = await listProfiles(db, id);
        if (p) router.push(`/workspace/${id}/profile/${p.id}`);
      }
    } catch (e) {
      setSaving(false);
      Alert.alert('Could not create the workspace', String(e));
    }
  };

  if (step === 'details') {
    return (
      <Screen>
        <H1>Name your workspace</H1>
        <Body muted>Used to suggest the exam.</Body>
        <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Group 4 – 2027 attempt" autoFocus />
        <Field
          label="Description"
          value={description}
          onChangeText={setDescription}
          multiline
          placeholder="e.g. Preparing for TNPSC Group 4 with General Studies, aptitude and General English."
        />
        <Button title="Next" onPress={goToExam} disabled={!name.trim()} />
      </Screen>
    );
  }

  if (step === 'exam') {
    const suggested = suggestions[0]?.examId;
    const q = filter.trim().toLowerCase();
    const shown = EXAM_REGISTRY.filter((e) => !q || `${e.name} ${e.body} ${e.aliases.join(' ')}`.toLowerCase().includes(q));
    return (
      <Screen>
        <H1>Which exam?</H1>
        <Field label="" value={filter} onChangeText={setFilter} placeholder="Search exams" accessibilityLabel="Search exams" autoCorrect={false} />
        {(['UPSC', 'TNPSC', 'Banking', 'Other'] as const).map((body) => {
          const list = shown.filter((e) => e.body === body);
          if (!list.length) return null;
          return (
            <React.Fragment key={body}>
              <SectionTitle title={body === 'Other' ? 'Not listed?' : body} />
              <RowGroup>
                {list.map((e) => (
                  <ListRow
                    key={e.id}
                    icon={body === 'Banking' ? 'business-outline' : body === 'Other' ? 'create-outline' : 'school-outline'}
                    title={e.name}
                    tone={examId === e.id ? 'primary' : 'neutral'}
                    detail={e.id === suggested ? 'Suggested' : body === 'Other' ? 'Set your own pattern' : e.stages.map((st) => st.label).join(' · ')}
                    onPress={() => setExamId(e.id)}
                    right={<Icon name={examId === e.id ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={examId === e.id ? colors.primary : colors.border} />}
                  />
                ))}
              </RowGroup>
            </React.Fragment>
          );
        })}
        {!shown.length && <Body muted>No match. Choose “Other exam” to set your own.</Body>}
        <Row>
          <Button title="Back" kind="secondary" onPress={() => setStep('details')} style={{ flex: 1 }} />
          <Button title="Next" onPress={goToStage} disabled={!exam} style={{ flex: 1 }} />
        </Row>
      </Screen>
    );
  }

  if (step === 'stage' && exam) {
    return (
      <Screen>
        <H1>Which stage are you preparing for?</H1>
        <Body muted>Pick one or both.</Body>
        <Row>
          {exam.stages.map((s) => (
            <Chip key={s.stage} label={s.label} selected={stages.includes(s.stage)} onPress={() => toggleStage(s.stage)} />
          ))}
        </Row>
        {chosenStages
          .filter((s) => s.pendingNote)
          .map((s) => (
            <Card key={s.stage} style={{ backgroundColor: colors.warnSoft, borderColor: colors.warnSoft }}>
              <H2>{s.label}</H2>
              <Body>{s.pendingNote}</Body>
            </Card>
          ))}
        <Row>
          <Button title="Back" kind="secondary" onPress={() => setStep('exam')} style={{ flex: 1 }} />
          <Button title="Next" onPress={() => setStep('review')} disabled={!stages.length} style={{ flex: 1 }} />
        </Row>
      </Screen>
    );
  }

  // review
  return (
    <Screen>
      <H1>Check the exam pattern</H1>
      <Body muted>
        Every test follows these rules. You can edit them later.
      </Body>
      {profileKeys.length === 0 && (
        <Card>
          <Body>No objective pattern for this stage yet. Add prelims to practise now.</Body>
        </Card>
      )}
      {choices.length > 0 && (
        <Card>
          <H2>Which language paper are you taking?</H2>
          <Body muted>Used for Part A. You can change it later.</Body>
          <Row>
            {choices.map((c) => (
              <Chip key={c} label={c} selected={c === subjectChoice} onPress={() => setLanguage(c)} />
            ))}
          </Row>
        </Card>
      )}
      {profiles.map((seed) => {
        const p = subjectChoice ? chooseSubject(seed, subjectChoice) : seed;
        const t = profileTotals(p);
        return (
          <Card key={p.key}>
            <H2>{p.paper}</H2>
            <Body muted>
              {t.questions} questions · {t.marks} marks · {p.duration_min} min
            </Body>
            {p.sections.map((s) => (
              <View key={s.id} style={{ gap: 2 }}>
                <Body>{s.name}</Body>
                <Body muted>
                  {s.count} × {s.marks_per_q} marks
                  {s.negative_fraction > 0 ? ` · −${+(s.marks_per_q * s.negative_fraction).toFixed(2)} per wrong answer` : ' · no negative marking'}
                </Body>
              </View>
            ))}
            {p.not_known_option && <Body muted>Includes an “Answer not known” option.</Body>}
            {!p.source.verified && (
              <Pill text="Check against the latest official notification" tone="warn" />
            )}
          </Card>
        );
      })}
      <Row>
        <Button title="Back" kind="secondary" onPress={() => setStep(exam && exam.stages.length > 1 ? 'stage' : 'exam')} style={{ flex: 1 }} />
        <Button title={saving ? 'Creating…' : 'Create workspace'} onPress={create} disabled={saving} style={{ flex: 1 }} />
      </Row>
    </Screen>
  );
}
